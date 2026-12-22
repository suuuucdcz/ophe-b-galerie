/* ==========================================================================
   Magasin panier local durci (liste blanche, stock vérifié, synchro onglets)
   ========================================================================== */

import {
  computeShipping,
  getArt,
  getCatalog,
  getFmt,
  getFrm,
  hasFmt,
  hasFrm,
  isFormatActive,
  isVariantSoldOut,
  priceOf,
  subscribeCatalog,
  variantStockOf
} from '../config/catalog.js';
import { eur, showToast } from './dom.js';

const CART_KEY = 'opheb_gallery_cart_v3';
const MAX_CART_ITEMS = 30;
const MAX_ITEM_QTY = 20;

const listeners = new Set();

function maxQtyFor(art, fmtId) {
  const stock = variantStockOf(art, fmtId);
  if (typeof stock === 'number') return Math.min(MAX_ITEM_QTY, stock);
  return MAX_ITEM_QTY;
}

function variantUsedQty(list, artId, fmtId, excludeKey = null) {
  let sum = 0;
  for (const item of list) {
    if (item.id === artId && item.format === fmtId && item.key !== excludeKey) {
      sum += item.qty;
    }
  }
  return sum;
}

function parseValidCartEntry(entry, usedByVariant) {
  if (!entry || typeof entry !== 'object') return null;
  if (!hasFmt(entry.format) || !hasFrm(entry.frame)) return null;
  const art = getArt(entry.id);
  if (!art || art.isCustom || !isFormatActive(art, entry.format) || isVariantSoldOut(art, entry.format)) {
    return null;
  }

  const vKey = `${art.id}__${entry.format}`;
  const remaining = maxQtyFor(art, entry.format) - (usedByVariant.get(vKey) || 0);
  if (remaining <= 0) return null;

  const qty = Math.min(remaining, Math.max(1, Math.floor(Number(entry.qty) || 0)));
  if (!Number.isFinite(qty) || qty < 1) return null;

  return { vKey, key: `${vKey}__${entry.frame}`, id: art.id, format: entry.format, frame: entry.frame, qty };
}

function sanitizeCart(rawList) {
  if (!Array.isArray(rawList)) return [];
  const merged = new Map();
  const usedByVariant = new Map();

  for (const entry of rawList) {
    const valid = parseValidCartEntry(entry, usedByVariant);
    if (!valid) continue;

    const prev = merged.get(valid.key);
    if (prev) {
      prev.qty += valid.qty;
      usedByVariant.set(valid.vKey, (usedByVariant.get(valid.vKey) || 0) + valid.qty);
    } else if (merged.size < MAX_CART_ITEMS) {
      merged.set(valid.key, {
        key: valid.key,
        id: valid.id,
        format: valid.format,
        frame: valid.frame,
        qty: valid.qty
      });
      usedByVariant.set(valid.vKey, (usedByVariant.get(valid.vKey) || 0) + valid.qty);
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
  if (!isFormatActive(art, fmtId) || isVariantSoldOut(art, fmtId)) return false;

  const cap = maxQtyFor(art, fmtId);
  const used = variantUsedQty(items, art.id, fmtId);
  if (used >= cap) {
    showToast(`Stock maximum atteint pour ce format (${cap} disponible${cap > 1 ? 's' : ''}).`);
    return false;
  }

  const key = `${art.id}__${fmtId}__${frmId}`;
  const existing = items.find((i) => i.key === key);
  if (existing) {
    existing.qty += 1;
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
  const usedByOthers = art ? variantUsedQty(items, art.id, entry.format, key) : 0;
  const maxForRow = Math.max(0, cap - usedByOthers);
  const desired = entry.qty + delta;
  if (delta > 0 && desired > maxForRow) {
    showToast(`Stock maximum atteint pour ce format (${cap} disponible${cap > 1 ? 's' : ''}).`);
  }
  entry.qty = Math.min(maxForRow, desired);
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

  const ship = computeShipping(cat, subtotal);
  const body = [
    'Bonjour Ophé.B,',
    '',
    allPriced
      ? 'Je souhaite commander les tirages suivants :'
      : 'Je suis intéressé·e par les tirages suivants :',
    ...lines,
    ''
  ];

  if (allPriced && ship.configured) {
    body.push(
      `Sous-total : ${eur(subtotal)}`,
      `Livraison : ${ship.shipping === 0 ? 'Offerte' : eur(ship.shipping)}`,
      `Total estimé : ${eur(subtotal + ship.shipping)}`
    );
  } else if (allPriced) {
    body.push(`Sous-total : ${eur(subtotal)}`, 'Frais de livraison à confirmer ensemble.');
  } else {
    body.push('Tarif et frais de livraison à confirmer ensemble.');
  }
  body.push('', 'Merci !');

  return body.join('\n');
}
