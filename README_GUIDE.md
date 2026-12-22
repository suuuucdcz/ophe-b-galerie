# Ophé.B · Illustratrice & Graphiste

Site galerie e-commerce et studio sur mesure conçu pour **Ophé.B** (`@ophe__b`, Loire 42), hébergé sur **Netlify** avec base **Supabase Postgres + Storage** (Paris `eu-west-3`) et paiements **Stripe Checkout**.

## Architecture

### 1. Site public (`public/`, seul dossier servi par le CDN)
- `index.html` : accueil galerie (hero illustré, étagère dynamique pilotée par *Mise en avant accueil*, exposition *En situation & projets*, bande atelier).
- `galerie.html` : galerie filtrable par style, synchronisée en direct avec `/api/catalog`.
- `oeuvre.html` (modèle unique SSR servi sur `/oeuvres/:slug` par `artwork-seo.mts`) : fiches œuvres unifiées avec formats, simulateur d’encadrement (*Nu / Chêne / Noyer / Noir*), stocks temps réel, plein écran et panier.
- `sur-mesure.html`, `atelier.html`, `commande-confirmee.html` (`noindex`), `cgv.html`, `mentions-legales.html`, `politique-confidentialite.html`.
- `admin.html` (`/admin`, `noindex, nofollow, noarchive`) : espace pro mobile-first (gestion des œuvres, upload photo avec suppression EXIF/GPS côté client, réglages boutique, suivi des commandes et statistiques sans cookie).
- `styles/` : 9 feuilles CSS modulaires (`tokens`, `base-floor`, `layout`, `home`, `gallery`, `artwork`, `pages`, `overlays`, `admin`).
- `js/` : ES Modules natifs sans variable globale ni `.innerHTML` (`main.js`, `config/`, `core/`, `ui/`, `pages/`, `admin/`).
- `.well-known/security.txt`, `robots.txt`, `llms.txt`.

### 2. Fonctions serveur (`netlify/functions/` & `netlify/lib/`, hors `public/`)
- **Boutique & SEO** :
  - `catalog.mts` (`GET /api/catalog`) : expose le catalogue publié, variantes, stocks, réglages et état Stripe (`cache stale-while-revalidate`).
  - `artwork-seo.mts` (`GET /oeuvres/:slug`) : rendu SEO serveur (`<title>`, `<meta description>`, `<link rel="canonical">`, Open Graph, JSON-LD `VisualArtwork` / `BreadcrumbList` / `Product`), redirection `301` des anciens liens `.html`, vrai `404 noindex` sur slug inconnu et `503 Retry-After` en cas de panne base (zéro risque de désindexation Google).
  - `sitemap.mts` (`GET /sitemap.xml`) : sitemap XML dynamique avec vraies dates `<lastmod>` issues de Supabase.
  - `keepalive.mts` (cron quotidien `0 4 * * *` UTC) : maintient la base Supabase Free active.
- **Paiement Stripe** :
  - `checkout.mts` (`POST /api/checkout`, rate-limit `15 / 60s / IP`) : recalcule tous les prix, frais de port et stocks cumulés côté serveur avant de créer une session Stripe Checkout (expiration 30 min).
  - `stripe-webhook.mts` (`POST /api/stripe-webhook`) : vérifie la signature HMAC-SHA256 (`timingSafeEqual` + fenêtre 300 s), traite `checkout.session.completed`, `checkout.session.async_payment_succeeded` (SEPA/différés) et `charge.refunded`, enregistre les commandes atomiquement avec détection de survente.
- **Espace Atelier (`/admin`)** :
  - `admin-login.mts` (`POST /api/admin/login`, rate-limit `8 / 180s / IP`), `admin-session.mts` (`/api/admin/session` & `/api/admin/logout` avec révocation globale serveur), `admin-artworks.mts` (verrouillage optimiste sur `updated_at`), `admin-settings.mts`, `admin-orders.mts`, `admin-upload.mts` (validation magic-bytes ≤ 4 Mo), `admin-stats.mts` (RPC SQL agrégée sans limite 1 000 lignes).
  - Cookies `HttpOnly; Secure; SameSite=Strict; Path=/api/admin` + double protection CSRF (`Origin` + `X-Requested-With: opheb-admin`) + zéro clé `service_role` dans `/admin` (RLS Postgres exécuté avec le JWT admin vérifié).
- **Audience sans cookie (CNIL)** :
  - `track.mts` (`POST /api/track`) : compteurs quotidiens agrégés sans cookie, sans IP et sans donnée personnelle (validation stricte du chemin et des slugs existants, classification domaine exacte).

### 3. Base de données & stockage (`supabase/migrations/`)
- `001` à `007` : schéma complet (`shop_settings`, `artworks`, `artwork_variants`, `orders`, `order_items`, `page_views_daily`), triggers stock + horodatage, RLS strict `app_metadata ->> 'role' = 'admin'`, bucket Storage `artworks` (`≤ 5 Mo`, `webp/jpeg/png/avif` uniquement), RPC `fulfill_stripe_order` (idempotente + alerte survente), `mark_stripe_order_refunded`, `record_page_view`, et `get_admin_stats`.

## Commandes & vérifications

```bash
npm test                     # Suite de tests unitaires (node --test)
sonar analyze secrets .      # Scan anti-secrets SonarQube CLI
```

## Variables d’environnement Netlify (hors dépôt)
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` (uniquement pour webhooks Stripe et compteurs `track.mts`)
- `STRIPE_SECRET_KEY` (`sk_test_...` en test, `sk_live_...` en production)
- `STRIPE_WEBHOOK_SECRET` (`whsec_...`)

## Checklist avant mise en ligne commerciale (Ophé.B)
1. Compléter les mentions légales, CGV et confidentialité avec les vraies informations d’Ophé.B (nom, statut, SIRET, adresse, médiateur de la consommation, délai de livraison).
2. Brancher le nom de domaine définitif dans Netlify, puis déclarer le site et `/sitemap.xml` dans **Google Search Console**.
3. Créer le compte admin d’Ophé.B dans Supabase Auth (avec `raw_app_meta_data.role = 'admin'`), désactiver les inscriptions publiques et activer *Leaked Password Protection*.
4. Renseigner les vrais frais de port (ou `0` si offerts) dans `/admin → Boutique`, puis les tarifs des œuvres, et basculer les 2 clés Stripe en mode **Live** (webhook abonné à `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`).
