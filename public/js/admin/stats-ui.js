/* ==========================================================================
   Module /admin — Statistiques sans cookie (vues/jour, œuvres, provenances)
   ========================================================================== */

import { $, $$, el, eur } from '../core/dom.js';
import { adminRequest } from './api.js';

const SOURCE_LABELS = {
  instagram: 'Instagram',
  direct: 'Accès direct',
  google: 'Google',
  social: 'Réseaux sociaux',
  other: 'Autres sites'
};

function formatShortDate(iso) {
  const parts = String(iso || '').split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

function formatLongDate(iso) {
  const parts = String(iso || '').split('-').map(Number);
  if (parts.length !== 3) return iso;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return d.toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC'
  });
}

function renderRankedList(container, rows, emptyText) {
  if (!container) return;
  if (!rows.length) {
    container.replaceChildren(el('p', { class: 'stats-empty', text: emptyText }));
    return;
  }
  const maxVal = Math.max(1, ...rows.map((r) => r.value));
  const frag = document.createDocumentFragment();
  rows.forEach((row) => {
    const pct = Math.max(4, Math.round((row.value / maxVal) * 100));
    const fill = el('div', { class: 'stats-rank__fill' });
    fill.style.width = `${pct}%`;
    frag.appendChild(
      el('div', { class: 'stats-rank__item' }, [
        el('div', { class: 'stats-rank__head' }, [
          el('span', { class: 'stats-rank__label', text: row.label }),
          el('strong', { class: 'stats-rank__val', text: String(row.value) })
        ]),
        el('div', { class: 'stats-rank__track' }, [fill])
      ])
    );
  });
  container.replaceChildren(frag);
}

function renderDailyChart(chartEl, detailEl, daily) {
  if (!chartEl) return;
  if (!daily.length) {
    chartEl.replaceChildren(el('p', { class: 'stats-empty', text: 'Aucune visite enregistrée.' }));
    return;
  }

  const maxViews = Math.max(1, ...daily.map((d) => d.views));
  const barsWrap = el('div', { class: 'stats-bars', role: 'list', 'aria-label': 'Vues par jour' });

  const showDetail = (entry, activeBtn) => {
    if (detailEl) {
      const unit = entry.views > 1 ? 'vues' : 'vue';
      detailEl.textContent = `${formatLongDate(entry.date)} · ${entry.views} ${unit}`;
    }
    $$('.stats-bar', barsWrap).forEach((b) => b.classList.toggle('is-selected', b === activeBtn));
  };

  daily.forEach((entry, idx) => {
    const pct = entry.views > 0 ? Math.max(6, Math.round((entry.views / maxViews) * 100)) : 2;
    const col = el('span', { class: 'stats-bar__col' });
    col.style.height = `${pct}%`;
    if (entry.views === 0) col.classList.add('is-zero');

    const unit = entry.views > 1 ? 'vues' : 'vue';
    const btn = el(
      'button',
      {
        type: 'button',
        class: 'stats-bar',
        role: 'listitem',
        'aria-label': `${formatLongDate(entry.date)} : ${entry.views} ${unit}`
      },
      [col]
    );
    btn.addEventListener('mouseenter', () => showDetail(entry, btn));
    btn.addEventListener('focus', () => showDetail(entry, btn));
    btn.addEventListener('click', () => showDetail(entry, btn));
    barsWrap.appendChild(btn);

    if (idx === daily.length - 1) showDetail(entry, btn);
  });

  const first = daily[0];
  const mid = daily[Math.floor(daily.length / 2)];
  const last = daily[daily.length - 1];
  const axis = el('div', { class: 'stats-axis', 'aria-hidden': 'true' }, [
    el('span', { text: formatShortDate(first.date) }),
    el('span', { text: formatShortDate(mid.date) }),
    el('span', { text: formatShortDate(last.date) })
  ]);

  chartEl.replaceChildren(barsWrap, axis);
}

export function createStatsController(onUnauthorized) {
  const periodBtns = $$('[data-stats-days]');
  const kpiToday = $('#statTodayViews');
  const kpiPeriod = $('#statPeriodViews');
  const kpiPeriodLabel = $('#statPeriodLabel');
  const kpiMobile = $('#statMobilePct');
  const kpiOrders = $('#statPaidOrders');
  const kpiRevenue = $('#statRevenueSub');
  const chartEl = $('#statsDailyChart');
  const detailEl = $('#statsDailyDetail');
  const artworksEl = $('#statsTopArtworks');
  const pagesEl = $('#statsTopPages');
  const sourcesEl = $('#statsSources');

  let activeDays = 30;

  const syncPeriodButtons = () => {
    periodBtns.forEach((btn) => {
      const isCurrent = Number(btn.dataset.statsDays) === activeDays;
      btn.classList.toggle('is-active', isCurrent);
      btn.setAttribute('aria-pressed', String(isCurrent));
    });
  };

  const load = async (days = activeDays) => {
    activeDays = days;
    syncPeriodButtons();
    if (kpiPeriodLabel) kpiPeriodLabel.textContent = `Vues (${activeDays} j)`;

    const res = await adminRequest(`/api/admin/stats?days=${activeDays}`);
    if (res.status === 401 || res.status === 403) {
      onUnauthorized();
      return;
    }
    if (!res.ok || !res.data) {
      if (chartEl) chartEl.replaceChildren(el('p', { class: 'stats-empty', text: res.error }));
      return;
    }

    const d = res.data;
    if (kpiToday) kpiToday.textContent = String(d.todayViews ?? 0);
    if (kpiPeriod) kpiPeriod.textContent = String(d.periodViews ?? 0);
    if (kpiMobile) {
      kpiMobile.textContent = d.periodViews > 0 ? `${d.mobilePct} %` : '—';
    }
    if (kpiOrders) kpiOrders.textContent = String(d.paidOrders ?? 0);
    if (kpiRevenue) {
      kpiRevenue.textContent =
        d.revenueCents > 0 ? `${eur(d.revenueCents / 100)} encaissés` : `Sur ${activeDays} jours`;
    }

    renderDailyChart(chartEl, detailEl, d.daily || []);
    renderRankedList(
      artworksEl,
      (d.topArtworks || []).map((a) => ({ label: a.title, value: a.views })),
      'Aucune consultation d’œuvre sur cette période.'
    );
    renderRankedList(
      pagesEl,
      (d.topPages || []).map((p) => ({ label: p.label, value: p.views })),
      'Aucune page consultée sur cette période.'
    );
    renderRankedList(
      sourcesEl,
      (d.sources || []).map((s) => ({
        label: SOURCE_LABELS[s.source] || s.source,
        value: s.views
      })),
      'Aucune provenance enregistrée sur cette période.'
    );
  };

  periodBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = Number(btn.dataset.statsDays) || 30;
      if (next !== activeDays) void load(next);
    });
  });

  return { load };
}
