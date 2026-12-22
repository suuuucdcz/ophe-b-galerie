-- Migration 008: Expand gallery catalog to 27 artworks from @ophe__b and refine categories into 6 clean themes
-- Categories: pop (Pop & Graphique), nature (Nature & Lieux), fetes (Fêtes & Saisons),
--             musique (Musique), solidaires (Éditions solidaires), sur-mesure (Sur mesure)

alter table public.artworks
  drop constraint if exists artworks_category_check;

-- 1. Update the 9 existing artworks with refined categories, real creation years, sort order, and in-situ room photos
update public.artworks
set catalog_num = '01',
    category = 'pop',
    category_label = 'Pop & Graphique',
    sort_order = 1,
    is_featured = true
where slug = 'summer-2026';

update public.artworks
set catalog_num = '03',
    category = 'pop',
    category_label = 'Pop & Graphique',
    sort_order = 3,
    is_featured = true
where slug = 'homard-toilettes';

update public.artworks
set catalog_num = '04',
    category = 'pop',
    category_label = 'Pop & Graphique',
    sort_order = 4,
    is_featured = true
where slug = 'coin-coin-queen';

update public.artworks
set catalog_num = '07',
    title = 'Boobs Gang (Marguerites)',
    year = '2026',
    category = 'solidaires',
    category_label = 'Éditions solidaires',
    room_image_url = 'assets/rooms/boobs-gang-room.jpg',
    room_image_width = 1126,
    room_image_height = 1200,
    sort_order = 7
where slug = 'boobs-gang';

update public.artworks
set catalog_num = '10',
    year = '2026',
    category = 'nature',
    category_label = 'Nature & Lieux',
    room_image_url = 'assets/rooms/coeur-artichaut-room.jpg',
    room_image_width = 900,
    room_image_height = 1200,
    sort_order = 10
where slug = 'coeur-artichaut';

update public.artworks
set catalog_num = '12',
    year = '2026',
    category = 'musique',
    category_label = 'Musique',
    room_image_url = 'assets/rooms/fete-la-musique-room.jpg',
    room_image_width = 960,
    room_image_height = 1200,
    sort_order = 12
where slug = 'fete-la-musique';

update public.artworks
set catalog_num = '13',
    year = '2025',
    category = 'musique',
    category_label = 'Musique',
    sort_order = 13
where slug = 'fete-musique-vinyle';

update public.artworks
set catalog_num = '15',
    year = '2025',
    category = 'fetes',
    category_label = 'Fêtes & Saisons',
    sort_order = 15
where slug = 'halloween';

update public.artworks
set catalog_num = '26',
    year = '2026',
    category = 'sur-mesure',
    category_label = 'Sur mesure',
    sort_order = 26
where slug = 'leandre-naissance';

-- Safeguard in case any custom row still used the legacy category slug
update public.artworks
set category = 'nature',
    category_label = 'Nature & Lieux'
where category = 'musique-nature';

alter table public.artworks
  add constraint artworks_category_check
  check (category in ('pop', 'nature', 'fetes', 'musique', 'solidaires', 'sur-mesure'));

