(function () {
  'use strict';

  const C = window.OPHE_CATALOG;
  if (!C) return;

  const CART_KEY = 'opheb_gallery_cart_v3';
  const MAX_CART_ITEMS = 30;
  const MAX_ITEM_QTY = 20;

  const prefersReduced = () =>
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const eur = (n) => `${n}\u00A0€`;
  const priceLabel = () => C.priceLabel || 'Prix à définir';
  const shortPriceLabel = () => C.shortPriceLabel || 'À définir';

  /* Validation stricte du préfixe relatif ('' ou '../' uniquement) */
  function getBase() {
    const raw = document.documentElement.dataset.base || '';
    return raw === '../' ? '../' : '';
  }

  const assetUrl = (p) => `${getBase()}${p}`;
  const pageUrl = (p) => `${getBase()}${p}`;

  const getArt = (id) => C.artworks.find((a) => a.id === id) || null;
  const getFmt = (id) => C.formats.find((f) => f.id === id) || C.formats[0];
  const getFrm = (id) => C.frames.find((f) => f.id === id) || C.frames[0];
  const hasFmt = (id) => C.formats.some((f) => f.id === id);
  const hasFrm = (id) => C.frames.some((f) => f.id === id);

  function priceOf(art, fmtId, frmId) {
    const fmt = getFmt(fmtId);
    const base = art.prices && typeof art.prices[fmtId] === 'number' ? art.prices[fmtId] : fmt.price;
    if (typeof base !== 'number') return null;
    if (!getFrm(frmId).add) return base;
    return typeof fmt.frameAdd === 'number' ? base + fmt.frameAdd : null;
  }

  /* Nettoyage strict des entrées texte (suppression des caractères de contrôle) */
  function cleanText(raw, maxLen, singleLine) {
    let s = String(raw || '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim();
    if (singleLine) s = s.replace(/[\r\n]+/g, ' ');
    return s.slice(0, maxLen);
  }

  /* ------------------------------------------------------------------------
     Stockage panier durci (validation par liste blanche + bornes strictes)
     ------------------------------------------------------------------------ */
  function sanitizeCart(rawList) {
    if (!Array.isArray(rawList)) return [];
    const merged = new Map();

    for (const entry of rawList) {
      if (!entry || typeof entry !== 'object') continue;
      const art = getArt(entry.id);
      if (!art || art.isCustom) continue;
      if (!hasFmt(entry.format) || !hasFrm(entry.frame)) continue;

      const qty = Math.min(MAX_ITEM_QTY, Math.max(1, Math.floor(Number(entry.qty) || 0)));
      if (!Number.isFinite(qty) || qty < 1) continue;

      const key = `${art.id}__${entry.format}__${entry.frame}`;
      const prev = merged.get(key);
      if (prev) {
        prev.qty = Math.min(MAX_ITEM_QTY, prev.qty + qty);
      } else if (merged.size < MAX_CART_ITEMS) {
        merged.set(key, {
          key,
          id: art.id,
          format: entry.format,
          frame: entry.frame,
          qty
        });
      }
    }
    return Array.from(merged.values());
  }

  function readCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
      return sanitizeCart(parsed);
    } catch {
      return [];
    }
  }

  let cart = readCart();

  function saveCart() {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      /* stockage indisponible (navigation privée stricte) */
    }
  }

  /* Construction DOM 100 % sûre (zéro innerHTML, zéro insertion HTML brute) */
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.entries(attrs).forEach(([k, v]) => {
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else node.setAttribute(k, v === true ? '' : String(v));
      });
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach((ch) => {
        if (ch === null || ch === undefined) return;
        node.appendChild(typeof ch === 'string' ? document.createTextNode(ch) : ch);
      });
    }
    return node;
  }

  function toast(msg) {
    const bar = $('#toastBar');
    if (!bar) return;
    bar.textContent = msg;
    bar.classList.add('is-visible');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => bar.classList.remove('is-visible'), 2600);
  }

  /* ------------------------------------------------------------------------
     1. Header intelligent (auto-hide scroll descendant + menu mobile accessible)
     ------------------------------------------------------------------------ */
  function initHeader() {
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

    if (burger && mobileMenu) {
      const setOpen = (open) => {
        header.classList.toggle('is-menu-open', open);
        burger.setAttribute('aria-expanded', String(open));
        mobileMenu.setAttribute('aria-hidden', String(!open));
        if (open) header.classList.remove('is-hidden-nav');
      };

      burger.addEventListener('click', () => setOpen(!header.classList.contains('is-menu-open')));
      $$('a', mobileMenu).forEach((a) => a.addEventListener('click', () => setOpen(false)));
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
  }

  /* ------------------------------------------------------------------------
     2. Accueil : Mur illustré plein cadre + Étagère horizontale
     ------------------------------------------------------------------------ */
  function initExpoHero() {
    const stage = $('#expoHeroStage');
    const walls = $$('[data-expo-wall]');
    const dashes = $$('[data-expo-dash]');
    if (!stage || walls.length < 2) return;

    let idx = 0;
    let timer = null;

    function go(next) {
      idx = (next + walls.length) % walls.length;
      walls.forEach((w, i) => w.classList.toggle('is-active', i === idx));
      dashes.forEach((d, i) => {
        d.classList.toggle('is-active', i === idx);
        d.setAttribute('aria-selected', String(i === idx));
      });
    }

    function startTimer() {
      if (prefersReduced()) return;
      clearInterval(timer);
      timer = setInterval(() => go(idx + 1), 6500);
    }

    dashes.forEach((btn) => {
      btn.addEventListener('click', () => {
        go(Number(btn.dataset.expoDash));
        startTimer();
      });
    });

    stage.addEventListener('mouseenter', () => clearInterval(timer));
    stage.addEventListener('mouseleave', startTimer);
    startTimer();
  }

  function initShelf() {
    const track = $('#shelfTrack');
    const prev = $('#shelfPrev');
    const next = $('#shelfNext');
    const fill = $('#shelfProgressFill');
    if (!track) return;

    function updateProgress() {
      if (!fill) return;
      const maxScroll = track.scrollWidth - track.clientWidth;
      const ratio = maxScroll > 0 ? track.scrollLeft / maxScroll : 0;
      fill.style.transform = `translateX(${Math.round(ratio * 194)}%)`;
    }

    const step = () => Math.max(240, Math.round(track.clientWidth * 0.62));
    if (prev) prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: 'smooth' }));
    if (next) next.addEventListener('click', () => track.scrollBy({ left: step(), behavior: 'smooth' }));

    track.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress, { passive: true });
    updateProgress();
  }

  /* ------------------------------------------------------------------------
     3. Page Galerie : Menu déroulant de styles + Grille
     ------------------------------------------------------------------------ */
  function initGalleryPage() {
    const grid = $('#galleryGrid');
    const dropdown = $('#styleDropdown');
    if (!grid || !dropdown) return;

    const trigger = $('#styleDropdownBtn');
    const valueEl = $('#styleDropdownValue');
    const items = $$('[data-filter]', dropdown);
    const countEl = $('#galleryCount');
    const allowedFilters = new Set(items.map((b) => b.dataset.filter));

    function setOpen(open) {
      dropdown.classList.toggle('is-open', open);
      if (trigger) trigger.setAttribute('aria-expanded', String(open));
    }

    function applyFilter(filterId) {
      const safeId = allowedFilters.has(filterId) ? filterId : 'all';
      const tiles = $$('.art-tile', grid);
      let visible = 0;

      tiles.forEach((tile) => {
        const match = safeId === 'all' || tile.dataset.cat === safeId;
        tile.classList.toggle('is-hidden', !match);
        if (match) visible += 1;
      });

      items.forEach((btn) => {
        const active = btn.dataset.filter === safeId;
        btn.classList.toggle('is-active', active);
        const li = btn.closest('li');
        if (li) li.setAttribute('aria-selected', String(active));
        if (active && valueEl) valueEl.textContent = btn.dataset.label || btn.textContent.trim();
      });

      if (countEl) {
        countEl.textContent = `${visible} ${visible > 1 ? 'œuvres' : 'œuvre'}`;
      }
    }

    if (trigger) {
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        setOpen(!dropdown.classList.contains('is-open'));
      });
    }

    items.forEach((btn) => {
      btn.addEventListener('click', () => {
        applyFilter(btn.dataset.filter);
        setOpen(false);
        if (trigger) trigger.focus();
      });
    });

    document.addEventListener('click', (e) => {
      if (!dropdown.contains(e.target)) setOpen(false);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && dropdown.classList.contains('is-open')) {
        setOpen(false);
        if (trigger) trigger.focus();
      }
    });

    const params = new URLSearchParams(window.location.search);
    const initialCat = params.get('serie');
    applyFilter(initialCat && allowedFilters.has(initialCat) ? initialCat : 'all');
  }

  /* ------------------------------------------------------------------------
     4. Page dédiée pour chaque tableau : Formats, Cadres, Vue salon, Zoom, Achat
     ------------------------------------------------------------------------ */
  function initArtworkPage() {
    const root = $('#artworkPage');
    if (!root) return;

    const art = getArt(root.dataset.artworkId);
    if (!art) return;

    let selectedFmt = 'a4';
    let selectedFrm = 'none';

    const frameWrap = $('#artworkFrameWrap');
    const canvas = $('#artworkCanvas');
    const livePrice = $('#livePrice');
    const dimsHint = $('#dimsHint');
    const frameHint = $('#frameHint');
    const buyBtn = $('#buyArtworkBtn');
    const sizeBtns = $$('[data-select-format]', root);
    const frameBtns = $$('[data-select-frame]', root);
    const modeBtns = $$('[data-stage-mode]', root);
    const zoomBtn = $('#zoomArtworkBtn');

    function syncUI() {
      const fmt = getFmt(selectedFmt);
      const frm = getFrm(selectedFrm);
      const total = priceOf(art, selectedFmt, selectedFrm);

      if (livePrice) {
        if (total === null) {
          livePrice.textContent = art.isCustom ? 'Sur devis' : priceLabel();
        } else {
          livePrice.textContent = art.isCustom ? `Dès ${eur(total)}` : eur(total);
        }
      }
      if (dimsHint) dimsHint.textContent = fmt.dims;
      if (frameHint) frameHint.textContent = frm.full;

      if (frameWrap) {
        frameWrap.className = `artwork-frame-wrap frame-${selectedFrm}`;
        frameWrap.dataset.scale = selectedFmt;
      }

      sizeBtns.forEach((btn) => {
        const active = btn.dataset.selectFormat === selectedFmt;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });

      frameBtns.forEach((btn) => {
        const id = btn.dataset.selectFrame;
        const active = id === selectedFrm;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
        const addEl = $('.frame-swatch__add', btn);
        if (addEl) {
          if (id === 'none') addEl.textContent = 'Inclus';
          else addEl.textContent = typeof fmt.frameAdd === 'number' ? `+${eur(fmt.frameAdd)}` : 'Option';
        }
      });

      if (buyBtn) {
        if (art.isCustom) {
          buyBtn.textContent = total === null ? 'Demander ce sur-mesure' : `Demander ce sur-mesure · Dès ${eur(total)}`;
        } else {
          buyBtn.textContent = total === null ? 'Ajouter au panier' : `Ajouter au panier · ${eur(total)}`;
        }
      }
    }

    sizeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.selectFormat;
        if (!hasFmt(id)) return;
        selectedFmt = id;
        if (canvas) canvas.classList.remove('is-room-mode');
        modeBtns.forEach((m) => {
          const isStudio = m.dataset.stageMode === 'studio';
          m.classList.toggle('is-active', isStudio);
          m.setAttribute('aria-pressed', String(isStudio));
        });
        syncUI();
      });
    });

    frameBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.selectFrame;
        if (!hasFrm(id)) return;
        selectedFrm = id;
        if (canvas) canvas.classList.remove('is-room-mode');
        modeBtns.forEach((m) => {
          const isStudio = m.dataset.stageMode === 'studio';
          m.classList.toggle('is-active', isStudio);
          m.setAttribute('aria-pressed', String(isStudio));
        });
        syncUI();
      });
    });

    modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const isRoom = btn.dataset.stageMode === 'room';
        if (canvas) canvas.classList.toggle('is-room-mode', isRoom);
        modeBtns.forEach((m) => {
          const active = m === btn;
          m.classList.toggle('is-active', active);
          m.setAttribute('aria-pressed', String(active));
        });
      });
    });

    if (buyBtn) {
      buyBtn.addEventListener('click', () => {
        if (art.isCustom) {
          const q = new URLSearchParams({
            oeuvre: art.id,
            format: selectedFmt,
            cadre: selectedFrm
          });
          window.location.href = `${pageUrl('sur-mesure.html')}?${q.toString()}`;
          return;
        }
        addToCart(art.id, selectedFmt, selectedFrm);
      });
    }

    if (zoomBtn) {
      zoomBtn.addEventListener('click', () => {
        const lbImg = $('#lightboxImg');
        if (lbImg) {
          lbImg.src = assetUrl(art.image);
          lbImg.alt = art.title;
        }
        openLayer('lightboxLayer', zoomBtn);
      });
    }

    syncUI();
  }

  /* ------------------------------------------------------------------------
     5. Page Sur mesure : Pré-remplissage validé + Formulaire sécurisé
     ------------------------------------------------------------------------ */
  function initCustomPage() {
    const form = $('#customProjectForm');
    if (!form) return;

    const params = new URLSearchParams(window.location.search);
    const fmtParam = params.get('format');
    const frmParam = params.get('cadre');
    const artParam = params.get('oeuvre');

    const msgArea = $('#projectMessage', form);
    if (msgArea && !msgArea.value && (artParam || fmtParam || frmParam)) {
      const prefill = [];
      const refArt = artParam ? getArt(artParam) : null;
      if (refArt) prefill.push(`Inspiration : ${refArt.title}`);
      if (fmtParam && hasFmt(fmtParam)) {
        const f = getFmt(fmtParam);
        prefill.push(`Format ${f.label} (${f.dims})`);
      }
      if (frmParam && hasFrm(frmParam) && frmParam !== 'none') {
        prefill.push(getFrm(frmParam).full);
      }
      if (prefill.length) msgArea.value = `${prefill.join(' · ')}\n`;
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      if (String(fd.get('website') || '').trim() !== '') return;

      const name = cleanText(fd.get('name'), 80, true);
      const contact = cleanText(fd.get('contact'), 120, true);
      const message = cleanText(fd.get('message'), 1200, false);

      if (!name || !contact || !message) return;

      const lines = [
        'Bonjour Ophé.B,',
        '',
        'Demande de création sur mesure',
        `De : ${name} (${contact})`,
        '',
        message
      ];
      openOrderRecap(lines.join('\n'), `Création sur mesure (${name})`);
    });
  }

  /* ------------------------------------------------------------------------
     6. Modales, Focus Trap clavier, Panier Global & Récapitulatif
     ------------------------------------------------------------------------ */
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  let activeLayerId = null;
  let lastFocused = null;

  function openLayer(id, trigger) {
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

  function closeLayer(id) {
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

  function addToCart(artId, fmtId, frmId) {
    const art = getArt(artId);
    if (!art || art.isCustom || !hasFmt(fmtId) || !hasFrm(frmId)) return;

    const key = `${art.id}__${fmtId}__${frmId}`;
    const existing = cart.find((i) => i.key === key);
    if (existing) {
      existing.qty = Math.min(MAX_ITEM_QTY, existing.qty + 1);
    } else if (cart.length < MAX_CART_ITEMS) {
      cart.push({ key, id: art.id, format: fmtId, frame: frmId, qty: 1 });
    }

    saveCart();
    renderCart();

    const trigger = $('#cartTrigger');
    if (trigger) {
      trigger.classList.remove('is-bumped');
      void trigger.offsetWidth;
      trigger.classList.add('is-bumped');
    }
    openLayer('cartLayer', trigger);
  }

  function renderCart() {
    const totalCount = cart.reduce((acc, item) => acc + item.qty, 0);
    $$('[data-cart-count]').forEach((node) => {
      node.textContent = String(totalCount);
    });

    const body = $('#cartItems');
    const foot = $('#cartFoot');
    const meter = $('#shippingMeter');
    const meterText = $('#shippingMeterText');
    const meterFill = $('#shippingMeterFill');
    if (!body || !foot) return;

    if (!cart.length) {
      body.replaceChildren(
        el('p', { class: 'cart-empty', text: 'Votre panier est vide. Parcourez la galerie pour choisir un tirage.' })
      );
      foot.classList.add('is-hidden');
      if (meter) meter.classList.add('is-hidden');
      return;
    }

    foot.classList.remove('is-hidden');
    if (meter) meter.classList.remove('is-hidden');

    let subtotal = 0;
    let allPriced = true;
    const fragment = document.createDocumentFragment();

    cart.forEach((item) => {
      const art = getArt(item.id);
      if (!art) return;
      const fmt = getFmt(item.format);
      const frm = getFrm(item.frame);
      const unit = priceOf(art, item.format, item.frame);
      const lineTotal = typeof unit === 'number' ? unit * item.qty : null;
      if (lineTotal === null) allPriced = false;
      else subtotal += lineTotal;

      const minusBtn = el('button', { type: 'button', 'aria-label': `Retirer un exemplaire de ${art.title}`, text: '−' });
      const plusBtn = el('button', { type: 'button', 'aria-label': `Ajouter un exemplaire de ${art.title}`, text: '+' });
      const delBtn = el('button', { type: 'button', class: 'cart-row__remove', text: 'Retirer' });

      minusBtn.addEventListener('click', () => updateQty(item.key, -1));
      plusBtn.addEventListener('click', () => updateQty(item.key, 1));
      delBtn.addEventListener('click', () => removeItem(item.key));

      const fmtText = fmt.id === '50x70' ? fmt.dims : `${fmt.label} (${fmt.dims})`;

      const row = el('div', { class: 'cart-row' }, [
        el('a', { class: 'cart-row__thumb', href: pageUrl(`oeuvres/${art.id}.html`) }, [
          el('img', { src: assetUrl(art.image), alt: art.title, width: art.w, height: art.h })
        ]),
        el('div', null, [
          el('h3', { class: 'cart-row__title', text: art.title }),
          el('p', { class: 'cart-row__spec', text: `${fmtText} · ${frm.full}` }),
          el('div', { class: 'qty-box' }, [
            minusBtn,
            el('span', { text: String(item.qty) }),
            plusBtn
          ])
        ]),
        el('div', { class: 'cart-row__end' }, [
          el('span', { text: lineTotal === null ? shortPriceLabel() : eur(lineTotal) }),
          delBtn
        ])
      ]);
      fragment.appendChild(row);
    });

    body.replaceChildren(fragment);

    const hasShippingRules = allPriced && typeof C.freeShippingThreshold === 'number' && typeof C.shippingFee === 'number';
    const meterTrack = meter ? $('.shipping-meter__track', meter) : null;

    if (meter && meterText && meterFill) {
      if (hasShippingRules) {
        const isFree = subtotal >= C.freeShippingThreshold;
        const remaining = Math.max(0, C.freeShippingThreshold - subtotal);
        const pct = Math.min(100, Math.round((subtotal / C.freeShippingThreshold) * 100));
        meter.classList.toggle('is-free', isFree);
        meterText.textContent = isFree
          ? 'Livraison offerte sur votre commande.'
          : `Plus que ${eur(remaining)} pour la livraison offerte (dès ${eur(C.freeShippingThreshold)}).`;
        meterFill.style.width = `${pct}%`;
        if (meterTrack) meterTrack.classList.remove('is-hidden');
      } else {
        meter.classList.remove('is-free');
        meterText.textContent = 'Tarifs à définir avec l’artiste.';
        if (meterTrack) meterTrack.classList.add('is-hidden');
      }
    }

    const subEl = $('#cartSubtotal');
    const shipEl = $('#cartShipping');
    const totEl = $('#cartTotal');
    const countRowEl = $('#cartItemCount');
    if (countRowEl) countRowEl.textContent = `${totalCount} ${totalCount > 1 ? 'tirages' : 'tirage'}`;
    if (hasShippingRules) {
      const isFree = subtotal >= C.freeShippingThreshold;
      const shipping = isFree ? 0 : C.shippingFee;
      if (subEl) subEl.textContent = eur(subtotal);
      if (shipEl) shipEl.textContent = isFree ? 'Offerte' : eur(shipping);
      if (totEl) totEl.textContent = eur(subtotal + shipping);
    } else {
      if (subEl) subEl.textContent = shortPriceLabel();
      if (shipEl) shipEl.textContent = shortPriceLabel();
      if (totEl) totEl.textContent = shortPriceLabel();
    }
  }

  function updateQty(key, delta) {
    const it = cart.find((i) => i.key === key);
    if (!it) return;
    it.qty = Math.min(MAX_ITEM_QTY, it.qty + delta);
    if (it.qty <= 0) cart = cart.filter((i) => i.key !== key);
    saveCart();
    renderCart();
  }

  function removeItem(key) {
    cart = cart.filter((i) => i.key !== key);
    saveCart();
    renderCart();
  }

  function openOrderRecap(text, subject) {
    const pre = $('#recapPre');
    const mailBtn = $('#recapMailBtn');
    const safeSubject = cleanText(subject || 'Commande · Ophé.B', 140, true);
    const safeBody = cleanText(text, 1800, false);

    if (pre) pre.textContent = safeBody;
    if (mailBtn) {
      const q = new URLSearchParams({ subject: safeSubject, body: safeBody });
      mailBtn.setAttribute('href', `mailto:${C.email}?${q.toString()}`);
    }
    openLayer('recapLayer');
  }

  function initGlobalEvents() {
    const cartBtn = $('#cartTrigger');
    if (cartBtn) {
      cartBtn.addEventListener('click', () => openLayer('cartLayer', cartBtn));
    }

    const checkoutBtn = $('#checkoutBtn');
    if (checkoutBtn) {
      checkoutBtn.addEventListener('click', () => {
        if (!cart.length) return;
        let subtotal = 0;
        let allPriced = true;
        const lines = cart.map((item) => {
          const art = getArt(item.id);
          const fmt = getFmt(item.format);
          const frm = getFrm(item.frame);
          const unit = priceOf(art, item.format, item.frame);
          if (typeof unit !== 'number') {
            allPriced = false;
            return `• ${item.qty}× ${art.title} · ${fmt.label} (${frm.full})`;
          }
          subtotal += unit * item.qty;
          return `• ${item.qty}× ${art.title} · ${fmt.label} (${frm.full}) : ${eur(unit * item.qty)}`;
        });

        const hasShippingRules = allPriced && typeof C.freeShippingThreshold === 'number' && typeof C.shippingFee === 'number';
        const msgLines = [
          'Bonjour Ophé.B,',
          '',
          hasShippingRules
            ? 'Je souhaite commander les tirages suivants :'
            : 'Je suis intéressé·e par les tirages suivants :',
          ...lines,
          ''
        ];

        if (hasShippingRules) {
          const isFree = subtotal >= C.freeShippingThreshold;
          const shipping = isFree ? 0 : C.shippingFee;
          msgLines.push(
            `Sous-total : ${eur(subtotal)}`,
            `Livraison : ${isFree ? 'Offerte' : eur(shipping)}`,
            `Total estimé : ${eur(subtotal + shipping)}`
          );
        } else {
          msgLines.push('Tarif et frais de livraison à confirmer ensemble.');
        }
        msgLines.push('', 'Merci !');

        closeLayer('cartLayer');
        openOrderRecap(msgLines.join('\n'), 'Demande de tirages · Ophé.B');
      });
    }

    const copyBtn = $('#recapCopyBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const pre = $('#recapPre');
        if (!pre) return;
        try {
          await navigator.clipboard.writeText(pre.textContent);
          toast('Message copié dans le presse-papiers');
        } catch {
          toast('Sélectionnez puis copiez le texte ci-dessus');
        }
      });
    }

    document.addEventListener('click', (e) => {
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

  document.addEventListener('DOMContentLoaded', () => {
    initHeader();
    initExpoHero();
    initShelf();
    initGalleryPage();
    initArtworkPage();
    initCustomPage();
    renderCart();
    initGlobalEvents();
  });
})();
