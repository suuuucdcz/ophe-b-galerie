/* ==========================================================================
   Pages Personnalisé & Graphisme : exemples live, pré-remplissage & soumission
   ========================================================================== */

import {
  artworkHref,
  getArt,
  getCatalog,
  getFmt,
  getFrm,
  hasFmt,
  hasFrm,
  isCatalogHydrated,
  subscribeCatalog
} from '../config/catalog.js';
import { $, $$, assetUrl, cleanText, el } from '../core/dom.js';
import { openOrderRecap } from '../ui/layers.js';

function focusFormWithTemplate(form, label) {
  const msgArea = $('#projectMessage', form);
  if (msgArea) {
    const prefix = `Modèle inspiré de : ${label}\nPrénom / date / détails souhaités : `;
    if (!msgArea.value.trim() || msgArea.value.startsWith('Modèle inspiré de :')) {
      msgArea.value = prefix;
    }
    msgArea.focus();
  }
  const target = $('#demande') || form;
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function buildCustomExampleCard(art, form) {
  const imgSrc = art.roomImage || art.image;
  const imgW = art.roomImage ? art.roomW || 1344 : art.w;
  const imgH = art.roomImage ? art.roomH || 756 : art.h;
  const pickBtn = el('button', {
    type: 'button',
    class: 'btn-gallery',
    text: 'Personnaliser ce modèle'
  });
  pickBtn.addEventListener('click', () => focusFormWithTemplate(form, art.title));

  return el('article', { class: 'example-card' }, [
    el('a', { href: artworkHref(art), class: 'example-card__media', 'aria-label': `Voir ${art.title}` }, [
      el('img', {
        src: assetUrl(imgSrc),
        alt: `Exemple d’affiche personnalisée ${art.title} par Ophé.B`,
        width: imgW,
        height: imgH,
        loading: 'lazy'
      })
    ]),
    el('div', { class: 'example-card__body' }, [
      el('div', { class: 'example-card__head' }, [
        el('h2', { class: 'example-card__title', text: art.title }),
        el('span', { class: 'catalog-code', text: 'Sur devis' })
      ]),
      el('p', { class: 'example-card__note', text: art.note }),
      el('div', { class: 'example-card__actions' }, [
        pickBtn,
        el('a', { href: artworkHref(art), class: 'text-link', text: 'Voir la fiche ↗' })
      ])
    ])
  ]);
}

function syncCustomExamples(grid, form, cat) {
  const customs = cat.artworks.filter((a) => a.isCustom);
  if (!customs.length) return;
  const frag = document.createDocumentFragment();
  customs.forEach((art) => frag.appendChild(buildCustomExampleCard(art, form)));
  grid.replaceChildren(frag);
}

export function initCustomPage() {
  const form = $('#customProjectForm');
  if (!form) return;

  const examplesGrid = $('#customExamplesGrid');
  if (examplesGrid) {
    $$('[data-pick-custom]', examplesGrid).forEach((btn) => {
      btn.addEventListener('click', () => focusFormWithTemplate(form, btn.dataset.pickCustom || ''));
    });
    if (isCatalogHydrated()) syncCustomExamples(examplesGrid, form, getCatalog());
    subscribeCatalog((cat) => syncCustomExamples(examplesGrid, form, cat));
  }

  $$('[data-pick-service]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sel = $('#projectService', form);
      if (sel && btn.dataset.pickService) sel.value = btn.dataset.pickService;
      const target = $('#demande') || form;
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const msgArea = $('#projectMessage', form);
      if (msgArea) msgArea.focus();
    });
  });

  const params = new URLSearchParams(window.location.search);
  const artParam = params.get('oeuvre');
  const fmtParam = params.get('format');
  const frmParam = params.get('cadre');

  const msgArea = $('#projectMessage', form);
  if (msgArea && !msgArea.value && (artParam || fmtParam || frmParam)) {
    const prefill = [];
    const refArt = artParam ? getArt(artParam) : null;
    if (refArt) prefill.push(`Modèle inspiré de : ${refArt.title}`);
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
    const service = cleanText(fd.get('service'), 80, true);
    const message = cleanText(fd.get('message'), 1200, false);
    if (!name || !contact || !message) return;

    const subject = cleanText(form.dataset.formSubject || 'Demande d’affiche personnalisée', 80, true);
    const lines = [
      'Bonjour Ophé.B,',
      '',
      subject,
      `De : ${name} (${contact})`
    ];
    if (service) lines.push(`Prestation : ${service}`);
    lines.push('', message);
    openOrderRecap(lines.join('\n'), `${subject} (${name})`);
  });
}
