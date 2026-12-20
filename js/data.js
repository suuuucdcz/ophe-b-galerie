window.OPHE_DATA = {
  instagram: 'https://www.instagram.com/ophe__b/',
  handle: '@ophe__b',
  email: 'bonjour@opheb-atelier.fr',
  freeShipping: 65,
  shipping: 6,

  heroSlides: [
    {
      id: 'summer-2026',
      image: 'assets/hero-summer.jpg',
      alt: 'Affiche Summer 2026 encadrée dans un salon lumineux',
      label: 'Summer 2026',
      caption: 'N° 01 — Summer 2026'
    },
    {
      id: 'homard-toilettes',
      image: 'assets/hero-homard.jpg',
      alt: 'Illustration Homard sur ses toilettes encadrée sur mur crème',
      label: 'Homard sur ses toilettes',
      caption: 'N° 02 — Homard sur ses toilettes'
    },
    {
      id: 'coin-coin-queen',
      image: 'assets/hero-queen.jpg',
      alt: 'Affiche Coin Coin Queen sur mur courbé ensoleillé',
      label: 'Coin Coin Queen',
      caption: 'N° 04 — Coin Coin Queen'
    }
  ],

  formats: [
    { id: 'a4', label: 'A4', dims: '21 × 29,7 cm', price: 28, frameAdd: 22 },
    { id: 'a3', label: 'A3', dims: '29,7 × 42 cm', price: 42, frameAdd: 32 },
    { id: '50x70', label: '50 × 70', dims: '50 × 70 cm', price: 68, frameAdd: 48 }
  ],

  frames: [
    { id: 'none', label: 'Nu', full: 'Sans cadre', add: false },
    { id: 'oak', label: 'Chêne', full: 'Cadre chêne', add: true },
    { id: 'walnut', label: 'Noyer', full: 'Cadre noyer', add: true },
    { id: 'black', label: 'Noir', full: 'Cadre noir', add: true }
  ],

  filters: [
    { id: 'all', label: 'Tout' },
    { id: 'pop', label: 'Pop' },
    { id: 'nature', label: 'Nature' },
    { id: 'custom', label: 'Sur mesure' }
  ],

  artworks: [
    {
      id: 'summer-2026',
      num: '01',
      title: 'Summer 2026',
      category: 'pop',
      categoryLabel: 'Pop solaire',
      image: 'assets/artworks/summer-2026.jpg',
      accent: '#F06438',
      aura: '#FDF3EE',
      quote: 'Duo rose poudré & orange solaire.',
      spec: 'Papier coton mat 300 g · Tirage signé',
      prices: { a4: 28, a3: 42, '50x70': 68 }
    },
    {
      id: 'homard-toilettes',
      num: '02',
      title: 'Homard sur ses toilettes',
      category: 'pop',
      categoryLabel: 'Illustration pop',
      image: 'assets/artworks/homard-toilettes.jpg',
      accent: '#E95B3D',
      aura: '#FCF1EC',
      quote: '« Juste un homard qui te souhaite une belle journée. »',
      spec: 'Papier coton mat 300 g · Tirage signé',
      prices: { a4: 28, a3: 42, '50x70': 68 }
    },
    {
      id: 'coeur-artichaut',
      num: '03',
      title: 'Cœur d’Artichaut',
      category: 'nature',
      categoryLabel: 'Botanique',
      image: 'assets/artworks/coeur-artichaut.jpg',
      accent: '#2E6D49',
      aura: '#F1F5EE',
      quote: '« Feuille après feuille, la nature révèle son plus beau secret. »',
      spec: 'Papier vergé naturel 290 g · Tirage signé',
      prices: { a4: 30, a3: 45, '50x70': 72 }
    },
    {
      id: 'coin-coin-queen',
      num: '04',
      title: 'Coin Coin Queen',
      category: 'pop',
      categoryLabel: 'Pop signature',
      image: 'assets/artworks/coin-coin-queen.jpg',
      accent: '#EB6FA3',
      aura: '#FDF0F6',
      quote: 'Couronne, lunettes cœur et rose signature.',
      spec: 'Papier coton mat 300 g · Tirage signé',
      prices: { a4: 28, a3: 42, '50x70': 68 }
    },
    {
      id: 'fete-la-musique',
      num: '05',
      title: 'Fête la Musique',
      category: 'pop',
      categoryLabel: 'Pop rétro',
      image: 'assets/artworks/fete-la-musique.jpg',
      accent: '#E3B92B',
      aura: '#FCF8E6',
      quote: '« Que la musique fasse vibrer vos cœurs ! »',
      spec: 'Papier coton mat 300 g · Tirage signé',
      prices: { a4: 28, a3: 42, '50x70': 68 }
    },
    {
      id: 'leandre-naissance',
      num: '06',
      title: 'Léandre',
      category: 'custom',
      categoryLabel: 'Sur mesure',
      isCustom: true,
      image: 'assets/artworks/leandre-naissance.jpg',
      accent: '#98A852',
      aura: '#F4F6EA',
      quote: 'Affiche de naissance imaginée sur mesure.',
      spec: 'Création unique · Prénom, date & univers au choix',
      prices: { a4: 65, a3: 85, '50x70': 115 }
    }
  ]
};
