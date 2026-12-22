/* ==========================================================================
   Page Fiche Œuvre : formats, simulateur de cadres, stock, zoom & panier
   ========================================================================== */

import {
  getArt,
  getCatalog,
  getFmt,
  getFrm,
  hasFmt,
  hasFrm,
  hydrateCatalog,
  isFormatActive,
  isVariantSoldOut,
  priceOf,
  subscribeCatalog,
  variantStockOf
} from '../config/catalog.js';
import { $, $$, assetUrl, eur, pageUrl } from '../core/dom.js';
import { addCartItem } from '../core/cart-store.js';
import { bumpCartBadge } from '../ui/cart-drawer.js';
import { openLayer } from '../ui/layers.js';
import { populateDynamicShell, renderNotFound, resolveArtworkSlug } from './artwork-dynamic.js';

function formatPriceText(art, total) {
  const cat = getCatalog();
  if (total === null) return art.isCustom ? 'Sur devis' : cat.priceLabel;
  return art.isCustom ? `Dès ${eur(total)}` : eur(total);
}

function formatCtaText(art, total, soldOut) {
  if (soldOut) return 'Épuisé';
  if (art.isCustom) {
    return total === null ? 'Demander ce sur-mesure' : `Demander ce sur-mesure · Dès ${eur(total)}`;
  }
  return total === null ? 'Ajouter au panier' : `Ajouter au panier · ${eur(total)}`;
}

function formatReassuranceText(art, selectedFmt, soldOut) {
  if (soldOut) return `${art.paper} · Tirage épuisé dans ce format.`;
  const qty = variantStockOf(art, selectedFmt);
  if (typeof qty === 'number' && qty > 0 && qty <= 5) {
    const unit = qty > 1 ? 'exemplaires disponibles' : 'exemplaire disponible';
    return `${art.paper} · Plus que ${qty} ${unit}.`;
  }
  const hasPrice = priceOf(art, selectedFmt, 'none') !== null;
  return hasPrice ? `${art.paper} · Tirage contrôlé à l’atelier.` : `${art.paper} · Prix à définir avec l’artiste.`;
}

function pickDefaultFormat(art, currentFmt) {
  if (isFormatActive(art, currentFmt)) return currentFmt;
  const active = getCatalog().formats.find((f) => isFormatActive(art, f.id));
  return active ? active.id : currentFmt;
}

function syncStaticShellMetadata(root, art) {
  const titleEl = $('.artwork-buy__title', root);
  if (titleEl) titleEl.textContent = art.title;
  const codeEl = $('.artwork-buy__head .catalog-code', root);
  if (codeEl) codeEl.textContent = `N° ${art.num} · ${art.categoryLabel} · ${art.year}`;
  const noteEl = $('.artwork-buy__note', root);
  if (noteEl) noteEl.textContent = art.note;
  const crumb = $('.breadcrumb > span:last-child');
  if (crumb) crumb.textContent = `N° ${art.num} · ${art.title}`;

  const printImg = $('#artworkFrameWrap img', root);
  if (printImg) {
    printImg.src = assetUrl(art.image);
    printImg.alt = `Illustration ${art.title} signée Ophé.B`;
  }
  const roomImg = $('.artwork-room-img', root);
  const roomTab = $('[data-stage-mode="room"]', root);
  const hasRoom = Boolean(art.roomImage && roomImg);
  if (hasRoom) {
    roomImg.src = assetUrl(art.roomImage);
    roomImg.alt = `${art.title} encadrée en situation`;
  }
  if (roomImg) roomImg.classList.toggle('is-hidden', !hasRoom);
  if (roomTab) roomTab.classList.toggle('is-hidden', !hasRoom);
}

function syncProductSchema(art) {
  const existing = $('#liveProductSchema');
  const pricedValues =
    !art.isCustom && art.prices
      ? Object.values(art.prices).filter((v) => typeof v === 'number' && v >= 1)
      : [];

  if (!pricedValues.length) {
    if (existing) existing.remove();
    return;
  }

  const origin = window.location.origin;
  const relPath = art.image.startsWith('/') ? art.image.slice(1) : art.image;
  const imgUrl = art.image.startsWith('https://') ? art.image : `${origin}/${relPath}`;
  const inStock = art.stockMode === 'on_demand' || Boolean(art.inStock);
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: `${art.title} · Tirage d’art signé`,
    description: art.note ? `${art.note} ${art.paper}.` : `${art.title} · ${art.paper}.`,
    image: [imgUrl],
    brand: { '@type': 'Brand', name: 'Ophé.B' },
    offers: {
      '@type': 'AggregateOffer',
      url: window.location.href.split('#')[0],
      priceCurrency: 'EUR',
      lowPrice: Math.min(...pricedValues).toFixed(2),
      highPrice: Math.max(...pricedValues).toFixed(2),
      offerCount: pricedValues.length,
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'
    }
  };

  let node = existing;
  if (!node) {
    node = document.createElement('script');
    node.id = 'liveProductSchema';
    node.type = 'application/ld+json';
    document.head.appendChild(node);
  }
  node.textContent = JSON.stringify(schema);
}

