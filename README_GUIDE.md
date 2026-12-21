# Ophé.B · Illustratrice & Graphiste

Site galerie multi-pages modulaire conçu sur mesure pour **Ophé.B** (`@ophe__b`, Loire 42), préparé pour **Netlify** et les futures briques e-commerce (espace pro `/admin`, gestion de stocks, paiement **Stripe Checkout**).

## Architecture modulaire

### Pages
- `index.html` : accueil galerie (hero illustré, étagère d’œuvres, exposition *En situation & projets*, bande atelier).
- `galerie.html` : galerie dédiée en grille avec menu déroulant par style.
- `oeuvres/*.html` : 9 fiches œuvres dédiées (format, simulateur d’encadrement *Nu / Chêne / Noyer / Noir*, vue en situation, plein écran, panier).
- `sur-mesure.html` : formulaire direct pour toute création graphique ou illustrée sur mesure.
- `atelier.html` : présentation, coordonnées avec icônes officielles et identité visuelle (*Quai d’Astrée*, *Juliette*).
- `mentions-legales.html` et `politique-confidentialite.html` : conformité LCEN / RGPD.

### Styles (`styles/`, compartimentés par domaine)
- `tokens.css` : palette OKLCH WCAG 2.2 AA, typographies, ombres et teintes de cadres.
- `base-floor.css` : reset, accessibilité clavier WCAG 2.2, `prefers-reduced-motion`, View Transitions.
- `layout.css` : structure partagée (header sticky, menu mobile, fil d’Ariane, boutons, pied de page).
- `home.css` : sections de l’accueil.
- `gallery.css` : menu déroulant de style et grille d’œuvres.
- `artwork.css` : scène adaptative, simulateur d’encadrement et bloc de configuration.
- `pages.css` : pages *Sur mesure*, *Atelier* et *Mentions légales*.
- `overlays.css` : tiroir panier, modale récapitulatif, lightbox plein écran et toast.

### JavaScript (`js/`, ES Modules natifs, zéro variable globale)
- `js/main.js` : point d’entrée unique chargeant dynamiquement uniquement le module de la page active.
- `js/config/catalog.js` : catalogue figé (`Object.freeze`), prêt à être connecté à la future base de données.
- `js/core/dom.js` : utilitaires DOM sans `innerHTML`, nettoyage d’entrées et gestion des chemins relatifs.
- `js/core/cart-store.js` : panier local durci (validation par liste blanche et abonnement pub/sub).
- `js/ui/header.js`, `js/ui/layers.js` et `js/ui/cart-drawer.js` : navigation, focus trap clavier, tiroir panier et modales.
- `js/pages/` : `home.js`, `gallery.js`, `artwork.js`, `custom.js`.

### Sécurité & Hébergement Netlify
- `netlify.toml` : configuration Netlify officielle (`publish = "."`, fonctions `netlify/functions` en `esbuild`, en-têtes OWASP uniques, `noindex` sur previews).
- `.well-known/security.txt`, `robots.txt`, `sitemap.xml`, `llms.txt`.
