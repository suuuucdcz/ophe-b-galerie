-- Migration 009: Align gallery artwork categories with Ophé.B's client feedback
-- New themes: villages (Villages), passe-partout (Passe-partout), enfants (Enfants),
--             fetes (Fêtes & Saisons), musique (Musique), solidaires (Éditions solidaires)

alter table public.artworks
  drop constraint if exists artworks_category_check;

update public.artworks
set category = 'villages',
    category_label = 'Villages'
where slug = 'chalmazel';

update public.artworks
set category = 'enfants',
    category_label = 'Enfants'
where slug in ('leandre-naissance', 'welcome-montgolfiere')
   or category = 'sur-mesure';

update public.artworks
set category = 'passe-partout',
    category_label = 'Passe-partout'
where category in ('pop', 'nature')
  and slug <> 'chalmazel';

alter table public.artworks
  add constraint artworks_category_check
  check (category in ('villages', 'passe-partout', 'enfants', 'fetes', 'musique', 'solidaires'));
