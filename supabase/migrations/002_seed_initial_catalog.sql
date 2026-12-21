-- Migration 002: Seed initial shop_settings, 9 artworks, and 27 variants (prices NULL = "Prix à définir")

insert into public.shop_settings (
  id, brand, instagram_url, instagram_handle, contact_email, location,
  price_label, short_price_label,
  frame_add_a4_cents, frame_add_a3_cents, frame_add_50x70_cents,
  shipping_fee_cents, free_shipping_threshold_cents, shop_open
) values (
  1, 'Ophé.B', 'https://www.instagram.com/ophe__b/', '@ophe__b', 'bonjour@opheb-atelier.fr', 'Loire (42), France',
  'Prix à définir', 'À définir',
  null, null, null,
  null, null, true
)
on conflict (id) do nothing;

insert into public.artworks (
  slug, catalog_num, title, year, category, category_label, note, paper,
  is_custom, image_url, image_width, image_height,
  room_image_url, room_image_width, room_image_height,
  is_featured, is_published, sort_order, stock_mode, out_of_stock_behavior
) values
  ('summer-2026', '01', 'Summer 2026', '2026', 'pop', 'Pop & Humour',
   'Duo rose poudré & orange solaire, crabe symétrique et palmiers d’été.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/summer-2026.jpg', 736, 1058,
   'assets/hero-summer.jpg', 1344, 756, true, true, 1, 'on_demand', 'show_sold_out'),
  ('homard-toilettes', '02', 'Homard sur ses toilettes', '2026', 'pop', 'Pop & Humour',
   '« Juste un homard qui te souhaite une belle journée. »',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/homard-toilettes.jpg', 923, 1153,
   'assets/hero-homard.jpg', 1344, 756, true, true, 2, 'on_demand', 'show_sold_out'),
  ('coin-coin-queen', '03', 'Coin Coin Queen', '2026', 'pop', 'Pop & Humour',
   'Couronne, lunettes cœur et rose signature Ophé.B.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/coin-coin-queen.jpg', 923, 1154,
   'assets/hero-queen.jpg', 1344, 756, true, true, 3, 'on_demand', 'show_sold_out'),
  ('halloween', '04', 'Halloween', '2025', 'pop', 'Pop & Humour',
   'Damier ondulé rose, bouquet curieux et fantômes espiègles.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/halloween.jpg', 960, 1280,
   null, null, null, false, true, 4, 'on_demand', 'show_sold_out'),
  ('fete-la-musique', '05', 'Fête la Musique', '2025', 'musique-nature', 'Musique & Nature',
   '« Que la musique fasse vibrer vos cœurs ! »',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/fete-la-musique.jpg', 898, 1272,
   null, null, null, false, true, 5, 'on_demand', 'show_sold_out'),
  ('fete-musique-vinyle', '06', 'Fête de la Musique (Vinyle)', '2025', 'musique-nature', 'Musique & Nature',
   'Trait blanc organique et platine vinyle sur ambiance chaude.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/fete-musique-vinyle.jpg', 1027, 1280,
   null, null, null, false, true, 6, 'on_demand', 'show_sold_out'),
  ('boobs-gang', '07', 'Boobs Gang (Octobre Rose)', '2025', 'pop', 'Pop & Humour',
   'Édition solidaire Octobre Rose, marguerites dessinées à la main.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/boobs-gang.jpg', 960, 1280,
   null, null, null, false, true, 7, 'on_demand', 'show_sold_out'),
  ('coeur-artichaut', '08', 'Cœur d’Artichaut', '2025', 'musique-nature', 'Musique & Nature',
   '« Feuille après feuille, la nature révèle son plus beau secret. »',
   'Papier vergé naturel 290 g · Tirage signé',
   false, 'assets/artworks/coeur-artichaut.jpg', 756, 1024,
   null, null, null, false, true, 8, 'on_demand', 'show_sold_out'),
  ('leandre-naissance', '09', 'Léandre (Naissance)', '2026', 'sur-mesure', 'Sur mesure',
   'Affiche de naissance imaginée sur mesure (prénom, date, animaux).',
   'Création originale unique · Papier coton mat 300 g',
   true, 'assets/artworks/leandre-naissance.jpg', 656, 916,
   'assets/commission-leandre.jpg', 1344, 756, false, true, 9, 'on_demand', 'show_sold_out')
on conflict (slug) do nothing;

insert into public.artwork_variants (
  artwork_id, format_code, format_label, dimensions_label,
  price_cents, frame_add_cents, stock_qty, sort_order, is_active
)
select
  a.id,
  f.format_code,
  f.format_label,
  f.dimensions_label,
  null::integer,
  null::integer,
  null::integer,
  f.sort_order,
  true
from public.artworks a
cross join (
  values
    ('a4', 'A4', '21 × 29,7 cm', 1),
    ('a3', 'A3', '29,7 × 42 cm', 2),
    ('50x70', '50 × 70', '50 × 70 cm', 3)
) as f(format_code, format_label, dimensions_label, sort_order)
on conflict (artwork_id, format_code) do nothing;
