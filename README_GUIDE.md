# Ophé.B · Galerie d’Affiches & Illustrations

Site galerie multi-pages conçu sur mesure pour **Ophé.B** (`@ophe__b`, Loire 42).

## Architecture

- `index.html` : accueil exposition (hero diptyque, bande noire interactive *Sélection*, accrochage *Sur mesure* et *Identité*).
- `galerie.html` : onglet galerie dédié avec filtres par série et bascule **Grille / Index**.
- `oeuvres/*.html` : **9 pages dédiées** (une vraie page par affiche avec simulateur de format et d’encadrement, vue en situation, zoom plein écran et ajout au panier).
- `sur-mesure.html` : commandes personnalisées (affiches de naissance et projets uniques).
- `atelier.html` : présentation de l’atelier, logo officiel, projets d’identité visuelle (*Quai d’Astrée*, *Juliette*) et contact.
- `mentions-legales.html` et `politique-confidentialite.html` : informations légales (LCEN / RGPD).
- `styles/tokens.css`, `styles/base-floor.css`, `styles/gallery.css` : palette OKLCH WCAG 2.2 AA, typographies *Bricolage Grotesque* et *DM Sans* (Bunny Fonts), View Transitions natives.
- `js/catalog.js` et `js/site.js` : catalogue centralisé, panier persistant avec barre livraison offerte (dès 65 €), simulateur d’encadrement et récapitulatif de commande multi-canaux.

## Modifier les prix, les œuvres ou l’e-mail

Mettez à jour `js/catalog.js` et les pages HTML concernées dans `oeuvres/` si vous modifiez un titre ou un tarif.
