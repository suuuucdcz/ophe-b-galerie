/* ==========================================================================
   Module /admin — Helpers purs pour liste et formulaire d'œuvre
   ========================================================================== */

import { $, assetUrl, el, eur } from '../core/dom.js';
import { centsToInput, slugify } from './api.js';

function summarizeArtwork(art) {
  const variants = Array.isArray(art.artwork_variants) ? art.artwork_variants : [];
  const prices = variants
    .filter((v) => v.is_active && typeof v.price_cents === 'number')
    .map((v) => v.price_cents / 100);
  const minPrice = prices.length ? Math.min(...prices) : null;

  let stockText = 'À la demande';
  let stockWarn = false;
  if (art.stock_mode === 'limited') {
    const totalStock = variants
      .filter((v) => v.is_active)
      .reduce((acc, v) => acc + (typeof v.stock_qty === 'number' ? v.stock_qty : 0), 0);
    stockText = totalStock > 0 ? `Stock : ${totalStock}` : 'Épuisé';
    stockWarn = totalStock === 0;
  }

  let priceText = 'Prix à définir';
  if (art.is_custom) priceText = minPrice === null ? 'Sur devis' : `Dès ${eur(minPrice)}`;
  else if (minPrice !== null) priceText = `Dès ${eur(minPrice)}`;

  return { priceText, stockText, stockWarn };
}

export function buildArtworkRow(art, onEdit) {
  const { priceText, stockText, stockWarn } = summarizeArtwork(art);
  const editBtn = el('button', { type: 'button', class: 'admin-btn-sm', text: 'Modifier' });
  editBtn.addEventListener('click', () => onEdit(art));

  const viewLink = el('a', {
    href: `/oeuvres/${art.slug}`,
    target: '_blank',
    rel: 'noopener noreferrer',
    class: 'admin-btn-sm',
    text: 'Voir ↗'
  });

  return el('article', { class: 'admin-row' }, [
    el('img', {
      class: 'admin-row__thumb',
      src: assetUrl(art.image_url),
      alt: art.title,
      width: 64,
      height: 80,
      loading: 'lazy'
    }),
    el('div', { class: 'admin-row__info' }, [
      el('h3', { class: 'admin-row__title', text: art.title }),
      el('div', { class: 'admin-row__badges' }, [
        el('span', {
          class: art.is_published ? 'admin-pill admin-pill--live' : 'admin-pill',
          text: art.is_published ? 'En ligne' : 'Brouillon'
        }),
        el('span', {
          class: stockWarn ? 'admin-pill admin-pill--warn' : 'admin-pill',
          text: stockText
        }),
        el('span', { class: 'admin-pill', text: priceText })
      ])
    ]),
    el('div', { class: 'admin-row__actions' }, [editBtn, viewLink])
  ]);
}

export function readNaturalSize(imgEl, onSize) {
  const capture = () => {
    if (imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
      onSize(imgEl.naturalWidth, imgEl.naturalHeight);
    }
  };
  if (imgEl.complete) capture();
  else imgEl.addEventListener('load', capture, { once: true });
}

export function fillArtworkFields(art, totalCount, variantRows) {
  const nextNum = String(totalCount + 1).padStart(2, '0');
  $('#artTitle').value = art ? art.title : '';
  $('#artSlug').value = art ? art.slug : '';
  $('#slugPreview').textContent = (art ? art.slug : '') || 'mon-oeuvre';
  $('#artCategory').value = art ? art.category : 'passe-partout';
  $('#artYear').value = art ? art.year : String(new Date().getFullYear());
  $('#artNum').value = art ? art.catalog_num : nextNum;
  $('#artOrder').value = String(art ? art.sort_order : totalCount + 1);
  $('#artNote').value = art ? art.note : '';
  $('#artPaper').value = art ? art.paper : 'Papier coton mat 300 g · Tirage signé';
  $('#artPublished').checked = art ? Boolean(art.is_published) : true;
  $('#artCustom').checked = art ? Boolean(art.is_custom) : false;
  $('#artFeatured').checked = art ? Boolean(art.is_featured) : false;
  $('#artStockMode').value = art ? art.stock_mode : 'on_demand';
  $('#artOutBehavior').value = art ? art.out_of_stock_behavior : 'show_sold_out';

  const byCode = new Map((art?.artwork_variants || []).map((v) => [v.format_code, v]));
  variantRows.forEach((row) => {
    const v = byCode.get(row.dataset.format);
    $('[data-v-active]', row).checked = v ? Boolean(v.is_active) : true;
    $('[data-v-price]', row).value = v ? centsToInput(v.price_cents) : '';
    $('[data-v-stock]', row).value = v && typeof v.stock_qty === 'number' ? String(v.stock_qty) : '';
  });
}

export function collectArtworkPayload(imageState, variantRows) {
  const titleVal = $('#artTitle').value;
  const slugVal = $('#artSlug').value;
  return {
    title: titleVal,
    slug: slugify(slugVal || titleVal),
    category: $('#artCategory').value,
    year: $('#artYear').value,
    catalog_num: $('#artNum').value,
    sort_order: Number($('#artOrder').value || 100),
    note: $('#artNote').value,
    paper: $('#artPaper').value,
    is_published: $('#artPublished').checked,
    is_custom: $('#artCustom').checked,
    is_featured: $('#artFeatured').checked,
    stock_mode: $('#artStockMode').value,
    out_of_stock_behavior: $('#artOutBehavior').value,
    image_url: imageState.mainUrl,
    image_width: imageState.mainW,
    image_height: imageState.mainH,
    room_image_url: imageState.roomUrl || null,
    room_image_width: imageState.roomUrl ? imageState.roomW : null,
    room_image_height: imageState.roomUrl ? imageState.roomH : null,
    variants: variantRows.map((row) => ({
      format_code: row.dataset.format,
      is_active: $('[data-v-active]', row).checked,
      price_eur: $('[data-v-price]', row).value,
      stock_qty: $('[data-v-stock]', row).value
    }))
  };
}
