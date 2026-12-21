# Ophé.B · Illustratrice & Graphiste

Site galerie multi-pages modulaire conçu sur mesure pour **Ophé.B** (`@ophe__b`, Loire 42), hébergé sur **Netlify** et connecté à **Supabase Postgres + Storage** (région Paris `eu-west-3`).

## Architecture compartimentée

### 1. Site public (`public/`, seul dossier servi par le CDN)
- `index.html` : accueil galerie (hero illustré, étagère d’œuvres, exposition *En situation & projets*, bande atelier).
- `galerie.html` : galerie en grille avec menu déroulant par style, synchronisée en direct avec `/api/catalog`.
- `oeuvres/*.html` + `oeuvre.html` (route dynamique `/oeuvres/:slug`) : fiches œuvres avec formats, simulateur d’encadrement (*Nu / Chêne / Noyer / Noir*), gestion des stocks, plein écran et panier.
- `sur-mesure.html`, `atelier.html`, `mentions-legales.html`, `politique-confidentialite.html`.
- `styles/` : 8 feuilles CSS modulaires (`tokens`, `base-floor`, `layout`, `home`, `gallery`, `artwork`, `pages`, `overlays`).
- `js/` : ES Modules natifs sans variable globale (`main.js`, `config/catalog.js`, `config/catalog-fallback.js`, `core/dom.js`, `core/cart-store.js`, `ui/`, `pages/`).
- `.well-known/security.txt`, `robots.txt`, `sitemap.xml`, `llms.txt`.

### 2. Fonctions serveur (`netlify/functions/`, isolées hors `public/`)
- `catalog.mts` (`GET /api/catalog`) : lit les œuvres, variantes, stocks et réglages boutique depuis Supabase avec cache CDN (`stale-while-revalidate`) et en-têtes de sécurité dédiés.
- `keepalive.mts` (cron quotidien `0 4 * * *` UTC) : ping léger en lecture seule pour garder la base Supabase Free active en permanence.

### 3. Base de données & stockage (`supabase/migrations/`)
- `001_init_gallery_schema.sql` : tables `shop_settings`, `artworks`, `artwork_variants`, `orders`, `order_items`, index FK, triggers de disponibilité stock, politiques RLS (`app_metadata.role = 'admin'`) et bucket Storage `artworks` (images ≤ 5 Mo, sans SVG).
- `002_seed_initial_catalog.sql` : import des 9 œuvres initiales (tarifs à `NULL` = *Prix à définir*).
- `003_harden_anon_privileges.sql` : révocation stricte des privilèges `anon` sur `orders`, `order_items` et toute écriture.

### 4. Sécurité & Déploiement
- `netlify.toml` : `publish = "public"`, `functions.directory = "netlify/functions"`, rewrite `/oeuvres/:slug`, en-têtes OWASP uniques (`CSP` alignée, `HSTS preload`, `X-Frame-Options: DENY`), `noindex` sur previews.
- Variables Netlify (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`) gérées hors dépôt.
