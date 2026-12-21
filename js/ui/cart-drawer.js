/* ==========================================================================
   Interface tiroir panier & actions récapitulatif (rendu DOM sans innerHTML)
   ========================================================================== */

import { CATALOG, getArt, getFmt, getFrm, priceOf } from '../config/catalog.js';
import { $, $$, assetUrl, el, eur, pageUrl, showToast } from '../core/dom.js';
import {
  buildCartMessage,
  getCart,
  removeCartItem,
  subscribeCart,
  updateCartQty
} from '../core/cart-store.js';
import { closeLayer, openLayer, openOrderRecap } from './layers.js';

export function bumpCartBadge() {
  const trigger = $('#cartTrigger');
  if (!trigger) return;
  trigger.classList.remove('is-bumped');
  void trigger.offsetWidth;
  trigger.classList.add('is-bumped');
}

function renderCart(items) {
  const totalCount = items.reduce((acc, item) => acc + item.qty, 0);
  $$('[data-cart-count]').forEach((node) => {
    node.textContent = String(totalCount);
  });

  const body = $('#cartItems');
  const foot = $('#cartFoot');
  const meter = $('#shippingMeter');
  const meterText = $('#shippingMeterText');
  const meterFill = $('#shippingMeterFill');
  if (!body || !foot) return;

  if (!items.length) {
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
  const shortLabel = CATALOG.shortPriceLabel || 'À définir';
  const fragment = document.createDocumentFragment();

  items.forEach((item) => {
    const art = getArt(item.id);
    if (!art) return;
    const fmt = getFmt(item.format);
    const frm = getFrm(item.frame);
    const unit = priceOf(art, item.format, item.frame);
    const lineTotal = typeof unit === 'number' ? unit * item.qty : null;
    if (lineTotal === null) allPriced = false;
    else subtotal += lineTotal;

    const minusBtn = el('button', { type: 'button', 'aria-label': `Retirer un exemplaire de ${art.title}`, text: '−' });
    const plusBtn = el('button', { type: 'button', 'aria-label': `Ajouter un exemplaire de ${art.title}`, text: '+' });
    const delBtn = el('button', { type: 'button', class: 'cart-row__remove', text: 'Retirer' });

    minusBtn.addEventListener('click', () => updateCartQty(item.key, -1));
    plusBtn.addEventListener('click', () => updateCartQty(item.key, 1));
    delBtn.addEventListener('click', () => removeCartItem(item.key));

    const fmtText = fmt.id === '50x70' ? fmt.dims : `${fmt.label} (${fmt.dims})`;

    fragment.appendChild(
      el('div', { class: 'cart-row' }, [
        el('a', { class: 'cart-row__thumb', href: pageUrl(`oeuvres/${art.id}.html`) }, [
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
      ])
    );
  });

  body.replaceChildren(fragment);

  const hasShippingRules =
    allPriced &&
    typeof CATALOG.freeShippingThreshold === 'number' &&
    typeof CATALOG.shippingFee === 'number';

  const meterTrack = meter ? $('.shipping-meter__track', meter) : null;
  if (meter && meterText && meterFill) {
    if (hasShippingRules) {
      const isFree = subtotal >= CATALOG.freeShippingThreshold;
      const remaining = Math.max(0, CATALOG.freeShippingThreshold - subtotal);
      const pct = Math.min(100, Math.round((subtotal / CATALOG.freeShippingThreshold) * 100));
      meter.classList.toggle('is-free', isFree);
      meterText.textContent = isFree
        ? 'Livraison offerte sur votre commande.'
        : `Plus que ${eur(remaining)} pour la livraison offerte (dès ${eur(CATALOG.freeShippingThreshold)}).`;
      meterFill.style.width = `${pct}%`;
      if (meterTrack) meterTrack.classList.remove('is-hidden');
    } else {
      meter.classList.remove('is-free');
      meterText.textContent = 'Tarifs à définir avec l’artiste.';
      if (meterTrack) meterTrack.classList.add('is-hidden');
    }
  }

  const countRowEl = $('#cartItemCount');
  const subEl = $('#cartSubtotal');
  const shipEl = $('#cartShipping');
  const totEl = $('#cartTotal');
  if (countRowEl) countRowEl.textContent = `${totalCount} ${totalCount > 1 ? 'tirages' : 'tirage'}`;

  if (hasShippingRules) {
    const isFree = subtotal >= CATALOG.freeShippingThreshold;
    const shipping = isFree ? 0 : CATALOG.shippingFee;
    if (subEl) subEl.textContent = eur(subtotal);
    if (shipEl) shipEl.textContent = isFree ? 'Offerte' : eur(shipping);
    if (totEl) totEl.textContent = eur(subtotal + shipping);
  } else {
    if (subEl) subEl.textContent = shortLabel;
    if (shipEl) shipEl.textContent = shortLabel;
    if (totEl) totEl.textContent = shortLabel;
  }
}

export function initCartDrawer() {
  subscribeCart(renderCart);
  renderCart(getCart());

  const cartBtn = $('#cartTrigger');
  if (cartBtn) {
    cartBtn.addEventListener('click', () => openLayer('cartLayer', cartBtn));
  }

  const checkoutBtn = $('#checkoutBtn');
  if (checkoutBtn) {
    checkoutBtn.addEventListener('click', () => {
      if (!getCart().length) return;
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
