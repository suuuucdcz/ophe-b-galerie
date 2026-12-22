/* ==========================================================================
   Utilitaires DOM sûrs (zéro innerHTML), chemins relatifs & nettoyage texte
   ========================================================================== */

const STORAGE_IMAGE_PREFIX =
  'https://zkqsokraeicxwomztrrv.supabase.co/storage/v1/object/public/artworks/';
const ASSET_VERSION = '20261222';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function eur(n) {
  const cents = Math.round(Number(n) * 100);
  if (!Number.isFinite(cents)) return '';
  const sign = cents < 0 ? '−' : '';
  const abs = Math.abs(cents);
  const whole = Math.trunc(abs / 100);
  const rem = abs % 100;
  if (rem === 0) return `${sign}${whole}\u00A0€`;
  return `${sign}${whole},${String(rem).padStart(2, '0')}\u00A0€`;
}

export const prefersReducedMotion = () =>
  Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

/* Préfixe strictement borné à '', '../' ou '/' */
export function getBase() {
  const base = document.documentElement.dataset.base;
  if (base === '../' || base === '/') return base;
  return '';
}

export function isSafeImageUrl(raw) {
  const value = String(raw || '').trim();
  if (!value || value.includes('..')) return false;
  if (value.startsWith(STORAGE_IMAGE_PREFIX)) {
    const rest = value.slice(STORAGE_IMAGE_PREFIX.length);
    return /^[a-zA-Z0-9_./-]+$/.test(rest);
  }
  if (/^(?:assets\/[a-zA-Z0-9_./-]+)$/.test(value)) return true;
  return false;
}

export function assetUrl(path) {
  const value = String(path || '').trim();
  if (value.startsWith(STORAGE_IMAGE_PREFIX)) return value;
  const sep = value.includes('?') ? '&' : '?';
  return `${getBase()}${value}${sep}v=${ASSET_VERSION}`;
}

export const pageUrl = (path) => `${getBase()}${path}`;

/* Validation stricte des URLs pour attributs href/src (bloque javascript:/data:) */
export function isSafeUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) return false;
  if (/^(?:https:\/\/|mailto:|\/|\.\.?\/|[a-zA-Z0-9_-])/.test(value)) {
    return !/^(?:javascript|data|vbscript):/i.test(value);
  }
  return false;
}

/* Suppression des caractères de contrôle et bornage strict de longueur */
export function cleanText(raw, maxLen, singleLine = false) {
  let str = String(raw || '')
    .replaceAll(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  if (singleLine) str = str.replaceAll(/[\r\n]+/g, ' ');
  return str.slice(0, maxLen);
}

/* Construction DOM déclarative durcie : bloque innerHTML, on* et URLs dangereuses */
export function el(tag, attrs, children) {
  const node = document.createElement(tag);
  if (attrs) {
    Object.entries(attrs).forEach(([key, val]) => {
      if (val === null || val === undefined || val === false) return;
      if (/^on/i.test(key)) return;
      if ((key === 'href' || key === 'src') && !isSafeUrl(val)) return;
      if (key === 'class') node.className = String(val);
      else if (key === 'text') node.textContent = String(val);
      else node.setAttribute(key, val === true ? '' : String(val));
    });
  }
  if (children) {
    (Array.isArray(children) ? children : [children]).forEach((child) => {
      if (child === null || child === undefined) return;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
  }
  return node;
}

let toastTimer = null;

export function showToast(message) {
  const bar = $('#toastBar');
  if (!bar) return;
  bar.textContent = String(message || '');
  bar.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => bar.classList.remove('is-visible'), 2600);
}
