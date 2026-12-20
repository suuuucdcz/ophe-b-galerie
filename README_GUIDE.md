# Ophé.B · Illustratrice & Graphiste

Site galerie multi-pages statique conçu sur mesure pour **Ophé.B** (`@ophe__b`, Loire 42) et hébergé sur GitHub Pages.

## Architecture

- `index.html` : accueil galerie (mur illustré plein cadre, étagère d’œuvres disponibles, grille d’exposition *En situation & projets* et présentation de l’atelier).
- `galerie.html` : onglet galerie dédié en grille avec menu déroulant par style (*Tout*, *Pop & Humour*, *Musique & Nature*, *Sur mesure*).
- `oeuvres/*.html` : **9 pages dédiées** (une fiche par affiche avec choix du format, simulateur d’encadrement *Nu / Chêne / Noyer / Noir*, vue en situation, plein écran et ajout au panier).
- `sur-mesure.html` : formulaire direct pour toute création sur mesure (identité visuelle, carte de visite, faire-part, affiche ou illustration).
- `atelier.html` : présentation de l’atelier, logo officiel, coordonnées avec icônes directes et réalisations d’identité visuelle (*Quai d’Astrée*, *Juliette*).
- `mentions-legales.html` et `politique-confidentialite.html` : informations légales (LCEN / RGPD).
- `styles/tokens.css`, `styles/base-floor.css`, `styles/gallery.css` : palette OKLCH WCAG 2.2 AA, typographies *Bricolage Grotesque* et *DM Sans* (Bunny Fonts), transitions natives entre pages.
- `js/catalog.js` et `js/site.js` : catalogue figé (`Object.freeze`) prêt à recevoir la grille tarifaire définitive de l’artiste, panier local validé, simulateur d’encadrement et récapitulatif de demande sans `innerHTML`.
- `_headers`, `.well-known/security.txt`, `robots.txt`, `sitemap.xml`, `llms.txt` : durcissement CSP/en-têtes et indexation propre.

## Modifier les prix, les œuvres ou l’e-mail

Mettez à jour `js/catalog.js` et les pages HTML concernées (notamment `oeuvres/` pour un titre ou un tarif).
