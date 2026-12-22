/* ==========================================================================
   Module /admin — Réglages boutique & suivi des commandes
   ========================================================================== */

import { $, el, eur, showToast } from '../core/dom.js';
import { adminRequest, centsToInput } from './api.js';

const STATUS_LABELS = {
  pending: 'En attente',
  paid: 'Payée',
  shipped: 'Expédiée',
  cancelled: 'Annulée',
  refunded: 'Remboursée'
};

const FORMAT_LABELS = {
  a4: 'A4',
  a3: 'A3',
  '50x70': '50 × 70'
};

const FRAME_LABELS = {
  none: 'Sans cadre',
  oak: 'Chêne',
  walnut: 'Noyer',
  black: 'Noir'
};

function formatShippingAddress(addr) {
  if (!addr || typeof addr !== 'object') return '';
  const cityLine = [addr.postal_code, addr.city].filter(Boolean).join(' ');
  return [addr.line1, addr.line2, cityLine, addr.country].filter(Boolean).join(', ');
}

export function createSettingsController(onUnauthorized) {
  const form = $('#settingsForm');
  const errorBox = $('#settingsError');
  const saveBtn = $('#saveSettingsBtn');

  const setError = (msg) => {
    errorBox.textContent = msg || '';
    errorBox.classList.toggle('is-hidden', !msg);
  };

  const load = async () => {
    const res = await adminRequest('/api/admin/settings');
    if (res.status === 401 || res.status === 403) {
      onUnauthorized();
      return;
    }
    if (!res.ok || !res.data.settings) return;
    const s = res.data.settings;
    $('#setEmail').value = s.contact_email || '';
    $('#setLocation').value = s.location || '';
    $('#setShopOpen').checked = s.shop_open !== false;
    $('#setNotice').value = s.vacation_notice || '';
    $('#setFrameA4').value = centsToInput(s.frame_add_a4_cents);
    $('#setFrameA3').value = centsToInput(s.frame_add_a3_cents);
    $('#setFrame50x70').value = centsToInput(s.frame_add_50x70_cents);
    $('#setShipFee').value = centsToInput(s.shipping_fee_cents);
    $('#setShipFree').value = centsToInput(s.free_shipping_threshold_cents);
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    setError('');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Enregistrement…';

    const payload = {
      contact_email: $('#setEmail').value,
      location: $('#setLocation').value,
      shop_open: $('#setShopOpen').checked,
      vacation_notice: $('#setNotice').value,
      frame_add_a4_eur: $('#setFrameA4').value,
      frame_add_a3_eur: $('#setFrameA3').value,
      frame_add_50x70_eur: $('#setFrame50x70').value,
      shipping_fee_eur: $('#setShipFee').value,
      free_shipping_threshold_eur: $('#setShipFree').value
    };

    const res = await adminRequest('/api/admin/settings', { method: 'PUT', body: payload });
    saveBtn.disabled = false;
    saveBtn.textContent = 'Enregistrer les réglages';

    if (res.status === 401 || res.status === 403) {
      onUnauthorized();
      return;
    }
    if (!res.ok) {
      setError(res.error);
      return;
    }
    showToast('Réglages boutique enregistrés');
  });

  return { load };
}

export function createOrdersController(onUnauthorized) {
  const listEl = $('#ordersList');

  const updateStatus = async (orderId, nextStatus) => {
    const res = await adminRequest(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      body: { status: nextStatus }
    });
    if (res.status === 401 || res.status === 403) {
      onUnauthorized();
      return;
    }
    if (res.ok) {
      showToast(`Commande marquée : ${STATUS_LABELS[nextStatus] || nextStatus}`);
      await load();
    }
  };

  const load = async () => {
    const res = await adminRequest('/api/admin/orders');
    if (res.status === 401 || res.status === 403) {
      onUnauthorized();
      return;
    }
    if (!res.ok) {
      listEl.replaceChildren(el('p', { class: 'admin-empty', text: res.error }));
      return;
    }

    const orders = res.data.orders || [];
    if (!orders.length) {
      listEl.replaceChildren(
        el('p', {
          class: 'admin-empty',
          text: 'Aucune commande enregistrée pour le moment. Dès que Stripe Checkout sera activé, chaque vente apparaîtra ici automatiquement.'
        })
      );
      return;
    }

    const frag = document.createDocumentFragment();
    orders.forEach((order) => {
      const dateStr = new Date(order.created_at).toLocaleDateString('fr-FR');
      const itemsList = (order.order_items || []).map((it) => {
        const fmt = FORMAT_LABELS[it.format_code] || it.format_code;
        const frm = FRAME_LABELS[it.frame_code] || it.frame_code;
        return el('li', { text: `${it.quantity}× ${it.artwork_title} (${fmt} · ${frm})` });
      });
      const addressStr = formatShippingAddress(order.shipping_address);
      const notesText = String(order.notes || '').trim();
      const hasOversell = notesText.includes('ALERTE SURVENTE');
      const statusBadgeClass =
        order.status === 'refunded' || order.status === 'cancelled' || hasOversell
          ? 'admin-pill admin-pill--warn'
          : 'admin-pill admin-pill--live';

      const actions = [];
      if (order.status === 'paid') {
        const shipBtn = el('button', { type: 'button', class: 'admin-btn-sm', text: 'Marquer expédiée' });
        shipBtn.addEventListener('click', () => void updateStatus(order.id, 'shipped'));
        actions.push(shipBtn);
      }

      frag.appendChild(
        el('article', { class: 'admin-order-card' }, [
          el('div', { class: 'admin-order-head' }, [
            el('strong', { text: `Commande #${order.id} · ${order.customer_name || order.customer_email}` }),
            el('span', {
              class: statusBadgeClass,
              text: hasOversell ? 'Alerte stock' : STATUS_LABELS[order.status] || order.status
            })
          ]),
          el('p', {
            class: 'admin-hint',
            text: `${dateStr} · ${order.customer_email} · Total ${eur(order.total_cents / 100)}`
          }),
          addressStr ? el('p', { class: 'admin-hint', text: `Livraison : ${addressStr}` }) : null,
          notesText
            ? el('p', { class: hasOversell ? 'admin-alert' : 'admin-hint', text: notesText })
            : null,
          el('ul', { class: 'admin-order-items' }, itemsList),
          actions.length ? el('div', { class: 'admin-row__actions' }, actions) : null
        ])
      );
    });
    listEl.replaceChildren(frag);
  };

  return { load };
}
