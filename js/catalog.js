(function () {
  'use strict';

  function deepFreeze(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    Object.getOwnPropertyNames(obj).forEach((key) => {
      deepFreeze(obj[key]);
    });
    return Object.freeze(obj);
  }

  const CATALOG = {
    brand: 'Ophé.B',
    instagram: 'https://www.instagram.com/ophe__b/',
    handle: '@ophe__b',
    email: 'bonjour@opheb-atelier.fr',
    location: 'Loire (42), France',
    freeShippingThreshold: 65,
    shippingFee: 6,

    formats: [
      { id: 'a4', label: 'A4', dims: '21 × 29,7 cm', price: 28, frameAdd: 22 },
      { id: 'a3', label: 'A3', dims: '29,7 × 42 cm', price: 42, frameAdd: 32 },
      { id: '50x70', label: '50 × 70', dims: '50 × 70 cm', price: 68, frameAdd: 48 }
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
        prices: { a4: 28, a3: 42, '50x70': 68 }
      },
      {
        id: 'homard-toilettes',
        num: '02',
        title: 'Homard sur ses toilettes',
        category: 'pop',
        image: 'assets/artworks/homard-toilettes.jpg',
        w: 923,
        h: 1153,
        prices: { a4: 28, a3: 42, '50x70': 68 }
      },
      {
        id: 'coin-coin-queen',
        num: '03',
        title: 'Coin Coin Queen',
        category: 'pop',
        image: 'assets/artworks/coin-coin-queen.jpg',
        w: 923,
        h: 1154,
        prices: { a4: 28, a3: 42, '50x70': 68 }
      },
      {
        id: 'halloween',
        num: '04',
        title: 'Halloween',
        category: 'pop',
        image: 'assets/artworks/halloween.jpg',
        w: 960,
        h: 1280,
        prices: { a4: 28, a3: 42, '50x70': 68 }
      },
      {
        id: 'fete-la-musique',
        num: '05',
        title: 'Fête la Musique',
        category: 'musique-nature',
        image: 'assets/artworks/fete-la-musique.jpg',
        w: 898,
        h: 1272,
        prices: { a4: 28, a3: 42, '50x70': 68 }
      },
      {
        id: 'fete-musique-vinyle',
        num: '06',
        title: 'Fête de la Musique (Vinyle)',
        category: 'musique-nature',
        image: 'assets/artworks/fete-musique-vinyle.jpg',
        w: 1027,
        h: 1280,
        prices: { a4: 28, a3: 42, '50x70': 68 }
      },
      {
        id: 'boobs-gang',
        num: '07',
        title: 'Boobs Gang (Octobre Rose)',
        category: 'pop',
        image: 'assets/artworks/boobs-gang.jpg',
        w: 960,
        h: 1280,
        prices: { a4: 28, a3: 42, '50x70': 68 }
      },
      {
        id: 'coeur-artichaut',
        num: '08',
        title: 'Cœur d’Artichaut',
        category: 'musique-nature',
        image: 'assets/artworks/coeur-artichaut.jpg',
        w: 756,
        h: 1024,
        prices: { a4: 30, a3: 45, '50x70': 72 }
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
        prices: { a4: 65, a3: 85, '50x70': 115 }
      }
    ]
  };

  Object.defineProperty(window, 'OPHE_CATALOG', {
    value: deepFreeze(CATALOG),
    writable: false,
    configurable: false
  });
})();
