/* ==========================================================================
   Composant carte d'œuvre partagé (galerie & œuvres associées, zéro innerHTML)
   ========================================================================== */

import { artworkHref, getCatalog, lowestPriceOf } from '../config/catalog.js';
import { assetUrl, el, eur } from '../core/dom.js';

export function formatTilePrice(art) {
  const cat = getCatalog();
  if (art.stockMode === 'limited' && !art.inStock) return 'Épuisé';
  const minPrice = lowestPriceOf(art);
  if (art.isCustom) return minPrice === null ? 'Sur devis' : `Dès ${eur(minPrice)}`;
  return minPrice === null ? cat.priceLabel : `Dès ${eur(minPrice)}`;
}

export function buildArtTile(art, index = 0) {
  const stageChildren = [
    el('img', {
      src: assetUrl(art.image),
      alt: `Affiche ${art.title} par Ophé.B`,
      width: art.w,
      height: art.h,
      loading: index < 3 ? null : 'lazy',
      class: 'art-tile__print'
    })
  ];

  if (art.roomImage) {
    const rw = art.roomW || 1344;
    const rh = art.roomH || 756;
    const roomClass = rw <= rh ? 'art-tile__room is-room-centered' : 'art-tile__room';
    stageChildren.push(
      el('img', {
        src: assetUrl(art.roomImage),
        alt: '',
        width: rw,
        height: rh,
        loading: 'lazy',
        class: roomClass,
        'aria-hidden': 'true'
      })
    );
  }

  stageChildren.push(
    el('span', { class: 'art-tile__badge', 'aria-hidden': 'true', text: 'Voir l’œuvre ↗' })
  );

  return el('a', { href: artworkHref(art), class: 'art-tile', 'data-cat': art.category }, [
    el('div', { class: 'art-tile__top' }, [
      el('span', { class: 'catalog-code', text: `N° ${art.num}` }),
      el('span', { class: 'catalog-code', text: art.year })
    ]),
    el('div', { class: 'art-tile__stage' }, stageChildren),
    el('div', { class: 'art-tile__meta' }, [
      el('span', { class: 'art-tile__title', text: art.title }),
      el('span', { class: 'art-tile__price', text: formatTilePrice(art) })
    ])
  ]);
}
