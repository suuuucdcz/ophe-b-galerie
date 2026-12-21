/* ==========================================================================
   Point d'entrée unique (ES Module natif) — charge uniquement la page active
   ========================================================================== */

import { $ } from './core/dom.js';
import { initHeader } from './ui/header.js';
import { initLayers } from './ui/layers.js';
import { initCartDrawer } from './ui/cart-drawer.js';

function loadPage(loader, run) {
  loader()
    .then(run)
    .catch(() => {});
}

document.addEventListener('DOMContentLoaded', () => {
  initHeader();
  initLayers();
  initCartDrawer();

  if ($('#expoHeroStage') || $('#shelfTrack')) {
    loadPage(() => import('./pages/home.js'), ({ initHomePage }) => initHomePage());
  }
  if ($('#galleryGrid')) {
    loadPage(() => import('./pages/gallery.js'), ({ initGalleryPage }) => initGalleryPage());
  }
  if ($('#artworkPage')) {
    loadPage(() => import('./pages/artwork.js'), ({ initArtworkPage }) => initArtworkPage());
  }
  if ($('#customProjectForm')) {
    loadPage(() => import('./pages/custom.js'), ({ initCustomPage }) => initCustomPage());
  }
});
