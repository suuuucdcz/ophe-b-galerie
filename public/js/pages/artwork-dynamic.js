/* ==========================================================================
   Hydratation dynamique de la fiche œuvre (/oeuvres/:slug via oeuvre.html)
   ========================================================================== */

import { artworkHref, getCatalog } from '../config/catalog.js';
import { $, assetUrl, el, pageUrl } from '../core/dom.js';
import { buildArtTile } from '../ui/art-tile.js';

export function resolveArtworkSlug(root) {
  if (root.dataset.artworkId) return root.dataset.artworkId;
  const querySlug = new URLSearchParams(window.location.search).get('slug');
  if (querySlug) return querySlug.trim().toLowerCase();
  const match = window.location.pathname.match(/\/oeuvres\/([a-z0-9-]+?)(?:\.html)?\/?$/i);
  return match ? match[1].toLowerCase() : '';
}

function syncPagerLink(link, target, direction) {
  if (!link || !target) return;
  link.setAttribute('href', artworkHref(target));
  link.setAttribute('aria-label', `Œuvre ${direction} : ${target.title}`);
  const full = $('.pager-label-full', link);
  if (full) full.textContent = target.title;
}

function syncDynamicImages(art) {
  const printImg = $('#dynPrintImg');
  if (printImg) {
    printImg.src = assetUrl(art.image);
    printImg.alt = `Illustration ${art.title} signée Ophé.B`;
    printImg.width = art.w;
    printImg.height = art.h;
  }

  const roomImg = $('#dynRoomImg');
  const roomTab = $('[data-stage-mode="room"]');
  const hasRoom = Boolean(art.roomImage && roomImg);
  if (hasRoom) {
    const rw = art.roomW || 1344;
    const rh = art.roomH || 756;
    roomImg.src = assetUrl(art.roomImage);
    roomImg.alt = `${art.title} encadrée en situation`;
    roomImg.width = rw;
    roomImg.height = rh;
    roomImg.classList.toggle('is-room-centered', rw <= rh);
  }
  if (roomImg) roomImg.classList.toggle('is-hidden', !hasRoom);
  if (roomTab) roomTab.classList.toggle('is-hidden', !hasRoom);
}

export function populateDynamicShell(art) {
  const cat = getCatalog();
  const idx = cat.artworks.findIndex((a) => a.id === art.id);
  const total = cat.artworks.length;

  document.title = `${art.title} · Ophé.B · Galerie d’affiches`;
  const canonical = $('link[rel="canonical"]');
  if (canonical) {
    canonical.setAttribute('href', `https://ophe-b-galerie.netlify.app/oeuvres/${art.id}`);
  }

  const crumbCurrent = $('#dynBreadcrumbCurrent');
  if (crumbCurrent) crumbCurrent.textContent = `N° ${art.num} · ${art.title}`;

  if (idx >= 0 && total > 0) {
    syncPagerLink($('#dynPagerPrev'), cat.artworks[(idx - 1 + total) % total], 'précédente');
    syncPagerLink($('#dynPagerNext'), cat.artworks[(idx + 1) % total], 'suivante');
  }

  syncDynamicImages(art);

  const codeEl = $('#dynCatalogCode');
  const titleEl = $('#dynArtworkTitle');
  const noteEl = $('#dynArtworkNote');
  const paperBody = $('#dynPaperBody');
  if (codeEl) codeEl.textContent = `N° ${art.num} · ${art.categoryLabel} · ${art.year}`;
  if (titleEl) titleEl.textContent = art.title;
  if (noteEl) noteEl.textContent = art.note;
  if (paperBody) {
    paperBody.textContent =
      `${art.paper}. Couleurs mates profondes fidèles au dessin d’origine, tirage contrôlé et signé à l’atelier dans la Loire (42).`;
  }

  const relatedLink = $('#dynRelatedAll');
  if (relatedLink) relatedLink.textContent = `Voir tout (${String(total).padStart(2, '0')}) ↗`;

  const relatedGrid = $('#dynRelatedGrid');
  if (relatedGrid && idx >= 0 && total > 1) {
    const frag = document.createDocumentFragment();
    const limit = Math.min(3, total - 1);
    for (let k = 1; k <= limit; k += 1) {
      frag.appendChild(buildArtTile(cat.artworks[(idx + k) % total], k));
    }
    relatedGrid.replaceChildren(frag);
  }
}

export function renderNotFound(root) {
  document.title = 'Œuvre introuvable · Ophé.B';
  root.replaceChildren(
    el('div', { class: 'container artwork-not-found' }, [
      el('h1', { class: 'display-title', text: 'Œuvre introuvable' }),
      el('p', { text: 'Cette création n’est plus exposée en galerie ou son lien a changé.' }),
      el('a', { href: pageUrl('galerie.html'), class: 'btn-gallery', text: 'Retour à la galerie' })
    ])
  );
  const topbar = $('.artwork-topbar');
  const related = $('.related-section');
  if (topbar) topbar.classList.add('is-hidden');
  if (related) related.classList.add('is-hidden');
}
