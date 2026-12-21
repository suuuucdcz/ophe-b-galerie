/* ==========================================================================
   Page Fiche Œuvre : formats, simulateur de cadres, vue salon, zoom, panier
   ========================================================================== */

import { CATALOG, getArt, getFmt, getFrm, hasFmt, hasFrm, priceOf } from '../config/catalog.js';
import { $, $$, assetUrl, eur, pageUrl } from '../core/dom.js';
import { addCartItem } from '../core/cart-store.js';
import { bumpCartBadge } from '../ui/cart-drawer.js';
import { openLayer } from '../ui/layers.js';

export function initArtworkPage() {
  const root = $('#artworkPage');
  if (!root) return;

  const art = getArt(root.dataset.artworkId);
  if (!art) return;

  let selectedFmt = 'a4';
  let selectedFrm = 'none';

  const frameWrap = $('#artworkFrameWrap');
  const canvas = $('#artworkCanvas');
  const livePrice = $('#livePrice');
  const dimsHint = $('#dimsHint');
  const frameHint = $('#frameHint');
  const buyBtn = $('#buyArtworkBtn');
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
    const fmt = getFmt(selectedFmt);
    const frm = getFrm(selectedFrm);
    const total = priceOf(art, selectedFmt, selectedFrm);

    if (livePrice) {
      if (total === null) {
        livePrice.textContent = art.isCustom ? 'Sur devis' : CATALOG.priceLabel;
      } else {
        livePrice.textContent = art.isCustom ? `Dès ${eur(total)}` : eur(total);
      }
    }
    if (dimsHint) dimsHint.textContent = fmt.dims;
    if (frameHint) frameHint.textContent = frm.full;

    if (frameWrap) {
      frameWrap.className = `artwork-frame-wrap frame-${selectedFrm}`;
      frameWrap.dataset.scale = selectedFmt;
    }

    sizeBtns.forEach((btn) => {
      const active = btn.dataset.selectFormat === selectedFmt;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    frameBtns.forEach((btn) => {
      const id = btn.dataset.selectFrame;
      const active = id === selectedFrm;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
      const addEl = $('.frame-swatch__add', btn);
      if (addEl) {
        if (id === 'none') addEl.textContent = 'Inclus';
        else addEl.textContent = typeof fmt.frameAdd === 'number' ? `+${eur(fmt.frameAdd)}` : 'Option';
      }
    });

    if (buyBtn) {
      if (art.isCustom) {
        buyBtn.textContent =
          total === null ? 'Demander ce sur-mesure' : `Demander ce sur-mesure · Dès ${eur(total)}`;
      } else {
        buyBtn.textContent = total === null ? 'Ajouter au panier' : `Ajouter au panier · ${eur(total)}`;
      }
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

  syncUI();
}
