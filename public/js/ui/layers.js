/* ==========================================================================
   Gestionnaire de calques (modales, tiroirs, lightbox) & focus trap clavier
   ========================================================================== */

import { getCatalog } from '../config/catalog.js';
import { $, $$, cleanText } from '../core/dom.js';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let activeLayerId = null;
let lastFocused = null;

export function openLayer(id, trigger) {
  const layer = document.getElementById(id);
  if (!layer) return;
  lastFocused = trigger || document.activeElement;
  activeLayerId = id;
  layer.classList.add('is-open');
  layer.setAttribute('aria-hidden', 'false');
  document.body.classList.add('is-scroll-locked');

  const closeBtn = $('button[data-close]', layer);
  if (closeBtn) closeBtn.focus();
}

export function closeLayer(id) {
  const layer = document.getElementById(id);
  if (!layer || !layer.classList.contains('is-open')) return;
  layer.classList.remove('is-open');
  layer.setAttribute('aria-hidden', 'true');

  const remaining = $$('.layer.is-open');
  if (!remaining.length) {
    document.body.classList.remove('is-scroll-locked');
    activeLayerId = null;
    if (lastFocused && typeof lastFocused.focus === 'function') {
      lastFocused.focus();
      lastFocused = null;
    }
  } else {
    activeLayerId = remaining[remaining.length - 1].id;
  }
}

export function openOrderRecap(text, subject) {
  const pre = $('#recapPre');
  const mailBtn = $('#recapMailBtn');
  const safeSubject = cleanText(subject || 'Demande · Ophé.B', 140, true);
  const safeBody = cleanText(text, 1800, false);

  if (pre) pre.textContent = safeBody;
  if (mailBtn) {
    const mailHref =
      `mailto:${getCatalog().email}` +
      `?subject=${encodeURIComponent(safeSubject)}` +
      `&body=${encodeURIComponent(safeBody)}`;
    mailBtn.setAttribute('href', mailHref);
  }
  openLayer('recapLayer');
}

function trapFocus(e) {
  if (e.key !== 'Tab' || !activeLayerId) return;
  const layer = document.getElementById(activeLayerId);
  if (!layer) return;

  const nodes = $$(FOCUSABLE, layer).filter((n) => n.offsetParent !== null);
  if (!nodes.length) return;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];

  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

export function initLayers() {
  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return;
    const closer = e.target.closest('[data-close]');
    if (closer) closeLayer(closer.dataset.close);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeLayerId) {
      closeLayer(activeLayerId);
    } else {
      trapFocus(e);
    }
  });
}
