/* ==========================================================================
   Interface tiroir panier, récapitulatif & bascule Stripe Checkout sécurisée
   ========================================================================== */

import {
  artworkHref,
  getArt,
  getCatalog,
  getFmt,
  getFrm,
  priceOf,
  subscribeCatalog
} from '../config/catalog.js';
import { $, $$, assetUrl, el, eur, pageUrl, showToast } from '../core/dom.js';
import {
  buildCartMessage,
  getCart,
  removeCartItem,
  subscribeCart,
  updateCartQty
} from '../core/cart-store.js';
import { closeLayer, openLayer, openOrderRecap } from './layers.js';

let stripeModeActive = false;

export function bumpCartBadge() {
  const trigger = $('#cartTrigger');
  if (!trigger) return;
  trigger.classList.remove('is-bumped');
  void trigger.offsetWidth;
  trigger.classList.add('is-bumped');
}

function ensureCgvCheckbox(foot, checkoutBtn, show) {
  let box = $('#drawerCgvLabel', foot);
  if (!show) {
    if (box) box.classList.add('is-hidden');
    return;
  }
  if (!box) {
    const input = el('input', { type: 'checkbox', id: 'drawerCgvInput' });
    const link = el('a', {
      href: pageUrl('cgv.html'),
      target: '_blank',
      rel: 'noopener noreferrer',
      text: 'Conditions Générales de Vente'
    });
    box = el('label', { class: 'drawer-cgv', id: 'drawerCgvLabel' }, [
      input,
      el('span', null, ['J’accepte les ', link, '.'])
    ]);
    foot.insertBefore(box, checkoutBtn);
  }
  box.classList.remove('is-hidden');
}

function computeShipping(cat, subtotal) {
  const fee = typeof cat.shippingFee === 'number' && cat.shippingFee > 0 ? cat.shippingFee : 0;
  const threshold =
    typeof cat.freeShippingThreshold === 'number' && cat.freeShippingThreshold > 0
      ? cat.freeShippingThreshold
      : null;
  const shipping = threshold !== null && subtotal >= threshold ? 0 : fee;
  return { fee, threshold, shipping };
}

function updateShippingMeter(subtotal, allPriced, ship) {
  const meter = $('#shippingMeter');
  const meterText = $('#shippingMeterText');
  const meterFill = $('#shippingMeterFill');
  if (!meter || !meterText || !meterFill) return;

  const meterTrack = $('.shipping-meter__track', meter);
  if (!allPriced) {
    meter.classList.remove('is-free');
    meterText.textContent = 'Tarifs à définir avec l’artiste.';
    if (meterTrack) meterTrack.classList.add('is-hidden');
    return;
  }

  if (ship.fee > 0 && ship.threshold !== null) {
    const isFree = ship.shipping === 0;
    const remaining = Math.max(0, ship.threshold - subtotal);
    const pct = Math.min(100, Math.round((subtotal / ship.threshold) * 100));
    meter.classList.toggle('is-free', isFree);
    meterText.textContent = isFree
      ? 'Livraison offerte sur votre commande.'
      : `Plus que ${eur(remaining)} pour la livraison offerte (dès ${eur(ship.threshold)}).`;
    meterFill.style.width = `${pct}%`;
    if (meterTrack) meterTrack.classList.remove('is-hidden');
    return;
  }

  if (ship.shipping > 0) {
    meter.classList.remove('is-free');
    meterText.textContent = `Livraison suivie : ${eur(ship.shipping)} (emballage renforcé).`;
    if (meterTrack) meterTrack.classList.add('is-hidden');
    return;
  }

  meter.classList.add('is-free');
  meterText.textContent = 'Livraison suivie offerte (emballage renforcé).';
  if (meterTrack) meterTrack.classList.add('is-hidden');
}

function buildCartRow(item, shortLabel) {
  const art = getArt(item.id);
  if (!art) return null;

  const fmt = getFmt(item.format);
  const frm = getFrm(item.frame);
  const unit = priceOf(art, item.format, item.frame);
  const lineTotal = typeof unit === 'number' ? unit * item.qty : null;

  const minusBtn = el('button', { type: 'button', 'aria-label': `Retirer un exemplaire de ${art.title}`, text: '−' });
  const plusBtn = el('button', { type: 'button', 'aria-label': `Ajouter un exemplaire de ${art.title}`, text: '+' });
  const delBtn = el('button', { type: 'button', class: 'cart-row__remove', text: 'Retirer' });

  minusBtn.addEventListener('click', () => updateCartQty(item.key, -1));
  plusBtn.addEventListener('click', () => updateCartQty(item.key, 1));
  delBtn.addEventListener('click', () => removeCartItem(item.key));

  const fmtText = fmt.id === '50x70' ? fmt.dims : `${fmt.label} (${fmt.dims})`;
  const node = el('div', { class: 'cart-row' }, [
    el('a', { class: 'cart-row__thumb', href: artworkHref(art) }, [
      el('img', { src: assetUrl(art.image), alt: art.title, width: art.w, height: art.h })
    ]),
    el('div', null, [
      el('h3', { class: 'cart-row__title', text: art.title }),
      el('p', { class: 'cart-row__spec', text: `${fmtText} · ${frm.full}` }),
      el('div', { class: 'qty-box' }, [minusBtn, el('span', { text: String(item.qty) }), plusBtn])
    ]),
    el('div', { class: 'cart-row__end' }, [
      el('span', { text: lineTotal === null ? shortLabel : eur(lineTotal) }),
      delBtn
    ])
  ]);

  return { node, lineTotal };
}

