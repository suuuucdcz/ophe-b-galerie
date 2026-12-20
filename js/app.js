(function () {
  'use strict';

  const D = window.OPHE_DATA;
  const CART_KEY = 'opheb_cart_v2';

  const state = {
    slide: 0,
    filter: 'all',
    activeId: null,
    format: 'a4',
    frame: 'none',
    cart: readCart()
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const eur = (n) => `${n} €`;
  const getArt = (id) => D.artworks.find((a) => a.id === id);
  const getFmt = (id) => D.formats.find((f) => f.id === id) || D.formats[0];
  const getFrm = (id) => D.frames.find((f) => f.id === id) || D.frames[0];

  function readCart() {
    try {
      const x = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
      return Array.isArray(x) ? x : [];
    } catch {
      return [];
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
    } catch {
      /* ignore */
    }
  }

  function priceOf(art, fmtId, frmId) {
    const base = art.prices[fmtId] ?? getFmt(fmtId).price;
    const add = getFrm(frmId).add ? getFmt(fmtId).frameAdd : 0;
    return base + add;
  }

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2500);
  }

  /* 1. Header pleine largeur + menu mobile */
  function initNav() {
    const header = $('#siteHeader');
    const burger = $('#mobileMenuBtn');
    const mobileNav = $('#mobileNav');

    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    function setMenu(open) {
      header.classList.toggle('menu-open', open);
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
      mobileNav.setAttribute('aria-hidden', String(!open));
    }

    burger.addEventListener('click', () => {
      setMenu(!header.classList.contains('menu-open'));
    });

    $$('.mobile-nav a').forEach((link) => {
      link.addEventListener('click', () => setMenu(false));
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 720) setMenu(false);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && header.classList.contains('menu-open')) {
        setMenu(false);
      }
    });
  }

  /* 2. Hero galerie avec crossfade doux et légende synchronisée */
  function initHero() {
    const media = $('#heroMedia');
    const dots = $('#heroDots');
    const caption = $('#heroCaption');

    media.innerHTML = D.heroSlides.map((s, i) => `
      <img src="${s.image}" alt="${s.alt}" class="hero-slide ${i === 0 ? 'is-active' : ''}" />
    `).join('');

    dots.innerHTML = D.heroSlides.map((s, i) => `
      <button type="button" class="hero-dot ${i === 0 ? 'is-active' : ''}" aria-label="${s.label}" data-slide="${i}"></button>
    `).join('');

    let timer;
    function setSlide(idx) {
      state.slide = (idx + D.heroSlides.length) % D.heroSlides.length;
      const current = D.heroSlides[state.slide];
      $$('.hero-slide', media).forEach((img, i) => img.classList.toggle('is-active', i === state.slide));
      $$('.hero-dot', dots).forEach((dot, i) => dot.classList.toggle('is-active', i === state.slide));
      if (caption && current) caption.textContent = current.caption || current.label;
      clearInterval(timer);
      timer = setInterval(() => setSlide(state.slide + 1), 6200);
    }

    $$('.hero-dot', dots).forEach((dot) => {
      dot.addEventListener('click', () => setSlide(Number(dot.dataset.slide)));
    });
    $('#heroNextBtn').addEventListener('click', () => setSlide(state.slide + 1));

    timer = setInterval(() => setSlide(state.slide + 1), 6200);
  }

  /* 3. Apparition douce sans jamais laisser une carte invisible */
  let io;
  function revealVisible() {
    const nodes = $$('.art-card:not(.is-in), .reveal:not(.is-in)');
    if (!('IntersectionObserver' in window)) {
      nodes.forEach((n) => n.classList.add('is-in'));
      return;
    }
    if (!io) {
      io = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        });
      }, { threshold: 0.05, rootMargin: '60px 0px' });
    }
    nodes.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      el.style.transitionDelay = `${(i % 3) * 65}ms`;
      if (r.top < window.innerHeight + 60) {
        requestAnimationFrame(() => el.classList.add('is-in'));
      } else {
        io.observe(el);
      }
    });
  }

  /* 4. Galerie & Filtres */
  function renderFilters() {
    const group = $('#filterGroup');
    group.innerHTML = D.filters.map((f) => `
      <button type="button" role="tab" aria-selected="${state.filter === f.id}" class="filter-pill ${state.filter === f.id ? 'is-active' : ''}" data-filter="${f.id}">${f.label}</button>
    `).join('');

    $$('.filter-pill', group).forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filter = btn.dataset.filter;
        renderFilters();
        renderGallery();
      });
    });
  }

  function renderGallery() {
    const grid = $('#galleryGrid');
    const items = state.filter === 'all'
      ? D.artworks
      : D.artworks.filter((a) => a.category === state.filter);

    grid.innerHTML = items.map((art) => `
      <button type="button" class="art-card" data-art="${art.id}" style="--art-accent: ${art.accent || '#EB6FA3'}">
        <div class="art-card__plate">
          <span class="art-card__badge">N° ${art.num}</span>
          <span class="art-card__pigment" aria-hidden="true"></span>
          <img src="${art.image}" alt="${art.title}" loading="lazy" />
        </div>
        <div class="art-card__meta">
          <div class="art-card__titles">
            <span class="art-card__title">${art.title}</span>
            <span class="art-card__cat">${art.categoryLabel || ''}</span>
          </div>
          <span class="art-card__price">${art.isCustom ? 'Dès ' : ''}${eur(art.prices.a4)}</span>
        </div>
      </button>
    `).join('');

    $$('.art-card', grid).forEach((card) => {
      card.addEventListener('click', () => openArtwork(card.dataset.art));
    });

    revealVisible();
  }

  /* 5. Modale Œuvre */
  function openArtwork(id) {
    const art = getArt(id);
    if (!art) return;
    state.activeId = id;
    state.format = 'a4';
    state.frame = 'none';
    renderModal();
    openLayer('artworkModal');
  }

  function renderModal() {
    const art = getArt(state.activeId);
    if (!art) return;
    const fmt = getFmt(state.format);
    const total = priceOf(art, state.format, state.frame);

    $('#modalNum').textContent = `N° ${art.num} · ${art.categoryLabel || ''}`;
    $('#modalImg').src = art.image;
    $('#modalImg').alt = art.title;
    $('#modalTitle').textContent = art.title;
    $('#modalQuote').textContent = art.quote;
    $('#modalDims').textContent = fmt.dims;
    $('#modalSpec').textContent = art.spec;

    const frameEl = $('#artFrame');
    frameEl.className = `art-frame frame-${state.frame}`;
    frameEl.dataset.scale = state.format;

    $('#framePills').innerHTML = D.frames.map((f) => `
      <button type="button" class="choice-pill ${f.id === state.frame ? 'is-active' : ''}" data-frame="${f.id}">${f.label}</button>
    `).join('');

    $('#formatPills').innerHTML = D.formats.map((f) => `
      <button type="button" class="choice-pill ${f.id === state.format ? 'is-active' : ''}" data-format="${f.id}">${f.label}</button>
    `).join('');

    $$('[data-frame]').forEach((b) => b.addEventListener('click', () => {
      state.frame = b.dataset.frame;
      renderModal();
    }));
    $$('[data-format]').forEach((b) => b.addEventListener('click', () => {
      state.format = b.dataset.format;
      renderModal();
    }));

    $('#addToCartBtn').textContent = art.isCustom
      ? `Commander sur mesure — Dès ${eur(total)}`
      : `Ajouter au panier — ${eur(total)}`;
  }

  /* 6. Panier */
  function addToCart() {
    const art = getArt(state.activeId);
    if (!art) return;
    if (art.isCustom) {
      closeLayer('artworkModal');
      openForm();
      return;
    }
    const key = `${art.id}__${state.format}__${state.frame}`;
    const found = state.cart.find((i) => i.key === key);
    if (found) found.qty += 1;
    else state.cart.push({ key, id: art.id, format: state.format, frame: state.frame, qty: 1 });

    saveCart();
    renderCart();
    closeLayer('artworkModal');

    const trigger = $('#cartTrigger');
    trigger.classList.remove('bump');
    void trigger.offsetWidth;
    trigger.classList.add('bump');
    toast(`${art.title} ajoutée`);
    setTimeout(() => openLayer('cartDrawer'), 180);
  }

  function renderCart() {
    const count = state.cart.reduce((s, i) => s + i.qty, 0);
    $('#cartCount').textContent = count;

    const body = $('#cartItems');
    const foot = $('#cartFoot');

    if (!state.cart.length) {
      body.innerHTML = `<p class="cart-empty">Votre panier est vide.</p>`;
      foot.classList.add('is-hidden');
      return;
    }

    foot.classList.remove('is-hidden');
    let total = 0;

    body.innerHTML = state.cart.map((item) => {
      const art = getArt(item.id);
      const fmt = getFmt(item.format);
      const frm = getFrm(item.frame);
      if (!art) return '';
      const unit = priceOf(art, item.format, item.frame);
      total += unit * item.qty;
      return `
        <div class="cart-item">
          <div class="cart-thumb"><img src="${art.image}" alt="${art.title}" /></div>
          <div>
            <h3>${art.title}</h3>
            <p>${fmt.label} · ${frm.full}</p>
            <div class="qty-pill">
              <button type="button" data-q="-1" data-k="${item.key}" aria-label="Retirer">−</button>
              <span>${item.qty}</span>
              <button type="button" data-q="1" data-k="${item.key}" aria-label="Ajouter">+</button>
            </div>
          </div>
          <div class="cart-end">
            <span>${eur(unit * item.qty)}</span>
            <button type="button" class="cart-del" data-del="${item.key}">Supprimer</button>
          </div>
        </div>`;
    }).join('');

    $('#cartTotal').textContent = eur(total);

    $$('[data-q]', body).forEach((b) => b.addEventListener('click', () => {
      const it = state.cart.find((i) => i.key === b.dataset.k);
      if (!it) return;
      it.qty += Number(b.dataset.q);
      if (it.qty <= 0) state.cart = state.cart.filter((i) => i.key !== b.dataset.k);
      saveCart();
      renderCart();
    }));

    $$('[data-del]', body).forEach((b) => b.addEventListener('click', () => {
      state.cart = state.cart.filter((i) => i.key !== b.dataset.del);
      saveCart();
      renderCart();
    }));
  }

  /* 7. Modales & Récap */
  function openLayer(id) {
    const el = document.getElementById(id);
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    document.body.classList.add('locked');
  }

  function closeLayer(id) {
    const el = document.getElementById(id);
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
    if (!$$('.overlay.open, .drawer-wrap.open').length) {
      document.body.classList.remove('locked');
    }
  }

  function openForm() {
    $('#formWrap').classList.remove('is-hidden');
    $('#recapWrap').classList.add('is-hidden');
    openLayer('commissionModal');
  }

  function showRecap(text) {
    $('#formWrap').classList.add('is-hidden');
    $('#recapWrap').classList.remove('is-hidden');
    $('#recapText').textContent = text;
    openLayer('commissionModal');
  }

  /* 8. Écouteurs */
  document.addEventListener('DOMContentLoaded', () => {
    initNav();
    initHero();
    renderFilters();
    renderGallery();
    renderCart();
    revealVisible();

    $('#addToCartBtn').addEventListener('click', addToCart);
    $('#cartTrigger').addEventListener('click', () => openLayer('cartDrawer'));
    $('#openCommissionBtn').addEventListener('click', openForm);
    $('#heroCommissionBtn').addEventListener('click', openForm);

    $('#checkoutBtn').addEventListener('click', () => {
      let total = 0;
      const lines = state.cart.map((it) => {
        const art = getArt(it.id);
        const unit = priceOf(art, it.format, it.frame);
        total += unit * it.qty;
        return `• ${it.qty}× ${art.title} (${getFmt(it.format).label}, ${getFrm(it.frame).full}) — ${eur(unit * it.qty)}`;
      });
      closeLayer('cartDrawer');
      showRecap(`Bonjour Ophé.B,\n\n${lines.join('\n')}\n\nTotal : ${eur(total)}`);
    });

    $('#commissionForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      showRecap(`Bonjour Ophé.B,\n${fd.get('name')} (${fd.get('contact')})\n\n${fd.get('message')}`);
    });

    $('#copyBtn').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText($('#recapText').textContent);
        toast('Message copié');
      } catch {
        toast('Sélectionnez et copiez le texte');
      }
    });

    document.addEventListener('click', (e) => {
      const c = e.target.closest('[data-close]');
      if (c) closeLayer(c.dataset.close);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        ['artworkModal', 'cartDrawer', 'commissionModal'].forEach(closeLayer);
      }
    });
  });
})();
