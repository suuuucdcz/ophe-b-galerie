/* ==========================================================================
   Catalogue Ophé.B : synchronisation live /api/catalog, validation & stocks
   ========================================================================== */

import { cleanText, isSafeImageUrl, pageUrl } from '../core/dom.js';
import { deepFreeze, FALLBACK_CATALOG } from './catalog-fallback.js';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CODE_RE = /^[a-z0-9-]+$/;
const ALLOWED_CATS = new Set(['villages', 'passe-partout', 'enfants', 'fetes', 'musique', 'solidaires']);

let activeCatalog = FALLBACK_CATALOG;
let hydrated = false;
let hydratePromise = null;
const catalogListeners = new Set();

function safeNum(val) {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : null;
}

function sanitizePrices(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  let found = false;
  for (const [k, v] of Object.entries(raw)) {
    const n = safeNum(v);
    if (n !== null && CODE_RE.test(k)) {
      out[k] = n;
      found = true;
    }
  }
  return found ? out : null;
}

function sanitizeStock(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw)) {
    if (CODE_RE.test(k)) {
      out[k] = typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null;
    }
  }
  return out;
}

function sanitizeArtwork(raw, idx) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const image = String(raw.image || '').trim();
  if (!SLUG_RE.test(id) || !isSafeImageUrl(image)) return null;

  const roomImg = raw.roomImage && isSafeImageUrl(raw.roomImage) ? String(raw.roomImage).trim() : null;
  const stockMode = raw.stockMode === 'limited' ? 'limited' : 'on_demand';

  const activeFormats = Array.isArray(raw.variants)
    ? raw.variants.map((v) => String(v?.id || '')).filter((code) => CODE_RE.test(code))
    : null;

  return {
    id,
    num: cleanText(raw.num || String(idx + 1).padStart(2, '0'), 6, true),
    title: cleanText(raw.title || id, 120, true),
    year: cleanText(raw.year || '2026', 8, true),
    category: ALLOWED_CATS.has(raw.category) ? raw.category : 'passe-partout',
    categoryLabel: cleanText(raw.categoryLabel || 'Galerie', 40, true),
    note: cleanText(raw.note || '', 300, false),
    paper: cleanText(raw.paper || 'Papier coton mat 300 g · Tirage signé', 140, true),
    isCustom: Boolean(raw.isCustom),
    isFeatured: Boolean(raw.isFeatured),
    image,
    w: safeNum(raw.w) || 900,
    h: safeNum(raw.h) || 1200,
    roomImage: roomImg,
    roomW: safeNum(raw.roomW) || 1344,
    roomH: safeNum(raw.roomH) || 756,
    stockMode,
    outOfStockBehavior: raw.outOfStockBehavior === 'hide' ? 'hide' : 'show_sold_out',
    inStock: stockMode === 'limited' ? Boolean(raw.inStock) : true,
    activeFormats,
    prices: sanitizePrices(raw.prices),
    stock: sanitizeStock(raw.stock)
  };
}

function sanitizeFormats(rawFormats) {
  if (!Array.isArray(rawFormats) || !rawFormats.length) return FALLBACK_CATALOG.formats;
  return rawFormats.map((f, i) => {
    const fb = FALLBACK_CATALOG.formats[i] || FALLBACK_CATALOG.formats[0];
    const id = String(f?.id || '');
    return {
      id: CODE_RE.test(id) ? id : fb.id,
      label: cleanText(f?.label || fb.label, 24, true),
      dims: cleanText(f?.dims || fb.dims, 36, true),
      price: safeNum(f?.price),
      frameAdd: safeNum(f?.frameAdd)
    };
  });
}

