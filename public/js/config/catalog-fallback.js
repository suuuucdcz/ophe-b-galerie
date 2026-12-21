/* ==========================================================================
   Données statiques de repli du catalogue Ophé.B (zéro requête bloquante)
   ========================================================================== */

export function deepFreeze(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  Object.getOwnPropertyNames(obj).forEach((key) => deepFreeze(obj[key]));
  return Object.freeze(obj);
}

export const STATIC_SLUGS = new Set([
  'summer-2026',
  'homard-toilettes',
  'coin-coin-queen',
  'halloween',
  'fete-la-musique',
  'fete-musique-vinyle',
  'boobs-gang',
  'coeur-artichaut',
  'leandre-naissance'
]);

const BASE_ARTWORKS = [
  ['summer-2026', '01', 'Summer 2026', '2026', 'pop', 'Pop & Humour',
    'Duo rose poudré & orange solaire, crabe symétrique et palmiers d’été.',
    'Papier coton mat 300 g · Tirage signé', false, true,
    'assets/artworks/summer-2026.jpg', 736, 1058, 'assets/hero-summer.jpg'],
  ['homard-toilettes', '02', 'Homard sur ses toilettes', '2026', 'pop', 'Pop & Humour',
    '« Juste un homard qui te souhaite une belle journée. »',
    'Papier coton mat 300 g · Tirage signé', false, true,
    'assets/artworks/homard-toilettes.jpg', 923, 1153, 'assets/hero-homard.jpg'],
  ['coin-coin-queen', '03', 'Coin Coin Queen', '2026', 'pop', 'Pop & Humour',
    'Couronne, lunettes cœur et rose signature Ophé.B.',
    'Papier coton mat 300 g · Tirage signé', false, true,
    'assets/artworks/coin-coin-queen.jpg', 923, 1154, 'assets/hero-queen.jpg'],
  ['halloween', '04', 'Halloween', '2025', 'pop', 'Pop & Humour',
    'Damier ondulé rose, bouquet curieux et fantômes espiègles.',
    'Papier coton mat 300 g · Tirage signé', false, false,
    'assets/artworks/halloween.jpg', 960, 1280, null],
  ['fete-la-musique', '05', 'Fête la Musique', '2025', 'musique-nature', 'Musique & Nature',
    '« Que la musique fasse vibrer vos cœurs ! »',
    'Papier coton mat 300 g · Tirage signé', false, false,
    'assets/artworks/fete-la-musique.jpg', 898, 1272, null],
  ['fete-musique-vinyle', '06', 'Fête de la Musique (Vinyle)', '2025', 'musique-nature', 'Musique & Nature',
    'Trait blanc organique et platine vinyle sur ambiance chaude.',
    'Papier coton mat 300 g · Tirage signé', false, false,
    'assets/artworks/fete-musique-vinyle.jpg', 1027, 1280, null],
  ['boobs-gang', '07', 'Boobs Gang (Octobre Rose)', '2025', 'pop', 'Pop & Humour',
    'Édition solidaire Octobre Rose, marguerites dessinées à la main.',
    'Papier coton mat 300 g · Tirage signé', false, false,
    'assets/artworks/boobs-gang.jpg', 960, 1280, null],
  ['coeur-artichaut', '08', 'Cœur d’Artichaut', '2025', 'musique-nature', 'Musique & Nature',
    '« Feuille après feuille, la nature révèle son plus beau secret. »',
    'Papier vergé naturel 290 g · Tirage signé', false, false,
    'assets/artworks/coeur-artichaut.jpg', 756, 1024, null],
  ['leandre-naissance', '09', 'Léandre (Naissance)', '2026', 'sur-mesure', 'Sur mesure',
    'Affiche de naissance imaginée sur mesure (prénom, date, animaux).',
    'Création originale unique · Papier coton mat 300 g', true, false,
    'assets/artworks/leandre-naissance.jpg', 656, 916, 'assets/commission-leandre.jpg']
];

export const FALLBACK_CATALOG = deepFreeze({
  brand: 'Ophé.B',
  instagram: 'https://www.instagram.com/ophe__b/',
  handle: '@ophe__b',
  email: 'bonjour@opheb-atelier.fr',
  location: 'Loire (42), France',
  priceLabel: 'Prix à définir',
  shortPriceLabel: 'À définir',
  freeShippingThreshold: null,
  shippingFee: null,
  shopOpen: true,
  vacationNotice: null,
  stripeEnabled: false,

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

  artworks: BASE_ARTWORKS.map(
    ([id, num, title, year, category, categoryLabel, note, paper, isCustom, isFeatured, image, w, h, roomImage]) => ({
      id,
      num,
      title,
      year,
      category,
      categoryLabel,
      note,
      paper,
      isCustom,
      isFeatured,
      image,
      w,
      h,
      roomImage,
      roomW: roomImage ? 1344 : null,
      roomH: roomImage ? 756 : null,
      stockMode: 'on_demand',
      outOfStockBehavior: 'show_sold_out',
      inStock: true,
      prices: null,
      stock: {}
    })
  )
});
