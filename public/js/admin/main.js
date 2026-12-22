/* ==========================================================================
   Point d'entrée /admin — Session sécurisée, connexion & onglets Atelier
   ========================================================================== */

import { $, $$, showToast } from '../core/dom.js';
import { adminRequest } from './api.js';
import { createArtworksController } from './artworks-ui.js';
import { createOrdersController, createSettingsController } from './settings-ui.js';
import { createStatsController } from './stats-ui.js';

document.addEventListener('DOMContentLoaded', () => {
  const loginView = $('#loginView');
  const appView = $('#appView');
  const logoutBtn = $('#logoutBtn');
  const loginForm = $('#loginForm');
  const loginError = $('#loginError');
  const loginSubmitBtn = $('#loginSubmitBtn');
  const tabs = $$('[data-admin-tab]');
  const panels = {
    artworks: $('#panelArtworks'),
    settings: $('#panelSettings'),
    orders: $('#panelOrders'),
    stats: $('#panelStats')
  };

  const setLoginError = (msg) => {
    loginError.textContent = msg || '';
    loginError.classList.toggle('is-hidden', !msg);
  };

  const showLoggedOut = (notice = '') => {
    appView.classList.add('is-hidden');
    logoutBtn.classList.add('is-hidden');
    loginView.classList.remove('is-hidden');
    setLoginError(notice);
  };

  const artworksCtrl = createArtworksController(() => showLoggedOut('Votre session a expiré.'));
  const settingsCtrl = createSettingsController(() => showLoggedOut('Votre session a expiré.'));
  const ordersCtrl = createOrdersController(() => showLoggedOut('Votre session a expiré.'));
  const statsCtrl = createStatsController(() => showLoggedOut('Votre session a expiré.'));

  const switchTab = (tabId) => {
    tabs.forEach((btn) => {
      const active = btn.dataset.adminTab === tabId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    Object.entries(panels).forEach(([key, panel]) => {
      if (panel) panel.classList.toggle('is-hidden', key !== tabId);
    });
    if (tabId === 'artworks') void artworksCtrl.load();
    if (tabId === 'settings') void settingsCtrl.load();
    if (tabId === 'orders') void ordersCtrl.load();
    if (tabId === 'stats') void statsCtrl.load();
  };

  const showLoggedIn = async () => {
    setLoginError('');
    loginView.classList.add('is-hidden');
    appView.classList.remove('is-hidden');
    logoutBtn.classList.remove('is-hidden');
    await Promise.all([artworksCtrl.load(), settingsCtrl.load()]);
  };

  tabs.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.adminTab));
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    setLoginError('');
    const email = $('#loginEmail').value.trim();
    const password = $('#loginPassword').value;
    if (!email || !password) {
      setLoginError('Veuillez renseigner votre e-mail et votre mot de passe.');
      return;
    }

    loginSubmitBtn.disabled = true;
    loginSubmitBtn.textContent = 'Connexion…';
    const res = await adminRequest('/api/admin/login', {
      method: 'POST',
      body: { email, password }
    });
    loginSubmitBtn.disabled = false;
    loginSubmitBtn.textContent = 'Se connecter';

    if (!res.ok) {
      setLoginError(res.error);
      return;
    }
    $('#loginPassword').value = '';
    showToast('Connectée à l’espace Atelier');
    await showLoggedIn();
  });

  logoutBtn.addEventListener('click', async () => {
    await adminRequest('/api/admin/logout', { method: 'POST' });
    showLoggedOut('');
    showToast('Déconnectée');
  });

  void (async () => {
    const res = await adminRequest('/api/admin/session');
    if (res.ok && res.data?.authenticated) {
      await showLoggedIn();
    } else {
      showLoggedOut('');
    }
  })();
});
