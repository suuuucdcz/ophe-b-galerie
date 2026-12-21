-- Migration 001: Initial Ophé.B gallery schema, RLS policies, indexes, triggers, and Storage bucket
-- Applied on Supabase project ophe-b-galerie (eu-west-3)

create table public.shop_settings (
  id smallint primary key default 1 check (id = 1),
  brand text not null default 'Ophé.B',
  instagram_url text not null default 'https://www.instagram.com/ophe__b/',
  instagram_handle text not null default '@ophe__b',
  contact_email text not null default 'bonjour@opheb-atelier.fr',
  location text not null default 'Loire (42), France',
  price_label text not null default 'Prix à définir',
  short_price_label text not null default 'À définir',
  frame_add_a4_cents integer check (frame_add_a4_cents is null or frame_add_a4_cents >= 0),
  frame_add_a3_cents integer check (frame_add_a3_cents is null or frame_add_a3_cents >= 0),
  frame_add_50x70_cents integer check (frame_add_50x70_cents is null or frame_add_50x70_cents >= 0),
  shipping_fee_cents integer check (shipping_fee_cents is null or shipping_fee_cents >= 0),
  free_shipping_threshold_cents integer check (free_shipping_threshold_cents is null or free_shipping_threshold_cents >= 0),
  shop_open boolean not null default true,
  vacation_notice text,
  updated_at timestamptz not null default now()
);

