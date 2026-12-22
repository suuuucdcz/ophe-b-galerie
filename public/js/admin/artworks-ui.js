/* ==========================================================================
   Module /admin — Contrôleur œuvres (liste, éditeur, upload photo & stocks)
   ========================================================================== */

import { $, $$, assetUrl, el, showToast } from '../core/dom.js';
import { adminRequest, slugify, uploadAdminImage } from './api.js';
import {
  buildArtworkRow,
  collectArtworkPayload,
  fillArtworkFields,
  readNaturalSize
} from './artwork-form-helpers.js';

function defaultImageState(art) {
  return {
    mainUrl: art ? art.image_url : '',
    mainW: art ? art.image_width : 900,
    mainH: art ? art.image_height : 1200,
    roomUrl: art?.room_image_url || '',
    roomW: art?.room_image_width || 1344,
    roomH: art?.room_image_height || 756
  };
}

export function createArtworksController(onUnauthorized) {
  const listView = $('#artworksListView');
  const editorView = $('#artworkEditorView');
  const listEl = $('#artworksList');
  const countMeta = $('#artworksCountMeta');
  const form = $('#artworkForm');
  const errorBox = $('#editorError');
  const heading = $('#editorHeading');
  const deleteBtn = $('#deleteArtworkBtn');
  const saveBtn = $('#saveArtworkBtn');

  const mainPreview = $('#mainImgPreview');
  const mainStatus = $('#mainImgStatus');
  const mainFile = $('#mainImgFile');
  const roomPreview = $('#roomImgPreview');
  const roomStatus = $('#roomImgStatus');
  const roomFile = $('#roomImgFile');
  const clearRoomBtn = $('#clearRoomImgBtn');

  const titleIn = $('#artTitle');
  const slugIn = $('#artSlug');
  const slugPreview = $('#slugPreview');
  const stockModeIn = $('#artStockMode');
  const outField = $('#outOfStockBehaviorField');
  const variantRows = $$('.admin-variant-row', form);

  let artworks = [];
  let editingId = null;
  let editingUpdatedAt = null;
  let slugTouched = false;
  let deleteArmed = false;
  let imageState = defaultImageState(null);

  const setError = (msg) => {
    errorBox.textContent = msg || '';
    errorBox.classList.toggle('is-hidden', !msg);
  };

  const toggleStockFields = () => {
    const isLimited = stockModeIn.value === 'limited';
    outField.classList.toggle('is-hidden', !isLimited);
    variantRows.forEach((row) => {
      const wrap = $('[data-v-stock-wrap]', row);
      if (wrap) wrap.classList.toggle('is-hidden', !isLimited);
    });
  };

  const syncImagePreviews = () => {
    const hasMain = Boolean(imageState.mainUrl);
    if (hasMain) mainPreview.src = assetUrl(imageState.mainUrl);
    mainPreview.classList.toggle('is-hidden', !hasMain);
    const hasRoom = Boolean(imageState.roomUrl);
    if (hasRoom) roomPreview.src = assetUrl(imageState.roomUrl);
    roomPreview.classList.toggle('is-hidden', !hasRoom);
    clearRoomBtn.classList.toggle('is-hidden', !hasRoom);
  };

  const showList = () => {
    editorView.classList.add('is-hidden');
    listView.classList.remove('is-hidden');
    deleteArmed = false;
    deleteBtn.textContent = 'Supprimer';
    setError('');
  };

  const openEditor = (art) => {
    editingId = art ? art.id : null;
    editingUpdatedAt = art ? art.updated_at || null : null;
    slugTouched = Boolean(art);
    deleteArmed = false;
    deleteBtn.textContent = 'Supprimer';
    deleteBtn.classList.toggle('is-hidden', !art);
    heading.textContent = art ? `MODIFIER · ${art.title}` : 'NOUVELLE ŒUVRE';
    setError('');

    fillArtworkFields(art, artworks.length, variantRows);
    imageState = defaultImageState(art);
    mainStatus.textContent = imageState.mainUrl
      ? 'Image prête. Cliquez pour la remplacer.'
      : 'JPG, PNG, WebP ou AVIF · 4 Mo max.';
    roomStatus.textContent = imageState.roomUrl
      ? 'Image en situation enregistrée.'
      : 'Pour l’onglet « En situation » sur la fiche.';
    syncImagePreviews();
    toggleStockFields();

    listView.classList.add('is-hidden');
    editorView.classList.remove('is-hidden');
    titleIn.focus();
  };

  const renderList = () => {
    const published = artworks.filter((a) => a.is_published).length;
    countMeta.textContent = `${artworks.length} œuvres (${published} en ligne)`;
    if (!artworks.length) {
      listEl.replaceChildren(el('p', { class: 'admin-empty', text: 'Aucune œuvre pour le moment.' }));
      return;
    }
    const frag = document.createDocumentFragment();
    artworks.forEach((art) => frag.appendChild(buildArtworkRow(art, openEditor)));
    listEl.replaceChildren(frag);
  };

  const load = async () => {
    const res = await adminRequest('/api/admin/artworks');
    if (res.status === 401 || res.status === 403) return onUnauthorized();
    if (!res.ok) {
      countMeta.textContent = res.error;
      return;
    }
    artworks = res.data.artworks || [];
    renderList();
  };

  const handleUpload = async (file, isRoom) => {
    const statusEl = isRoom ? roomStatus : mainStatus;
    statusEl.textContent = 'Envoi de l’image en cours…';
    setError('');
    const prefix = slugify(slugIn.value || titleIn.value || (isRoom ? 'situation' : 'oeuvre'));
    const res = await uploadAdminImage(file, isRoom ? `${prefix}-salon` : prefix);
    if (res.status === 401 || res.status === 403) return onUnauthorized();
    if (!res.ok) {
      statusEl.textContent = 'Échec de l’envoi.';
      setError(res.error);
      return;
    }
    const previewEl = isRoom ? roomPreview : mainPreview;
    if (isRoom) {
      imageState.roomUrl = res.data.url;
      roomStatus.textContent = 'Photo en situation envoyée.';
    } else {
      imageState.mainUrl = res.data.url;
      mainStatus.textContent = 'Photo principale envoyée.';
    }
    syncImagePreviews();
    readNaturalSize(previewEl, (w, h) => {
      if (isRoom) {
        imageState.roomW = w;
        imageState.roomH = h;
      } else {
        imageState.mainW = w;
        imageState.mainH = h;
      }
    });
    showToast('Image téléversée');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    if (!imageState.mainUrl) {
      setError('Veuillez choisir une photo principale pour cette œuvre.');
      return;
    }
    saveBtn.disabled = true;
    saveBtn.textContent = 'Enregistrement…';
    const url = editingId ? `/api/admin/artworks/${editingId}` : '/api/admin/artworks';
    const payload = collectArtworkPayload(imageState, variantRows);
    if (editingId && editingUpdatedAt) {
      payload.expected_updated_at = editingUpdatedAt;
    }
    const res = await adminRequest(url, {
      method: editingId ? 'PUT' : 'POST',
      body: payload
    });
    saveBtn.disabled = false;
    saveBtn.textContent = 'Enregistrer';
    if (res.status === 401 || res.status === 403) return onUnauthorized();
    if (!res.ok) return setError(res.error);
    showToast(editingId ? 'Œuvre mise à jour' : 'Nouvelle œuvre publiée');
    showList();
    await load();
  };

  const handleDelete = async () => {
    if (!editingId) return;
    if (!deleteArmed) {
      deleteArmed = true;
      deleteBtn.textContent = 'Confirmer la suppression ?';
      return;
    }
    deleteBtn.disabled = true;
    const res = await adminRequest(`/api/admin/artworks/${editingId}`, { method: 'DELETE' });
    deleteBtn.disabled = false;
    if (res.status === 401 || res.status === 403) return onUnauthorized();
    if (!res.ok) return setError(res.error);
    showToast('Œuvre supprimée');
    showList();
    await load();
  };

  $('#newArtworkBtn').addEventListener('click', () => openEditor(null));
  $('#cancelEditBtn').addEventListener('click', showList);
  $('#cancelEditFootBtn').addEventListener('click', showList);
  stockModeIn.addEventListener('change', toggleStockFields);
  titleIn.addEventListener('input', () => {
    if (slugTouched) return;
    slugIn.value = slugify(titleIn.value);
    slugPreview.textContent = slugIn.value || 'mon-oeuvre';
  });
  slugIn.addEventListener('input', () => {
    slugTouched = true;
    slugPreview.textContent = slugify(slugIn.value) || 'mon-oeuvre';
  });
  $('#pickMainImgBtn').addEventListener('click', () => mainFile.click());
  $('#pickRoomImgBtn').addEventListener('click', () => roomFile.click());
  clearRoomBtn.addEventListener('click', () => {
    imageState.roomUrl = '';
    roomStatus.textContent = 'Photo en situation retirée.';
    syncImagePreviews();
  });
  mainFile.addEventListener('change', () => {
    if (mainFile.files?.[0]) void handleUpload(mainFile.files[0], false);
    mainFile.value = '';
  });
  roomFile.addEventListener('change', () => {
    if (roomFile.files?.[0]) void handleUpload(roomFile.files[0], true);
    roomFile.value = '';
  });
  form.addEventListener('submit', (e) => void handleSave(e));
  deleteBtn.addEventListener('click', () => void handleDelete());

  return { load };
}