function sanitizePayload(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.artworks)) return null;
  const artworks = data.artworks.map(sanitizeArtwork).filter(Boolean);
  if (!artworks.length) return null;

  return deepFreeze({
    brand: cleanText(data.brand || FALLBACK_CATALOG.brand, 60, true),
    instagram: FALLBACK_CATALOG.instagram,
    handle: cleanText(data.handle || FALLBACK_CATALOG.handle, 40, true),
    email: cleanText(data.email || FALLBACK_CATALOG.email, 120, true),
    location: cleanText(data.location || FALLBACK_CATALOG.location, 80, true),
    priceLabel: cleanText(data.priceLabel || FALLBACK_CATALOG.priceLabel, 40, true),
    shortPriceLabel: cleanText(data.shortPriceLabel || FALLBACK_CATALOG.shortPriceLabel, 24, true),
    freeShippingThreshold: safeNum(data.freeShippingThreshold),
    shippingFee: safeNum(data.shippingFee),
    shopOpen: data.shopOpen !== false,
    vacationNotice: data.vacationNotice ? cleanText(data.vacationNotice, 240, true) : null,
    stripeEnabled: Boolean(data.stripeEnabled),
    formats: sanitizeFormats(data.formats),
    frames: FALLBACK_CATALOG.frames,
    artworks
  });
}

export const getCatalog = () => activeCatalog;
export const isCatalogHydrated = () => hydrated;
export const getArt = (id) => activeCatalog.artworks.find((a) => a.id === id) || null;
export const getFmt = (id) => activeCatalog.formats.find((f) => f.id === id) || activeCatalog.formats[0];
export const getFrm = (id) => activeCatalog.frames.find((f) => f.id === id) || activeCatalog.frames[0];
export const hasFmt = (id) => activeCatalog.formats.some((f) => f.id === id);
export const hasFrm = (id) => activeCatalog.frames.some((f) => f.id === id);

export function artworkHref(art) {
  return pageUrl(`oeuvres/${art.id}`);
}

export function priceOf(art, fmtId, frmId) {
  const fmt = getFmt(fmtId);
  const base = art.prices && typeof art.prices[fmtId] === 'number' ? art.prices[fmtId] : fmt.price;
  if (typeof base !== 'number') return null;
  if (!getFrm(frmId).add) return base;
  return typeof fmt.frameAdd === 'number' ? base + fmt.frameAdd : null;
}

export function lowestPriceOf(art) {
  if (!art.prices) return null;
  const vals = Object.values(art.prices).filter((v) => typeof v === 'number' && Number.isFinite(v));
  return vals.length ? Math.min(...vals) : null;
}

export function variantStockOf(art, fmtId) {
  if (!art || art.stockMode !== 'limited') return null;
  if (art.stock && typeof art.stock[fmtId] === 'number') return art.stock[fmtId];
  return art.inStock ? null : 0;
}

export function isFormatActive(art, fmtId) {
  if (!art) return false;
  if (!Array.isArray(art.activeFormats)) return true;
  return art.activeFormats.includes(fmtId);
}

export function isVariantSoldOut(art, fmtId) {
  if (!art || art.isCustom) return false;
  if (!isFormatActive(art, fmtId)) return true;
  if (art.stockMode !== 'limited') return false;
  const qty = variantStockOf(art, fmtId);
  if (typeof qty === 'number') return qty <= 0;
  return !art.inStock;
}

export function computeShipping(cat, subtotal) {
  const configured = typeof cat.shippingFee === 'number' && Number.isFinite(cat.shippingFee) && cat.shippingFee >= 0;
  if (!configured) {
    return { configured: false, fee: null, threshold: null, shipping: null };
  }
  const fee = cat.shippingFee;
  const threshold =
    typeof cat.freeShippingThreshold === 'number' && cat.freeShippingThreshold > 0
      ? cat.freeShippingThreshold
      : null;
  const shipping = threshold !== null && subtotal >= threshold ? 0 : fee;
  return { configured: true, fee, threshold, shipping };
}

export function subscribeCatalog(fn) {
  catalogListeners.add(fn);
  return () => catalogListeners.delete(fn);
}

export function hydrateCatalog() {
  if (hydratePromise) return hydratePromise;
  hydratePromise = fetch('/api/catalog', { headers: { Accept: 'application/json' } })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const next = sanitizePayload(data);
      if (next) {
        activeCatalog = next;
        hydrated = true;
        catalogListeners.forEach((fn) => fn(activeCatalog));
      }
      return activeCatalog;
    })
    .catch(() => activeCatalog);
  return hydratePromise;
}
