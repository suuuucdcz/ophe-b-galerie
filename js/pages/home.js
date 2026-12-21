/* ==========================================================================
   Page Accueil : carrousel mural Hero & étagère horizontale d'œuvres
   ========================================================================== */

import { $, $$, prefersReducedMotion } from '../core/dom.js';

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

export function initHomePage() {
  initExpoHero();
  initShelf();
}