-- 2. Insert 18 additional sellable original creations from @ophe__b (prices NULL = "Prix à définir")
insert into public.artworks (
  slug, catalog_num, title, year, category, category_label, note, paper,
  is_custom, image_url, image_width, image_height,
  room_image_url, room_image_width, room_image_height,
  is_featured, is_published, sort_order, stock_mode, out_of_stock_behavior
) values
  ('chalmazel', '02', 'Chalmazel', '2025', 'nature', 'Nature & Lieux',
   'Hommage à la station de ski de Chalmazel (Loire 42) : télésiège, sapins enneigés et chalet Les Épilobes.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/chalmazel.jpg', 960, 1280,
   'assets/rooms/chalmazel-room.jpg', 904, 1200, true, true, 2, 'on_demand', 'show_sold_out'),

  ('un-peu-beaucoup-a-la-folie', '05', 'Un peu, beaucoup, à la folie', '2026', 'nature', 'Nature & Lieux',
   'Marguerite rose dessinée sur lettrage bulle ton sur ton, poésie florale signée Ophé.B.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/un-peu-beaucoup-a-la-folie.jpg', 879, 948,
   null, null, null, false, true, 5, 'on_demand', 'show_sold_out'),

  ('open-your-eyes', '06', 'Open Your Eyes', '2024', 'pop', 'Pop & Graphique',
   'Timbre-poste terracotta, bocal curieux et tentacules de poulpe orange brillant.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/open-your-eyes.jpg', 1027, 1280,
   'assets/rooms/open-your-eyes-room.jpg', 722, 1200, false, true, 6, 'on_demand', 'show_sold_out'),

  ('boobs-gang-silhouettes', '08', 'Boobs Gang (Silhouettes)', '2026', 'solidaires', 'Éditions solidaires',
   'Édition solidaire Octobre Rose, fond rose framboise et traits blancs célébrant tous les corps.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/boobs-gang-silhouettes.jpg', 960, 1280,
   'assets/rooms/boobs-gang-silhouettes-room.jpg', 1054, 1060, false, true, 8, 'on_demand', 'show_sold_out'),

  ('octobre-rose', '09', 'Octobre Rose', '2025', 'solidaires', 'Éditions solidaires',
   'Affiche typographique solidaire rose sur blanc : « Lutter tous ensemble contre le cancer du sein ».',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/octobre-rose.jpg', 596, 794,
   null, null, null, false, true, 9, 'on_demand', 'show_sold_out'),

  ('oiseau-botanique', '11', 'L’Oiseau', '2023', 'nature', 'Nature & Lieux',
   'Oiseau huppé bleu pétrole et rouille sur feuillage botanique au trait blanc fin, fond pêche poudré.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/oiseau-botanique.jpg', 1025, 1280,
   null, null, null, false, true, 11, 'on_demand', 'show_sold_out'),

  ('fete-musique-terracotta', '14', 'Fête de la Musique (Terracotta)', '2025', 'musique', 'Musique',
   'Édition monochrome terracotta et pêche autour d’une platine vinyle Summer Vibes.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/fete-musique-terracotta.jpg', 861, 1238,
   'assets/rooms/fete-musique-terracotta-room.jpg', 963, 1200, false, true, 14, 'on_demand', 'show_sold_out'),

  ('boo-halloween', '16', 'Boo !', '2023', 'fetes', 'Fêtes & Saisons',
   'Citrouille rose pop, fantôme complice, bougies allumées et fiole curieuse sur fond ondulé.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/boo-halloween.jpg', 1280, 1280,
   null, null, null, false, true, 16, 'on_demand', 'show_sold_out'),

  ('joyeuses-paques', '17', 'Joyeuses Pâques', '2025', 'fetes', 'Fêtes & Saisons',
   'Œuf ruban rose, oreilles de lapin, couronne de fleurs bleues, tulipes et abeille de printemps.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/joyeuses-paques.jpg', 876, 1262,
   'assets/rooms/joyeuses-paques-room.jpg', 963, 1200, false, true, 17, 'on_demand', 'show_sold_out'),

  ('happy-easter', '18', 'Happy Easter (Lapin & Tulipes)', '2022', 'fetes', 'Fêtes & Saisons',
   'Triptyque graphique printanier rose et orange : lapin curieux, panier d’œufs et tulipes.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/happy-easter.jpg', 1280, 1280,
   null, null, null, false, true, 18, 'on_demand', 'show_sold_out'),

  ('joyeuses-fetes', '19', 'Joyeuses Fêtes', '2024', 'fetes', 'Fêtes & Saisons',
   'Table de réveillon sur fond vert sauge : gâteau d’hiver, bougies torsadées, houx et chat curieux.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/joyeuses-fetes.jpg', 1280, 1280,
   'assets/rooms/joyeuses-fetes-room.jpg', 1200, 1200, false, true, 19, 'on_demand', 'show_sold_out'),

  ('joyeux-noel', '20', 'Joyeux Noël', '2022', 'fetes', 'Fêtes & Saisons',
   'Façades d’hiver sous la neige, fenêtres illuminées, réverbères, sapins et bonhomme de neige.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/joyeux-noel.jpg', 1273, 1280,
   'assets/rooms/joyeux-noel-room.jpg', 1200, 1200, false, true, 20, 'on_demand', 'show_sold_out'),

  ('carnaval', '21', 'Carnaval', '2023', 'fetes', 'Fêtes & Saisons',
   'Masque vénitien dessiné au trait blanc délicat sur drapé satin vert émeraude.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/carnaval.jpg', 1280, 1280,
   null, null, null, false, true, 21, 'on_demand', 'show_sold_out'),

  ('orange-portrait', '22', 'Orange', '2021', 'pop', 'Pop & Graphique',
   'Portrait de profil au trait noir organique, couronne de pétales et disques orange vif.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/orange-portrait.jpg', 1280, 1280,
   null, null, null, false, true, 22, 'on_demand', 'show_sold_out'),

  ('combattant-magenta', '23', 'Combattant I (Magenta)', '2021', 'nature', 'Nature & Lieux',
   'Série Combattants (01/03) : poisson combattant magenta et rose lumineux sur fond noir profond.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/combattant-magenta.jpg', 1280, 1280,
   null, null, null, false, true, 23, 'on_demand', 'show_sold_out'),

  ('combattant-violet', '24', 'Combattant II (Violet)', '2021', 'nature', 'Nature & Lieux',
   'Série Combattants (02/03) : poisson combattant violet électrique et bleu sur fond noir profond.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/combattant-violet.jpg', 1280, 1280,
   null, null, null, false, true, 24, 'on_demand', 'show_sold_out'),

  ('combattant-azur', '25', 'Combattant III (Azur)', '2021', 'nature', 'Nature & Lieux',
   'Série Combattants (03/03) : poisson combattant azur et corail sur fond noir profond.',
   'Papier coton mat 300 g · Tirage signé',
   false, 'assets/artworks/combattant-azur.jpg', 1280, 1280,
   null, null, null, false, true, 25, 'on_demand', 'show_sold_out'),

  ('welcome-montgolfiere', '27', 'Montgolfière (Naissance)', '2023', 'sur-mesure', 'Sur mesure',
   'Affiche de naissance personnalisable (montgolfière sauge, ourson et lapin dans les nuages).',
   'Création originale unique · Papier coton mat 300 g',
   true, 'assets/artworks/welcome-montgolfiere.jpg', 1280, 1280,
   'assets/rooms/welcome-montgolfiere-room.jpg', 1200, 1200, false, true, 27, 'on_demand', 'show_sold_out')
on conflict (slug) do nothing;

-- 3. Create A4 / A3 / 50x70 variants for every newly added artwork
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
