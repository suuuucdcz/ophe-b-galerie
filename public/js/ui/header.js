/* ==========================================================================
   Header sticky intelligent (auto-hide au scroll) & menu mobile accessible
   ========================================================================== */

import { $, $$ } from '../core/dom.js';

export function initHeader() {
  const header = $('#siteHeader');
  const burger = $('#burgerBtn');
  const mobileMenu = $('#mobileMenu');
  if (!header) return;

  let lastY = window.scrollY;
  window.addEventListener(
    'scroll',
    () => {
      const y = window.scrollY;
      const menuOpen = header.classList.contains('is-menu-open');
      if (!menuOpen && y > 130 && y > lastY + 6) {
        header.classList.add('is-hidden-nav');
      } else if (y < lastY - 4 || y <= 80) {
        header.classList.remove('is-hidden-nav');
      }
      lastY = y;
    },
    { passive: true }
  );

  if (!burger || !mobileMenu) return;

  const setOpen = (open) => {
    header.classList.toggle('is-menu-open', open);
    burger.setAttribute('aria-expanded', String(open));
    mobileMenu.setAttribute('aria-hidden', String(!open));
    if (open) header.classList.remove('is-hidden-nav');
  };

  burger.addEventListener('click', () => setOpen(!header.classList.contains('is-menu-open')));
  $$('a', mobileMenu).forEach((link) => link.addEventListener('click', () => setOpen(false)));

  window.addEventListener('resize', () => {
    if (window.innerWidth > 720) setOpen(false);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && header.classList.contains('is-menu-open')) {
      setOpen(false);
      burger.focus();
    }
  });
}
