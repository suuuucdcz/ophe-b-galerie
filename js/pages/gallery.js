/* ==========================================================================
   Page Galerie : menu déroulant accessible par style & filtrage grille
   ========================================================================== */

import { $, $$ } from '../core/dom.js';

export function initGalleryPage() {
  const grid = $('#galleryGrid');
  const dropdown = $('#styleDropdown');
  if (!grid || !dropdown) return;

  const trigger = $('#styleDropdownBtn');
  const valueEl = $('#styleDropdownValue');
  const items = $$('[data-filter]', dropdown);
  const countEl = $('#galleryCount');
  const allowedFilters = new Set(items.map((b) => b.dataset.filter));

  const setOpen = (open) => {
    dropdown.classList.toggle('is-open', open);
    if (trigger) trigger.setAttribute('aria-expanded', String(open));
  };

  const applyFilter = (filterId) => {
    const safeId = allowedFilters.has(filterId) ? filterId : 'all';
    const tiles = $$('.art-tile', grid);
    let visible = 0;

    tiles.forEach((tile) => {
      const match = safeId === 'all' || tile.dataset.cat === safeId;
      tile.classList.toggle('is-hidden', !match);
      if (match) visible += 1;
    });

    items.forEach((btn) => {
      const active = btn.dataset.filter === safeId;
      btn.classList.toggle('is-active', active);
      const li = btn.closest('li');
      if (li) li.setAttribute('aria-selected', String(active));
      if (active && valueEl) valueEl.textContent = btn.dataset.label || btn.textContent.trim();
    });

    if (countEl) {
      countEl.textContent = `${visible} ${visible > 1 ? 'œuvres' : 'œuvre'}`;
    }
  };

  if (trigger) {
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(!dropdown.classList.contains('is-open'));
    });
  }

  items.forEach((btn) => {
    btn.addEventListener('click', () => {
      applyFilter(btn.dataset.filter);
      setOpen(false);
      if (trigger) trigger.focus();
    });
  });

  document.addEventListener('click', (e) => {
    if (!dropdown.contains(e.target)) setOpen(false);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dropdown.classList.contains('is-open')) {
      setOpen(false);
      if (trigger) trigger.focus();
    }
  });

  const initialCat = new URLSearchParams(window.location.search).get('serie');
  applyFilter(initialCat && allowedFilters.has(initialCat) ? initialCat : 'all');
}
