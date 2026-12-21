-- Migration 003: Defense-in-depth privilege revocation for anon and authenticated roles

revoke all on public.orders, public.order_items from anon;
revoke insert, update, delete, truncate, references, trigger on public.shop_settings, public.artworks, public.artwork_variants from anon;
revoke truncate, references, trigger on public.shop_settings, public.artworks, public.artwork_variants, public.orders, public.order_items from authenticated;
