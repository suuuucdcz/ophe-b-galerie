/* ==========================================================================
   Point d'entrée unique (ES Module natif) — charge uniquement la page active
   ========================================================================== */

import { hydrateCatalog, subscribeCatalog } from './config/catalog.js';
import { clearCart } from './core/cart-store.js';
import { $, $$, el } from './core/dom.js';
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

function syncShopNotice(cat) {
  const existing = $('#shopNoticeBar');
  const message =
    cat.vacationNotice ||
    (cat.shopOpen === false ? 'La boutique en ligne est momentanément en pause.' : '');
  if (!message) {
    if (existing) existing.remove();
    return;
  }
  if (existing) {
    const textEl = $('p', existing);
    if (textEl) textEl.textContent = message;
    return;
  }
  const header = $('#siteHeader');
  if (!header) return;
  const bar = el('div', { class: 'shop-notice-bar', id: 'shopNoticeBar', role: 'status' }, [
    el('p', { class: 'container', text: message })
  ]);
  header.insertAdjacentElement('afterend', bar);
}

function trackPageView() {
  if ($('#orderConfirmedSection')) return;
  const mobile = Boolean(window.matchMedia && window.matchMedia('(max-width: 768px)').matches);
  fetch('/api/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      path: window.location.pathname,
      referrer: document.referrer || '',
      mobile
    }),
    keepalive: true
  }).catch(() => {});
}

document.addEventListener('DOMContentLoaded', () => {
  initHeader();
  initLayers();
  initCartDrawer();

  subscribeCatalog((cat) => {
    syncContactSlots(cat);
    syncShopNotice(cat);
  });
  void hydrateCatalog();
  trackPageView();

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
    const sid = new URLSearchParams(window.location.search).get('session_id') || '';
    if (/^cs_(?:test|live)_[a-zA-Z0-9]{10,}$/.test(sid)) {
      clearCart();
      window.history.replaceState(null, '', window.location.pathname);
    }
  }
});