function syncFormatChips(sizeBtns, art, selectedFmt) {
  const shortLabel = getCatalog().shortPriceLabel || 'À définir';
  sizeBtns.forEach((btn) => {
    const id = btn.dataset.selectFormat;
    const isEnabled = Boolean(id && isFormatActive(art, id));
    btn.classList.toggle('is-hidden', !isEnabled);
    if (!isEnabled) return;
    const active = id === selectedFmt;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
    const priceEl = $('.size-chip__price', btn);
    if (!priceEl) return;
    const base = priceOf(art, id, 'none');
    if (isVariantSoldOut(art, id)) priceEl.textContent = 'Épuisé';
    else priceEl.textContent = base === null ? shortLabel : eur(base);
  });
}

function syncFrameSwatches(frameBtns, fmt, selectedFrm) {
  frameBtns.forEach((btn) => {
    const id = btn.dataset.selectFrame;
    const active = id === selectedFrm;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
    const addEl = $('.frame-swatch__add', btn);
    if (!addEl) return;
    if (id === 'none') addEl.textContent = 'Inclus';
    else addEl.textContent = typeof fmt.frameAdd === 'number' ? `+${eur(fmt.frameAdd)}` : 'Option';
  });
}

export async function initArtworkPage() {
  const root = $('#artworkPage');
  if (!root) return;

  const isDynamic = root.dataset.dynamicArtwork === 'true';
  const slug = resolveArtworkSlug(root);
  if (!slug) {
    if (isDynamic) renderNotFound(root);
    return;
  }

  let art = getArt(slug);
  if (!art) {
    await hydrateCatalog();
    art = getArt(slug);
  }
  if (!art) {
    if (isDynamic) renderNotFound(root);
    return;
  }

  let selectedFmt = 'a4';
  let selectedFrm = 'none';

  const frameWrap = $('#artworkFrameWrap');
  const canvas = $('#artworkCanvas');
  const livePrice = $('#livePrice');
  const dimsHint = $('#dimsHint');
  const frameHint = $('#frameHint');
  const buyBtn = $('#buyArtworkBtn');
  const reassurance = $('.buy-reassurance', root);
  const sizeBtns = $$('[data-select-format]', root);
  const frameBtns = $$('[data-select-frame]', root);
  const modeBtns = $$('[data-stage-mode]', root);
  const zoomBtn = $('#zoomArtworkBtn');

  const showStudioMode = () => {
    if (canvas) canvas.classList.remove('is-room-mode');
    modeBtns.forEach((m) => {
      const isStudio = m.dataset.stageMode === 'studio';
      m.classList.toggle('is-active', isStudio);
      m.setAttribute('aria-pressed', String(isStudio));
    });
  };

  const syncUI = () => {
    selectedFmt = pickDefaultFormat(art, selectedFmt);
    const fmt = getFmt(selectedFmt);
    const frm = getFrm(selectedFrm);
    const total = priceOf(art, selectedFmt, selectedFrm);
    const soldOut = isVariantSoldOut(art, selectedFmt);

    if (isDynamic) populateDynamicShell(art);
    else syncStaticShellMetadata(root, art);
    syncProductSchema(art);
    if (livePrice) livePrice.textContent = soldOut ? 'Épuisé' : formatPriceText(art, total);
    if (dimsHint) dimsHint.textContent = fmt.dims;
    if (frameHint) frameHint.textContent = frm.full;

    if (frameWrap) {
      frameWrap.className = `artwork-frame-wrap frame-${selectedFrm}`;
      frameWrap.dataset.scale = selectedFmt;
    }

    syncFormatChips(sizeBtns, art, selectedFmt);
    syncFrameSwatches(frameBtns, fmt, selectedFrm);

    if (buyBtn) {
      buyBtn.disabled = soldOut;
      buyBtn.textContent = formatCtaText(art, total, soldOut);
    }
    if (reassurance) {
      reassurance.textContent = formatReassuranceText(art, selectedFmt, soldOut);
    }
  };

  sizeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.selectFormat;
      if (!hasFmt(id)) return;
      selectedFmt = id;
      showStudioMode();
      syncUI();
    });
  });

  frameBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.selectFrame;
      if (!hasFrm(id)) return;
      selectedFrm = id;
      showStudioMode();
      syncUI();
    });
  });

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const isRoom = btn.dataset.stageMode === 'room';
      if (canvas) canvas.classList.toggle('is-room-mode', isRoom);
      modeBtns.forEach((m) => {
        const active = m === btn;
        m.classList.toggle('is-active', active);
        m.setAttribute('aria-pressed', String(active));
      });
    });
  });

  if (buyBtn) {
    buyBtn.addEventListener('click', () => {
      if (isVariantSoldOut(art, selectedFmt)) return;
      if (art.isCustom) {
        const q = new URLSearchParams({ oeuvre: art.id, format: selectedFmt, cadre: selectedFrm });
        window.location.href = `${pageUrl('sur-mesure.html')}?${q.toString()}`;
        return;
      }
      if (addCartItem(art.id, selectedFmt, selectedFrm)) {
        bumpCartBadge();
        openLayer('cartLayer', $('#cartTrigger'));
      }
    });
  }

  if (zoomBtn) {
    zoomBtn.addEventListener('click', () => {
      const lbImg = $('#lightboxImg');
      if (lbImg) {
        lbImg.src = assetUrl(art.image);
        lbImg.alt = art.title;
      }
      openLayer('lightboxLayer', zoomBtn);
    });
  }

  subscribeCatalog(() => {
    const fresh = getArt(slug);
    if (fresh) {
      art = fresh;
      syncUI();
    } else {
      renderNotFound(root);
    }
  });

  syncUI();
}