create table public.artworks (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  catalog_num text not null default '',
  title text not null check (length(trim(title)) > 0),
  year text not null default '2026',
  category text not null check (category in ('pop', 'musique-nature', 'sur-mesure')),
  category_label text not null,
  note text not null default '',
  paper text not null default 'Papier coton mat 300 g · Tirage signé',
  is_custom boolean not null default false,
  image_url text not null check (length(trim(image_url)) > 0),
  image_width integer not null default 900 check (image_width > 0),
  image_height integer not null default 1200 check (image_height > 0),
  room_image_url text,
  room_image_width integer check (room_image_width is null or room_image_width > 0),
  room_image_height integer check (room_image_height is null or room_image_height > 0),
  is_featured boolean not null default false,
  is_published boolean not null default true,
  sort_order integer not null default 100,
  stock_mode text not null default 'on_demand' check (stock_mode in ('on_demand', 'limited')),
  out_of_stock_behavior text not null default 'show_sold_out' check (out_of_stock_behavior in ('show_sold_out', 'hide')),
  has_available_stock boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.artwork_variants (
  id bigint generated always as identity primary key,
  artwork_id bigint not null references public.artworks(id) on delete cascade,
  format_code text not null check (format_code ~ '^[a-z0-9-]+$'),
  format_label text not null,
  dimensions_label text not null,
  price_cents integer check (price_cents is null or price_cents >= 0),
  frame_add_cents integer check (frame_add_cents is null or frame_add_cents >= 0),
  stock_qty integer check (stock_qty is null or stock_qty >= 0),
  sort_order integer not null default 10,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (artwork_id, format_code)
);

create table public.orders (
  id bigint generated always as identity primary key,
  stripe_session_id text unique,
  stripe_payment_intent_id text unique,
  status text not null default 'pending' check (status in ('pending', 'paid', 'shipped', 'cancelled', 'refunded')),
  currency text not null default 'eur' check (length(currency) = 3),
  subtotal_cents integer not null default 0 check (subtotal_cents >= 0),
  shipping_cents integer not null default 0 check (shipping_cents >= 0),
  total_cents integer not null default 0 check (total_cents >= 0),
  customer_email text not null,
  customer_name text,
  shipping_address jsonb,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders(id) on delete cascade,
  artwork_id bigint references public.artworks(id) on delete set null,
  variant_id bigint references public.artwork_variants(id) on delete set null,
  artwork_title text not null,
  format_code text not null,
  frame_code text not null default 'none',
  quantity integer not null check (quantity > 0),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  created_at timestamptz not null default now()
);

create index artworks_published_sort_idx on public.artworks (is_published, sort_order, id);
create index artworks_category_idx on public.artworks (category);
create index artwork_variants_artwork_id_idx on public.artwork_variants (artwork_id, sort_order);
create index orders_status_created_idx on public.orders (status, created_at desc);
create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_artwork_id_idx on public.order_items (artwork_id);
create index order_items_variant_id_idx on public.order_items (variant_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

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
     set has_available_stock = available
   where id = target_id
     and has_available_stock is distinct from available;

  return null;
end;
$$;

create or replace function public.sync_artwork_mode_availability()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.stock_mode = 'on_demand' then
    new.has_available_stock := true;
  else
    new.has_available_stock := exists (
      select 1
      from public.artwork_variants v
      where v.artwork_id = new.id
        and v.is_active = true
        and (v.stock_qty is null or v.stock_qty > 0)
    );
  end if;
  return new;
end;
$$;

create trigger trg_shop_settings_updated_at
  before update on public.shop_settings
  for each row execute function public.set_updated_at();

create trigger trg_artworks_updated_at
  before update on public.artworks
  for each row execute function public.set_updated_at();

create trigger trg_artworks_mode_availability
  before update of stock_mode on public.artworks
  for each row execute function public.sync_artwork_mode_availability();

create trigger trg_artwork_variants_updated_at
  before update on public.artwork_variants
  for each row execute function public.set_updated_at();

create trigger trg_artwork_variants_availability
  after insert or update of is_active, stock_qty or delete on public.artwork_variants
  for each row execute function public.sync_artwork_availability();

create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

alter table public.shop_settings enable row level security;
alter table public.artworks enable row level security;
alter table public.artwork_variants enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

revoke all on public.shop_settings, public.artworks, public.artwork_variants, public.orders, public.order_items from public;
grant usage on schema public to anon, authenticated;
grant select on public.shop_settings, public.artworks, public.artwork_variants to anon, authenticated;
grant insert, update, delete on public.shop_settings, public.artworks, public.artwork_variants to authenticated;
grant select, insert, update, delete on public.orders, public.order_items to authenticated;
grant usage, select on all sequences in schema public to authenticated;

create policy shop_settings_select_public on public.shop_settings
  for select to anon, authenticated
  using (true);

create policy shop_settings_insert_admin on public.shop_settings
  for insert to authenticated
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'));

create policy shop_settings_update_admin on public.shop_settings
  for update to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'))
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'));

create policy artworks_select_public_or_admin on public.artworks
  for select to anon, authenticated
  using (
    (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
    or (
      is_published = true
      and (
        stock_mode = 'on_demand'
        or out_of_stock_behavior = 'show_sold_out'
        or has_available_stock = true
      )
    )
  );

create policy artworks_insert_admin on public.artworks
  for insert to authenticated
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'));

create policy artworks_update_admin on public.artworks
  for update to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'))
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'));

create policy artworks_delete_admin on public.artworks
  for delete to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'));

create policy artwork_variants_select_public_or_admin on public.artwork_variants
  for select to anon, authenticated
  using (
    (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
    or (
      is_active = true
      and exists (
        select 1
        from public.artworks a
        where a.id = artwork_variants.artwork_id
          and a.is_published = true
          and (
            a.stock_mode = 'on_demand'
            or a.out_of_stock_behavior = 'show_sold_out'
            or a.has_available_stock = true
          )
      )
    )
  );

create policy artwork_variants_insert_admin on public.artwork_variants
  for insert to authenticated
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'));

create policy artwork_variants_update_admin on public.artwork_variants
  for update to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'))
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'));

create policy artwork_variants_delete_admin on public.artwork_variants
  for delete to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'));

create policy orders_select_admin on public.orders
  for select to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'));

create policy orders_update_admin on public.orders
  for update to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'))
  with check ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'));

create policy order_items_select_admin on public.order_items
  for select to authenticated
  using ((((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'artworks',
  'artworks',
  true,
  5242880,
  array['image/webp', 'image/jpeg', 'image/png', 'image/avif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy artworks_storage_select_public on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'artworks');

create policy artworks_storage_insert_admin on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'artworks'
    and (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  );

create policy artworks_storage_update_admin on storage.objects
  for update to authenticated
  using (
    bucket_id = 'artworks'
    and (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  )
  with check (
    bucket_id = 'artworks'
    and (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  );

create policy artworks_storage_delete_admin on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'artworks'
    and (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  );
