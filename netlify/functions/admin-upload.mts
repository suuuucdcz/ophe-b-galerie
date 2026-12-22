import type { Config, Context } from "@netlify/functions";
import {
  getSupabaseConfig,
  jsonResponse,
  requireAdmin,
  verifyCsrf,
} from "../lib/admin-auth.mts";
import { detectImageMagic, toSlug } from "../lib/admin-validators.mts";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export default async (req: Request, context: Context): Promise<Response> => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Méthode non autorisée." }, 405);
  }

  const csrfErr = verifyCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAdmin(req, context);
  if ("error" in auth) return auth.error;

  const cfg = getSupabaseConfig();
  if (!cfg) return jsonResponse({ error: "Service Supabase non configuré." }, 503);

  const { accessToken, setCookieHeaders } = auth.session;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return jsonResponse({ error: "Envoi multipart invalide." }, 400, setCookieHeaders);
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return jsonResponse({ error: "Aucun fichier image reçu." }, 400, setCookieHeaders);
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    return jsonResponse(
      { error: "L’image doit peser moins de 4 Mo." },
      400,
      setCookieHeaders
    );
  }

  const buffer = new Uint8Array(await file.arrayBuffer());
  if (buffer.byteLength <= 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
    return jsonResponse(
      { error: "L’image doit peser moins de 4 Mo." },
      400,
      setCookieHeaders
    );
  }
  const detected = detectImageMagic(buffer);
  if (!detected) {
    return jsonResponse(
      { error: "Format non accepté. Utilisez uniquement JPG, PNG, WebP ou AVIF." },
      400,
      setCookieHeaders
    );
  }

  const rawPrefix = toSlug(String(formData.get("slug") || "oeuvre")) || "oeuvre";
  const randomId = crypto.randomUUID().slice(0, 8);
  const objectPath = `${rawPrefix}-${Date.now()}-${randomId}.${detected.ext}`;

  const uploadRes = await fetch(
    `${cfg.url}/storage/v1/object/artworks/${objectPath}`,
    {
      method: "POST",
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": detected.mime,
        "x-upsert": "false",
      },
      body: buffer,
    }
  );

  if (!uploadRes.ok) {
    return jsonResponse(
      { error: "Impossible d’enregistrer l’image dans le stockage." },
      502,
      setCookieHeaders
    );
  }

  const publicUrl = `${cfg.url}/storage/v1/object/public/artworks/${objectPath}`;
  return jsonResponse({ url: publicUrl, path: objectPath }, 201, setCookieHeaders);
};

export const config: Config = {
  path: "/api/admin/upload",
  method: "POST",
  rateLimit: {
    action: "rate_limit",
    aggregateBy: "ip",
    windowSize: 300,
    windowLimit: 30,
  },
};
