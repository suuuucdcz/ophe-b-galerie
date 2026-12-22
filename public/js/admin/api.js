/* ==========================================================================
   Client API /api/admin/* (cookies HttpOnly, en-tête CSRF, upload sécurisé)
   ========================================================================== */

export async function adminRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'opheb-admin');
  headers.set('Accept', 'application/json');

  let body = options.body;
  if (body && !(body instanceof FormData) && typeof body !== 'string') {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(body);
  }

  const res = await fetch(path, {
    method: options.method || 'GET',
    credentials: 'same-origin',
    headers,
    body
  });

  if (res.status === 429) {
    return {
      ok: false,
      status: 429,
      error: 'Trop de tentatives. Patientez quelques minutes avant de réessayer.'
    };
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: data?.error || `Erreur serveur (HTTP ${res.status}).`
    };
  }

  return { ok: true, status: res.status, data };
}

const MAX_UPLOAD_EDGE = 2400;

function pickCleanMime(type) {
  if (type === 'image/png') return { mime: 'image/png', ext: 'png', quality: undefined };
  if (type === 'image/webp') return { mime: 'image/webp', ext: 'webp', quality: 0.92 };
  return { mime: 'image/jpeg', ext: 'jpg', quality: 0.92 };
}

/* Re-encode via canvas côté client : supprime 100 % des métadonnées EXIF / GPS avant envoi */
async function stripImageMetadata(file) {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') {
    return file;
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_UPLOAD_EDGE / Math.max(bitmap.width, bitmap.height, 1));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);

    const target = pickCleanMime(file.type);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, target.mime, target.quality));
    if (!blob) return file;
    return new File([blob], `clean.${target.ext}`, { type: target.mime });
  } finally {
    bitmap.close();
  }
}

export async function uploadAdminImage(file, slug) {
  let cleanFile = file;
  try {
    cleanFile = await stripImageMetadata(file);
  } catch {
    return {
      ok: false,
      status: 400,
      error: 'Impossible de lire cette image. Utilisez un fichier JPG, PNG, WebP ou AVIF valide.'
    };
  }
  const fd = new FormData();
  fd.append('file', cleanFile);
  fd.append('slug', slug || 'oeuvre');
  return adminRequest('/api/admin/upload', { method: 'POST', body: fd });
}

export function slugify(raw) {
  const cleaned = String(raw || '')
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-');
  let start = 0;
  let end = cleaned.length;
  while (start < end && cleaned[start] === '-') start += 1;
  while (end > start && cleaned[end - 1] === '-') end -= 1;
  return cleaned.slice(start, end).slice(0, 72);
}

export function centsToInput(cents) {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return '';
  return String(cents / 100);
}
