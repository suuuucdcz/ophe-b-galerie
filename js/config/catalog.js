/* ==========================================================================
   Catalogue Ophé.B (source centrale figée, prête pour future API Netlify/DB)
   Tarifs laissés à null tant que la grille définitive n'est pas validée.
   ========================================================================== */

function deepFreeze(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  Object.getOwnPropertyNames(obj).forEach((key) => deepFreeze(obj[key]));
  return Object.freeze(obj);
}

export const CATALOG = deepFreeze({
  brand: 'Ophé.B',
  instagram: 'https://www.instagram.com/ophe__b/',
  handle: '@ophe__b',
  email: 'bonjour@opheb-atelier.fr',
  location: 'Loire (42), France',
  priceLabel: 'Prix à définir',
  shortPriceLabel: 'À définir',
  freeShippingThreshold: null,
  shippingFee: null,

  formats: [
    { id: 'a4', label: 'A4', dims: '21 × 29,7 cm', price: null, frameAdd: null },
    { id: 'a3', label: 'A3', dims: '29,7 × 42 cm', price: null, frameAdd: null },
    { id: '50x70', label: '50 × 70', dims: '50 × 70 cm', price: null, frameAdd: null }
  ],

  frames: [
    { id: 'none', label: 'Nu', full: 'Sans cadre', add: false },
    { id: 'oak', label: 'Chêne', full: 'Cadre chêne naturel', add: true },
    { id: 'walnut', label: 'Noyer', full: 'Cadre noyer foncé', add: true },
    { id: 'black', label: 'Noir', full: 'Cadre noir mat', add: true }
  ],

  artworks: [
    {
      id: 'summer-2026',
      num: '01',
      title: 'Summer 2026',
      category: 'pop',
      image: 'assets/artworks/summer-2026.jpg',
      w: 736,
      h: 1058,
      prices: null
    },
    {
      id: 'homard-toilettes',
      num: '02',
      title: 'Homard sur ses toilettes',
      category: 'pop',
      image: 'assets/artworks/homard-toilettes.jpg',
      w: 923,
      h: 1153,
      prices: null
    },
    {
      id: 'coin-coin-queen',
      num: '03',
      title: 'Coin Coin Queen',
      category: 'pop',
      image: 'assets/artworks/coin-coin-queen.jpg',
      w: 923,
      h: 1154,
      prices: null
    },
    {
      id: 'halloween',
      num: '04',
      title: 'Halloween',
      category: 'pop',
      image: 'assets/artworks/halloween.jpg',
      w: 960,
      h: 1280,
      prices: null
    },
    {
      id: 'fete-la-musique',
      num: '05',
      title: 'Fête la Musique',
      category: 'musique-nature',
      image: 'assets/artworks/fete-la-musique.jpg',
      w: 898,
      h: 1272,
      prices: null
    },
    {
      id: 'fete-musique-vinyle',
      num: '06',
      title: 'Fête de la Musique (Vinyle)',
      category: 'musique-nature',
      image: 'assets/artworks/fete-musique-vinyle.jpg',
      w: 1027,
      h: 1280,
      prices: null
    },
    {
      id: 'boobs-gang',
      num: '07',
      title: 'Boobs Gang (Octobre Rose)',
      category: 'pop',
      image: 'assets/artworks/boobs-gang.jpg',
      w: 960,
      h: 1280,
      prices: null
    },
    {
      id: 'coeur-artichaut',
      num: '08',
      title: 'Cœur d’Artichaut',
      category: 'musique-nature',
      image: 'assets/artworks/coeur-artichaut.jpg',
      w: 756,
      h: 1024,
      prices: null
    },
    {
      id: 'leandre-naissance',
      num: '09',
      title: 'Léandre (Naissance)',
      category: 'sur-mesure',
      isCustom: true,
      image: 'assets/artworks/leandre-naissance.jpg',
      w: 656,
      h: 916,
      prices: null
    }
  ]
});

export const getArt = (id) => CATALOG.artworks.find((a) => a.id === id) || null;
export const getFmt = (id) => CATALOG.formats.find((f) => f.id === id) || CATALOG.formats[0];
export const getFrm = (id) => CATALOG.frames.find((f) => f.id === id) || CATALOG.frames[0];
export const hasFmt = (id) => CATALOG.formats.some((f) => f.id === id);
export const hasFrm = (id) => CATALOG.frames.some((f) => f.id === id);

export function priceOf(art, fmtId, frmId) {
  const fmt = getFmt(fmtId);
  const base = art.prices && typeof art.prices[fmtId] === 'number' ? art.prices[fmtId] : fmt.price;
  if (typeof base !== 'number') return null;
  if (!getFrm(frmId).add) return base;
  return typeof fmt.frameAdd === 'number' ? base + fmt.frameAdd : null;
}
