-- Migration 005: Race-safe idempotent Stripe order fulfillment + least-privilege grants on orders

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
    return jsonb_build_object('order_id', v_existing_id, 'already_processed', true);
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
        select id, format_code, stock_qty
          into v_var
          from public.artwork_variants
         where artwork_id = v_art.id
           and format_code = (v_item ->> 'format_code')
         for update;

        if v_var.id is not null and v_art.stock_mode = 'limited' and v_var.stock_qty is not null then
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

  return jsonb_build_object('order_id', v_order_id, 'already_processed', false);
end;
$$;

revoke all on function public.fulfill_stripe_order(
  text, text, text, integer, integer, integer, text, text, jsonb, jsonb
) from public, anon, authenticated;

grant execute on function public.fulfill_stripe_order(
  text, text, text, integer, integer, integer, text, text, jsonb, jsonb
) to service_role;

-- Defense-in-depth: authenticated admins only need SELECT/UPDATE on orders and SELECT on order_items
revoke insert, delete on public.orders from authenticated;
revoke insert, update, delete on public.order_items from authenticated;
