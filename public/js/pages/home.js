/* ==========================================================================
   Page Accueil : carrousel mural Hero, étagère dynamique & mise en avant
   ========================================================================== */

import { artworkHref, getArt, getCatalog, isCatalogHydrated, subscribeCatalog } from '../config/catalog.js';
import { $, $$, assetUrl, el, prefersReducedMotion } from '../core/dom.js';
import { formatTilePrice } from '../ui/art-tile.js';

function initExpoHero() {
  const stage = $('#expoHeroStage');
  const walls = $$('[data-expo-wall]');
  const dashes = $$('[data-expo-dash]');
  if (!stage || walls.length < 2) return;

  let idx = 0;
  let timer = null;

  const go = (next) => {
    idx = (next + walls.length) % walls.length;
    walls.forEach((w, i) => w.classList.toggle('is-active', i === idx));
    dashes.forEach((d, i) => {
      d.classList.toggle('is-active', i === idx);
      d.setAttribute('aria-selected', String(i === idx));
    });
  };

  const startTimer = () => {
    if (prefersReducedMotion()) return;
    clearInterval(timer);
    timer = setInterval(() => go(idx + 1), 6500);
  };

  dashes.forEach((btn) => {
    btn.addEventListener('click', () => {
      go(Number(btn.dataset.expoDash));
      startTimer();
    });
  });

  stage.addEventListener('mouseenter', () => clearInterval(timer));
  stage.addEventListener('mouseleave', startTimer);
  startTimer();
}

function initShelf() {
  const track = $('#shelfTrack');
  const prev = $('#shelfPrev');
  const next = $('#shelfNext');
  const fill = $('#shelfProgressFill');
  if (!track) return;

  const updateProgress = () => {
    if (!fill) return;
    const maxScroll = track.scrollWidth - track.clientWidth;
    const ratio = maxScroll > 0 ? track.scrollLeft / maxScroll : 0;
    fill.style.transform = `translateX(${Math.round(ratio * 194)}%)`;
  };

  const step = () => Math.max(240, Math.round(track.clientWidth * 0.62));
  if (prev) prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: 'smooth' }));
  if (next) next.addEventListener('click', () => track.scrollBy({ left: step(), behavior: 'smooth' }));

  track.addEventListener('scroll', updateProgress, { passive: true });
  window.addEventListener('resize', updateProgress, { passive: true });
  updateProgress();
}

function buildShelfCard(art) {
  const sub = art.isCustom ? 'Création sur mesure · Sur devis' : 'Tirage signé · A4 à 50×70';
  return el('a', { href: artworkHref(art), class: 'shelf-card' }, [
    el('div', { class: 'shelf-card__frame' }, [
      el('img', {
        src: assetUrl(art.image),
        alt: `Affiche ${art.title} par Ophé.B`,
        width: art.w,
        height: art.h,
        loading: 'lazy'
      })
    ]),
    el('div', { class: 'shelf-card__caption' }, [
      el('span', { class: 'shelf-card__title', text: art.title }),
      el('span', { class: 'shelf-card__sub', text: sub }),
      el('span', { class: 'shelf-card__price', text: formatTilePrice(art) })
    ])
  ]);
}

function syncHeroWalls(artworks) {
  const walls = $$('[data-expo-wall]');
  if (!walls.length || !artworks.length) return;
  const featured = artworks.filter((a) => a.isFeatured);
  const pool = [...featured, ...artworks.filter((a) => !a.isFeatured)];

  const panes = $$('.expo-wall__pane');
  panes.forEach((pane, idx) => {
    const art = pool[idx % pool.length];
    if (!art) return;
    pane.setAttribute('href', artworkHref(art));
    pane.setAttribute('aria-label', `Voir ${art.title}`);
    const img = $('img', pane);
    if (img) {
      img.src = assetUrl(art.image);
      img.alt = `Illustration ${art.title} par Ophé.B`;
    }
  });
}

function syncHomeCatalog() {
  const cat = getCatalog();
  const track = $('#shelfTrack');
  if (track && cat.artworks.length) {
    const ordered = [
      ...cat.artworks.filter((a) => a.isFeatured),
      ...cat.artworks.filter((a) => !a.isFeatured)
    ];
    const frag = document.createDocumentFragment();
    ordered.forEach((art) => frag.appendChild(buildShelfCard(art)));
    track.replaceChildren(frag);
  }

  syncHeroWalls(cat.artworks);

  $$('.showcase-card').forEach((card) => {
    const href = card.getAttribute('href') || '';
    const match = href.match(/oeuvres\/([a-z0-9-]+?)(?:\.html)?$/i);
    if (!match) return;
    const art = getArt(match[1]);
    if (!art) {
      card.classList.add('is-hidden');
      return;
    }
    card.classList.remove('is-hidden');
    card.setAttribute('href', artworkHref(art));
    const imgEl = $('.showcase-card__media img', card);
    if (imgEl) {
      const targetSrc = card.classList.contains('showcase-card--wide') && art.roomImage ? art.roomImage : art.image;
      imgEl.src = assetUrl(targetSrc);
    }
    const titleEl = $('.showcase-card__title', card);
    if (titleEl) titleEl.textContent = art.title;
    const priceEl = $('.showcase-card__aside > span', card);
    if (priceEl) priceEl.textContent = formatTilePrice(art);
  });
}

export function initHomePage() {
  initExpoHero();
  initShelf();
  if (isCatalogHydrated()) syncHomeCatalog();
  subscribeCatalog(() => syncHomeCatalog());
}
