-- Migration 007: Oversell detection, refund RPC, optimistic-lock timestamp bump,
-- valid-slug pageview guard, and SQL-aggregated admin stats (no 1,000-row PostgREST cap)

-- 1. Bump artworks.updated_at whenever variant stock/status changes (enables optimistic locking in /admin)
create or replace function public.sync_artwork_availability()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target_id bigint;
  mode text;
  available boolean;
begin
  target_id := coalesce(new.artwork_id, old.artwork_id);
  select a.stock_mode into mode from public.artworks a where a.id = target_id;
  if not found then
    return null;
  end if;

  if mode = 'on_demand' then
    available := true;
  else
    select exists (
      select 1
      from public.artwork_variants v
      where v.artwork_id = target_id
        and v.is_active = true
        and (v.stock_qty is null or v.stock_qty > 0)
    ) into available;
  end if;

  update public.artworks
     set has_available_stock = available,
         updated_at = now()
   where id = target_id;

  return null;
end;
$$;

-- 2. Atomic Stripe fulfillment with explicit oversell detection and alert recording
create or replace function public.fulfill_stripe_order(
  p_stripe_session_id text,
  p_stripe_payment_intent_id text,
  p_currency text,
  p_subtotal_cents integer,
  p_shipping_cents integer,
  p_total_cents integer,
  p_customer_email text,
  p_customer_name text,
  p_shipping_address jsonb,
  p_items jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_existing_id bigint;
  v_order_id bigint;
  v_item jsonb;
  v_art record;
  v_var record;
  v_qty integer;
  v_unit_cents integer;
  v_frame text;
  v_oversell_notes text[] := array[]::text[];
begin
  if p_stripe_session_id is null or length(trim(p_stripe_session_id)) = 0 then
    raise exception 'Missing stripe_session_id';
  end if;

  insert into public.orders (
    stripe_session_id,
    stripe_payment_intent_id,
    status,
    currency,
    subtotal_cents,
    shipping_cents,
    total_cents,
    customer_email,
    customer_name,
    shipping_address
  ) values (
    p_stripe_session_id,
    nullif(trim(coalesce(p_stripe_payment_intent_id, '')), ''),
    'paid',
    coalesce(nullif(lower(trim(p_currency)), ''), 'eur'),
    greatest(0, coalesce(p_subtotal_cents, 0)),
    greatest(0, coalesce(p_shipping_cents, 0)),
    greatest(0, coalesce(p_total_cents, 0)),
    coalesce(nullif(trim(p_customer_email), ''), 'inconnu@client.local'),
    nullif(trim(coalesce(p_customer_name, '')), ''),
    p_shipping_address
  )
  on conflict (stripe_session_id) do nothing
  returning id into v_order_id;

  if v_order_id is null then
    select id into v_existing_id
      from public.orders
     where stripe_session_id = p_stripe_session_id;
    return jsonb_build_object('order_id', v_existing_id, 'already_processed', true, 'oversold', false);
  end if;

  if jsonb_typeof(p_items) = 'array' then
    for v_item in select * from jsonb_array_elements(p_items)
    loop
      v_qty := greatest(1, coalesce((v_item ->> 'qty')::integer, 1));
      v_unit_cents := greatest(0, coalesce((v_item ->> 'unit_price_cents')::integer, 0));
      v_frame := coalesce(nullif(trim(v_item ->> 'frame_code'), ''), 'none');

      select id, title, stock_mode
        into v_art
        from public.artworks
       where slug = (v_item ->> 'slug')
       limit 1;

      v_var := null;
      if v_art.id is not null then
        select id, format_code, format_label, stock_qty
          into v_var
          from public.artwork_variants
         where artwork_id = v_art.id
           and format_code = (v_item ->> 'format_code')
         for update;

        if v_var.id is not null and v_art.stock_mode = 'limited' and v_var.stock_qty is not null then
          if v_var.stock_qty < v_qty then
            v_oversell_notes := array_append(
              v_oversell_notes,
              format(
                'ALERTE SURVENTE : « %s » (%s) — stock dispo %s pour %s commandé(s). Vérifier ou rembourser sur Stripe.',
                v_art.title,
                v_var.format_label,
                v_var.stock_qty,
                v_qty
              )
            );
          end if;

          update public.artwork_variants
             set stock_qty = greatest(0, stock_qty - v_qty)
           where id = v_var.id;
        end if;
      end if;

      insert into public.order_items (
        order_id,
        artwork_id,
        variant_id,
        artwork_title,
        format_code,
        frame_code,
        quantity,
        unit_price_cents
      ) values (
        v_order_id,
        v_art.id,
        case when v_var is not null then v_var.id else null end,
        coalesce(v_art.title, v_item ->> 'title', v_item ->> 'slug', 'Tirage Ophé.B'),
        coalesce(v_item ->> 'format_code', 'a4'),
        v_frame,
        v_qty,
        v_unit_cents
      );
    end loop;
  end if;

  if array_length(v_oversell_notes, 1) > 0 then
    update public.orders
       set notes = array_to_string(v_oversell_notes, E'\n')
     where id = v_order_id;
  end if;

  return jsonb_build_object(
    'order_id', v_order_id,
    'already_processed', false,
    'oversold', coalesce(array_length(v_oversell_notes, 1), 0) > 0
  );
end;
$$;

revoke all on function public.fulfill_stripe_order(
  text, text, text, integer, integer, integer, text, text, jsonb, jsonb
) from public, anon, authenticated;

grant execute on function public.fulfill_stripe_order(
  text, text, text, integer, integer, integer, text, text, jsonb, jsonb
) to service_role;

-- 3. Refund webhook sync RPC (service_role only)
create or replace function public.mark_stripe_order_refunded(
  p_payment_intent_id text,
  p_is_full_refund boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order_id bigint;
  v_note text;
begin
  if p_payment_intent_id is null or length(trim(p_payment_intent_id)) = 0 then
    return jsonb_build_object('updated', false);
  end if;

  v_note := case
    when p_is_full_refund then 'Remboursement intégral confirmé par Stripe.'
    else 'Remboursement partiel confirmé par Stripe.'
  end;

  update public.orders
     set status = case when p_is_full_refund then 'refunded' else status end,
         notes = case
           when notes is null or length(trim(notes)) = 0 then v_note
           when position(v_note in notes) > 0 then notes
           else notes || E'\n' || v_note
         end
   where stripe_payment_intent_id = p_payment_intent_id
  returning id into v_order_id;

  return jsonb_build_object('updated', v_order_id is not null, 'order_id', v_order_id);
end;
$$;

revoke all on function public.mark_stripe_order_refunded(text, boolean) from public, anon, authenticated;
grant execute on function public.mark_stripe_order_refunded(text, boolean) to service_role;

-- 4. Reject unknown/unpublished artwork slugs in record_page_view so phantom URLs never pollute stats
create or replace function public.record_page_view(
  p_path text,
  p_referrer_source text,
  p_device_type text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_path text;
  v_ref text;
  v_dev text;
  v_slug text;
begin
  v_path := lower(trim(coalesce(p_path, '/')));
  if v_path !~ '^/[a-z0-9/._-]{0,120}$' then
    return;
  end if;

  if v_path like '/oeuvres/%' then
    v_slug := substring(v_path from 10);
    if not exists (
      select 1 from public.artworks a where a.slug = v_slug and a.is_published = true
    ) then
      return;
    end if;
  end if;

  v_ref := lower(trim(coalesce(p_referrer_source, 'direct')));
  if v_ref not in ('direct', 'instagram', 'google', 'social', 'other') then
    v_ref := 'other';
  end if;

  v_dev := lower(trim(coalesce(p_device_type, 'desktop')));
  if v_dev not in ('mobile', 'desktop') then
    v_dev := 'desktop';
  end if;

  insert into public.page_views_daily (view_date, path, referrer_source, device_type, views)
  values ((now() at time zone 'Europe/Paris')::date, v_path, v_ref, v_dev, 1)
  on conflict (view_date, path, referrer_source, device_type)
  do update set views = public.page_views_daily.views + 1;
end;
$$;

revoke all on function public.record_page_view(text, text, text) from public, anon, authenticated;
grant execute on function public.record_page_view(text, text, text) to service_role;

-- 5. Exact SQL-aggregated stats RPC (SECURITY INVOKER -> RLS enforces admin role strictly, zero 1,000-row cap)
create or replace function public.get_admin_stats(p_days integer default 30)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_days integer;
  v_today date;
  v_start date;
  v_today_views integer;
  v_period_views integer;
  v_mobile_views integer;
  v_desktop_views integer;
  v_daily jsonb;
  v_sources jsonb;
  v_top_artworks jsonb;
  v_top_pages jsonb;
  v_paid_orders integer;
  v_revenue_cents bigint;
begin
  v_days := case when p_days in (7, 30, 90) then p_days else 30 end;
  v_today := (now() at time zone 'Europe/Paris')::date;
  v_start := v_today - (v_days - 1);

  select
    coalesce(sum(case when view_date = v_today then views else 0 end), 0)::integer,
    coalesce(sum(views), 0)::integer,
    coalesce(sum(case when device_type = 'mobile' then views else 0 end), 0)::integer,
    coalesce(sum(case when device_type <> 'mobile' then views else 0 end), 0)::integer
  into v_today_views, v_period_views, v_mobile_views, v_desktop_views
  from public.page_views_daily
  where view_date >= v_start;

  select coalesce(jsonb_agg(jsonb_build_object('date', (d.dt::date)::text, 'views', coalesce(pv.v, 0)) order by d.dt), '[]'::jsonb)
  into v_daily
  from generate_series(v_start, v_today, interval '1 day') as d(dt)
  left join (
    select view_date, sum(views)::integer as v
    from public.page_views_daily
    where view_date >= v_start
    group by view_date
  ) pv on pv.view_date = d.dt::date;

  select coalesce(jsonb_agg(jsonb_build_object('source', s.referrer_source, 'views', s.v) order by s.v desc), '[]'::jsonb)
  into v_sources
  from (
    select referrer_source, sum(views)::integer as v
    from public.page_views_daily
    where view_date >= v_start
    group by referrer_source
  ) s;

  select coalesce(jsonb_agg(jsonb_build_object('slug', t.slug, 'title', coalesce(a.title, t.slug), 'views', t.v) order by t.v desc), '[]'::jsonb)
  into v_top_artworks
  from (
    select substring(path from 10) as slug, sum(views)::integer as v
    from public.page_views_daily
    where view_date >= v_start and path like '/oeuvres/%'
    group by substring(path from 10)
    order by sum(views) desc
    limit 8
  ) t
  left join public.artworks a on a.slug = t.slug;

  select coalesce(jsonb_agg(jsonb_build_object('path', p.path, 'views', p.v) order by p.v desc), '[]'::jsonb)
  into v_top_pages
  from (
    select path, sum(views)::integer as v
    from public.page_views_daily
    where view_date >= v_start and path not like '/oeuvres/%'
    group by path
    order by sum(views) desc
    limit 6
  ) p;

  select
    count(*)::integer,
    coalesce(sum(total_cents), 0)::bigint
  into v_paid_orders, v_revenue_cents
  from public.orders
  where status in ('paid', 'shipped')
    and (created_at at time zone 'Europe/Paris')::date >= v_start;

  return jsonb_build_object(
    'days', v_days,
    'today', v_today::text,
    'todayViews', v_today_views,
    'periodViews', v_period_views,
    'mobilePct', case when v_period_views > 0 then round((v_mobile_views::numeric * 100) / v_period_views)::integer else 0 end,
    'devices', jsonb_build_object('mobile', v_mobile_views, 'desktop', v_desktop_views),
    'daily', v_daily,
    'sources', v_sources,
    'topArtworks', v_top_artworks,
    'topPages', v_top_pages,
    'paidOrders', v_paid_orders,
    'revenueCents', v_revenue_cents
  );
end;
$$;

revoke all on function public.get_admin_stats(integer) from public, anon;
grant execute on function public.get_admin_stats(integer) to authenticated;