function renderCart(items) {
  const cat = getCatalog();
  const totalCount = items.reduce((acc, item) => acc + item.qty, 0);
  $$('[data-cart-count]').forEach((node) => {
    node.textContent = String(totalCount);
  });

  const body = $('#cartItems');
  const foot = $('#cartFoot');
  const meter = $('#shippingMeter');
  const checkoutBtn = $('#checkoutBtn');
  if (!body || !foot) return;

  if (!items.length) {
    stripeModeActive = false;
    body.replaceChildren(
      el('p', { class: 'cart-empty', text: 'Votre panier est vide. Parcourez la galerie pour choisir un tirage.' })
    );
    foot.classList.add('is-hidden');
    if (meter) meter.classList.add('is-hidden');
    return;
  }

  foot.classList.remove('is-hidden');
  if (meter) meter.classList.remove('is-hidden');

  let subtotal = 0;
  let allPriced = true;
  const shortLabel = cat.shortPriceLabel || 'À définir';
  const fragment = document.createDocumentFragment();

  items.forEach((item) => {
    const built = buildCartRow(item, shortLabel);
    if (!built) return;
    if (built.lineTotal === null) allPriced = false;
    else subtotal += built.lineTotal;
    fragment.appendChild(built.node);
  });

  body.replaceChildren(fragment);

  const ship = computeShipping(cat, subtotal);
  updateShippingMeter(subtotal, allPriced, ship);

  const countRowEl = $('#cartItemCount');
  const totEl = $('#cartTotal');
  if (countRowEl) countRowEl.textContent = `${totalCount} ${totalCount > 1 ? 'tirages' : 'tirage'}`;

  const grandTotal = allPriced ? subtotal + ship.shipping : null;
  if (totEl) totEl.textContent = grandTotal === null ? shortLabel : eur(grandTotal);

  stripeModeActive = Boolean(cat.stripeEnabled && cat.shopOpen && allPriced);
  if (checkoutBtn) {
    ensureCgvCheckbox(foot, checkoutBtn, stripeModeActive);
    checkoutBtn.textContent = stripeModeActive
      ? `Payer par carte · ${eur(grandTotal)}`
      : 'Demander confirmation';
  }
}

async function startStripeCheckout(checkoutBtn) {
  const cgvInput = $('#drawerCgvInput');
  if (!cgvInput?.checked) {
    showToast('Veuillez accepter les CGV avant le paiement.');
    if (cgvInput) cgvInput.focus();
    return;
  }

  const prevLabel = checkoutBtn.textContent;
  checkoutBtn.disabled = true;
  checkoutBtn.textContent = 'Redirection vers Stripe…';

  try {
    const res = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ items: getCart(), cgvAccepted: true })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.url || !String(data.url).startsWith('https://checkout.stripe.com/')) {
      showToast(data?.error || 'Impossible d’ouvrir le paiement Stripe.');
      checkoutBtn.disabled = false;
      checkoutBtn.textContent = prevLabel;
      return;
    }
    window.location.href = data.url;
  } catch {
    showToast('Erreur réseau lors de la connexion à Stripe.');
    checkoutBtn.disabled = false;
    checkoutBtn.textContent = prevLabel;
  }
}

export function initCartDrawer() {
  subscribeCart(renderCart);
  subscribeCatalog(() => renderCart(getCart()));
  renderCart(getCart());

  const cartBtn = $('#cartTrigger');
  if (cartBtn) {
    cartBtn.addEventListener('click', () => openLayer('cartLayer', cartBtn));
  }

  const checkoutBtn = $('#checkoutBtn');
  if (checkoutBtn) {
    checkoutBtn.addEventListener('click', () => {
      if (!getCart().length) return;
      if (stripeModeActive) {
        void startStripeCheckout(checkoutBtn);
        return;
      }
      closeLayer('cartLayer');
      openOrderRecap(buildCartMessage(), 'Demande de tirages · Ophé.B');
    });
  }

  const copyBtn = $('#recapCopyBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const pre = $('#recapPre');
      if (!pre) return;
      try {
        await navigator.clipboard.writeText(pre.textContent);
        showToast('Message copié dans le presse-papiers');
      } catch {
        showToast('Sélectionnez puis copiez le texte ci-dessus');
      }
    });
  }
}
