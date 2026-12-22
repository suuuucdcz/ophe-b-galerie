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

function setOrderStatus(code, title, body) {
  const codeEl = $('#orderStatusCode');
  const titleEl = $('#orderStatusTitle');
  const bodyEl = $('#orderStatusBody');
  if (codeEl) codeEl.textContent = code;
  if (titleEl) titleEl.textContent = title;
  if (bodyEl) bodyEl.textContent = body;
}

async function initOrderConfirmation() {
  const sid = new URLSearchParams(window.location.search).get('session_id') || '';
  if (!/^cs_(?:test|live)_[a-zA-Z0-9]{10,120}$/.test(sid)) {
    setOrderStatus(
      'SUIVI DE COMMANDE',
      'AUCUNE COMMANDE À CONFIRMER',
      'Cette page s’affiche automatiquement à l’issue d’un paiement validé sur Stripe.'
    );
    return;
  }

  try {
    const res = await fetch(`/api/checkout-status?session_id=${encodeURIComponent(sid)}`, {
      headers: { Accept: 'application/json' }
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.verified && data.paymentStatus === 'paid') {
      clearCart();
      window.history.replaceState(null, '', window.location.pathname);
      setOrderStatus(
        'PAIEMENT CONFIRMÉ',
        'MERCI POUR VOTRE COMMANDE',
        'Votre règlement Stripe a bien été enregistré. Un reçu vous a été envoyé par e-mail et votre tirage va être préparé et signé avec soin à l’atelier dans la Loire (42).'
      );
      return;
    }
    if (res.ok && data?.verified && data.status === 'complete') {
      clearCart();
      window.history.replaceState(null, '', window.location.pathname);
      setOrderStatus(
        'COMMANDE ENREGISTRÉE',
        'PAIEMENT EN COURS DE VALIDATION',
        'Votre commande a bien été prise en compte. Elle sera préparée dès confirmation bancaire de votre règlement.'
      );
      return;
    }
    setOrderStatus(
      'PAIEMENT NON CONFIRMÉ',
      'COMMANDE NON FINALISÉE',
      'Aucun règlement validé n’a été trouvé pour ce lien. Votre panier est conservé si vous souhaitez réessayer.'
    );
  } catch {
    setOrderStatus(
      'VÉRIFICATION INDISPONIBLE',
      'IMPOSSIBLE DE VÉRIFIER POUR L’INSTANT',
      'Si vous venez de payer sur Stripe, un reçu officiel vous a été envoyé par e-mail.'
    );
  }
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
    loadPage(() => import('./pages/home.js?v=20261222'), ({ initHomePage }) => initHomePage());
  }
  if ($('#galleryGrid')) {
    loadPage(() => import('./pages/gallery.js?v=20261222'), ({ initGalleryPage }) => initGalleryPage());
  }
  if ($('#artworkPage')) {
    loadPage(() => import('./pages/artwork.js?v=20261222'), ({ initArtworkPage }) => initArtworkPage());
  }
  if ($('#customProjectForm')) {
    loadPage(() => import('./pages/custom.js?v=20261222'), ({ initCustomPage }) => initCustomPage());
  }
  if ($('#orderConfirmedSection')) {
    void initOrderConfirmation();
  }
});
