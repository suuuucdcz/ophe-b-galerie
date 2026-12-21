/* ==========================================================================
   Point d'entrée unique (ES Module natif) — charge uniquement la page active
   ========================================================================== */

import { hydrateCatalog, subscribeCatalog } from './config/catalog.js';
import { clearCart } from './core/cart-store.js';
import { $, $$ } from './core/dom.js';
import { initHeader } from './ui/header.js';
import { initLayers } from './ui/layers.js';
import { initCartDrawer } from './ui/cart-drawer.js';

function loadPage(loader, run) {
  loader()
    .then(run)
    .catch(() => {});
}

function syncContactSlots(cat) {
  if (!cat.email) return;
  $$('[data-client-slot="email"]').forEach((link) => {
    link.setAttribute('href', `mailto:${cat.email}`);
    const label = $('span', link);
    if (label && label.textContent.includes('@')) {
      label.textContent = cat.email;
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initHeader();
  initLayers();
  initCartDrawer();

  subscribeCatalog(syncContactSlots);
  void hydrateCatalog();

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
  if ($('#orderConfirmedSection')) {
    clearCart();
  }
});
