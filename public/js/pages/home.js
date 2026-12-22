/* ==========================================================================
   Page Accueil : carrousel mural Hero, étagère & synchro tarifs live
   ========================================================================== */

import { getArt, isCatalogHydrated, subscribeCatalog } from '../config/catalog.js';
import { $, $$, prefersReducedMotion } from '../core/dom.js';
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

function syncHomeCatalog() {
  $$('.showcase-card, .shelf-item').forEach((card) => {
    const href = card.getAttribute('href') || '';
    const match = href.match(/oeuvres\/([a-z0-9-]+?)(?:\.html)?$/i);
    if (!match) return;
    const art = getArt(match[1]);
    if (!art) {
      card.classList.add('is-hidden');
      return;
    }
    card.classList.remove('is-hidden');
    const titleEl = $('.showcase-card__title, .shelf-item__title', card);
    if (titleEl) titleEl.textContent = art.title;
    const priceEl = $('.showcase-card__price, .shelf-item__price', card);
    if (priceEl) priceEl.textContent = formatTilePrice(art);
  });
}

export function initHomePage() {
  initExpoHero();
  initShelf();
  if (isCatalogHydrated()) syncHomeCatalog();
  subscribeCatalog(() => syncHomeCatalog());
}
