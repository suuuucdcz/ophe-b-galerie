/* ==========================================================================
   Page Sur mesure : pré-remplissage validé & soumission sécurisée
   ========================================================================== */

import { getArt, getFmt, getFrm, hasFmt, hasFrm } from '../config/catalog.js';
import { $, cleanText } from '../core/dom.js';
import { openOrderRecap } from '../ui/layers.js';

export function initCustomPage() {
  const form = $('#customProjectForm');
  if (!form) return;

  const params = new URLSearchParams(window.location.search);
  const artParam = params.get('oeuvre');
  const fmtParam = params.get('format');
  const frmParam = params.get('cadre');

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
