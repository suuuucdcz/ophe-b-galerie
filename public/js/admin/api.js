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

export async function uploadAdminImage(file, slug) {
  const fd = new FormData();
  fd.append('file', file);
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
