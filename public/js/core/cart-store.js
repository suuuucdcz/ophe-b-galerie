/* ==========================================================================
   Magasin panier local durci (liste blanche, stock vérifié, synchro onglets)
   ========================================================================== */

import {
  getArt,
  getCatalog,
  getFmt,
  getFrm,
  hasFmt,
  hasFrm,
  isVariantSoldOut,
  priceOf,
  subscribeCatalog,
  variantStockOf
} from '../config/catalog.js';
import { eur } from './dom.js';

const CART_KEY = 'opheb_gallery_cart_v3';
const MAX_CART_ITEMS = 30;
const MAX_ITEM_QTY = 20;

const listeners = new Set();

function maxQtyFor(art, fmtId) {
  const stock = variantStockOf(art, fmtId);
  if (typeof stock === 'number') return Math.min(MAX_ITEM_QTY, stock);
  return MAX_ITEM_QTY;
}

function sanitizeCart(rawList) {
  if (!Array.isArray(rawList)) return [];
  const merged = new Map();

  for (const entry of rawList) {
    if (!entry || typeof entry !== 'object') continue;
    const art = getArt(entry.id);
    if (!art || art.isCustom || isVariantSoldOut(art, entry.format)) continue;
    if (!hasFmt(entry.format) || !hasFrm(entry.frame)) continue;

    const cap = maxQtyFor(art, entry.format);
    const qty = Math.min(cap, Math.max(1, Math.floor(Number(entry.qty) || 0)));
    if (!Number.isFinite(qty) || qty < 1) continue;

    const key = `${art.id}__${entry.format}__${entry.frame}`;
    const prev = merged.get(key);
    if (prev) {
      prev.qty = Math.min(cap, prev.qty + qty);
    } else if (merged.size < MAX_CART_ITEMS) {
      merged.set(key, { key, id: art.id, format: entry.format, frame: entry.frame, qty });
    }
  }
  return Array.from(merged.values());
}

function readCart() {
  try {
    return sanitizeCart(JSON.parse(localStorage.getItem(CART_KEY) || '[]'));
  } catch {
    return [];
  }
}

let items = readCart();

const snapshot = () => items.map((item) => ({ ...item }));

function notify() {
  const next = snapshot();
  listeners.forEach((fn) => fn(next));
}

function persist() {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
  } catch {
    /* stockage indisponible en navigation privée stricte */
  }
  notify();
}

window.addEventListener('storage', (e) => {
  if (e.key !== CART_KEY) return;
  items = readCart();
  notify();
});

subscribeCatalog(() => {
  items = readCart();
  notify();
});

export function getCart() {
  return snapshot();
}

export function subscribeCart(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function addCartItem(artId, fmtId, frmId) {
  const art = getArt(artId);
  if (!art || art.isCustom || !hasFmt(fmtId) || !hasFrm(frmId)) return false;
  if (isVariantSoldOut(art, fmtId)) return false;

  const cap = maxQtyFor(art, fmtId);
  const key = `${art.id}__${fmtId}__${frmId}`;
  const existing = items.find((i) => i.key === key);
  if (existing) {
    existing.qty = Math.min(cap, existing.qty + 1);
  } else if (items.length < MAX_CART_ITEMS) {
    items.push({ key, id: art.id, format: fmtId, frame: frmId, qty: 1 });
  }
  persist();
  return true;
}

export function updateCartQty(key, delta) {
  const entry = items.find((i) => i.key === key);
  if (!entry) return;
  const art = getArt(entry.id);
  const cap = art ? maxQtyFor(art, entry.format) : MAX_ITEM_QTY;
  entry.qty = Math.min(cap, entry.qty + delta);
  if (entry.qty <= 0) {
    items = items.filter((i) => i.key !== key);
  }
  persist();
}

export function removeCartItem(key) {
  items = items.filter((i) => i.key !== key);
  persist();
}

export function clearCart() {
  items = [];
  persist();
}

export function buildCartMessage() {
  const cat = getCatalog();
  let subtotal = 0;
  let allPriced = true;

  const lines = items
    .map((item) => {
      const art = getArt(item.id);
      if (!art) return null;
      const fmt = getFmt(item.format);
      const frm = getFrm(item.frame);
      const unit = priceOf(art, item.format, item.frame);
      if (typeof unit !== 'number') {
        allPriced = false;
        return `• ${item.qty}× ${art.title} · ${fmt.label} (${frm.full})`;
      }
      subtotal += unit * item.qty;
      return `• ${item.qty}× ${art.title} · ${fmt.label} (${frm.full}) : ${eur(unit * item.qty)}`;
    })
    .filter(Boolean);

  const hasShippingRules =
    allPriced &&
    typeof cat.freeShippingThreshold === 'number' &&
    typeof cat.shippingFee === 'number';

  const body = [
    'Bonjour Ophé.B,',
    '',
    hasShippingRules
      ? 'Je souhaite commander les tirages suivants :'
      : 'Je suis intéressé·e par les tirages suivants :',
    ...lines,
    ''
  ];

  if (hasShippingRules) {
    const isFree = subtotal >= cat.freeShippingThreshold;
    const shipping = isFree ? 0 : cat.shippingFee;
    body.push(
      `Sous-total : ${eur(subtotal)}`,
      `Livraison : ${isFree ? 'Offerte' : eur(shipping)}`,
      `Total estimé : ${eur(subtotal + shipping)}`
    );
  } else {
    body.push('Tarif et frais de livraison à confirmer ensemble.');
  }
  body.push('', 'Merci !');

  return body.join('\n');
}
