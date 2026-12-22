import type { Config, Context } from "@netlify/functions";
import {
  getSupabaseConfig,
  jsonResponse,
  requireAdmin,
  supabaseRest,
  verifyCsrf,
} from "../lib/admin-auth.mts";
import { validateArtworkPayload, type ValidatedArtwork } from "../lib/admin-validators.mts";

function parseIdParam(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

async function parseValidatedBody(
  req: Request,
  supabaseUrl: string,
  cookies: string[]
): Promise<{ data: ValidatedArtwork; expectedUpdatedAt: string | null } | { errorResponse: Response }> {
  let raw: Record<string, unknown>;
  try {
    raw = (await req.json()) as Record<string, unknown>;
  } catch {
    return { errorResponse: jsonResponse({ error: "Données JSON invalides." }, 400, cookies) };
  }
  const parsed = validateArtworkPayload(raw, supabaseUrl);
  if ("error" in parsed) {
    return { errorResponse: jsonResponse({ error: parsed.error }, 400, cookies) };
  }
  const exp = typeof raw.expected_updated_at === "string" ? raw.expected_updated_at.trim() : "";
  return { data: parsed.data, expectedUpdatedAt: exp || null };
}

async function listArtworks(token: string, cookies: string[]): Promise<Response> {
  const res = await supabaseRest(
    "artworks?select=*,artwork_variants(*)&order=sort_order.asc,id.asc",
    token
  );
  if (!res.ok) return jsonResponse({ error: "Impossible de charger les œuvres." }, 502, cookies);
  const rows = await res.json();
  return jsonResponse({ artworks: rows }, 200, cookies);
}

async function createArtwork(
  req: Request,
  token: string,
  supabaseUrl: string,
  cookies: string[]
): Promise<Response> {
  const parsed = await parseValidatedBody(req, supabaseUrl, cookies);
  if ("errorResponse" in parsed) return parsed.errorResponse;

  const insertRes = await supabaseRest("artworks", token, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(parsed.data.artwork),
  });

  if (!insertRes.ok) {
    const status = insertRes.status === 409 ? 409 : 400;
    const msg = status === 409 ? "Une œuvre porte déjà cette adresse (slug)." : "Création impossible.";
    return jsonResponse({ error: msg }, status, cookies);
  }

  const createdList = (await insertRes.json()) as Array<{ id: number }>;
  const artworkId = createdList[0]?.id;
  if (!artworkId) return jsonResponse({ error: "Identifiant créé introuvable." }, 500, cookies);

  const variantsPayload = parsed.data.variants.map((v) => ({ ...v, artwork_id: artworkId }));
  const varRes = await supabaseRest("artwork_variants", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(variantsPayload),
  });

  if (!varRes.ok) {
    await supabaseRest(`artworks?id=eq.${artworkId}`, token, { method: "DELETE" }).catch(
      () => undefined
    );
    return jsonResponse({ error: "Erreur lors de l’enregistrement des formats ; création annulée." }, 502, cookies);
  }

  return jsonResponse({ id: artworkId, slug: parsed.data.artwork.slug }, 201, cookies);
}

async function updateArtwork(
  req: Request,
  id: number,
  token: string,
  supabaseUrl: string,
  cookies: string[]
): Promise<Response> {
  const parsed = await parseValidatedBody(req, supabaseUrl, cookies);
  if ("errorResponse" in parsed) return parsed.errorResponse;

  const filter = parsed.expectedUpdatedAt
    ? `artworks?id=eq.${id}&updated_at=eq.${encodeURIComponent(parsed.expectedUpdatedAt)}`
    : `artworks?id=eq.${id}`;

  const patchRes = await supabaseRest(filter, token, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(parsed.data.artwork),
  });

  if (!patchRes.ok) {
    const status = patchRes.status === 409 ? 409 : 400;
    const msg = status === 409 ? "Une autre œuvre utilise déjà ce slug." : "Mise à jour impossible.";
    console.error(JSON.stringify({ fn: "admin-artworks", event: "patch_failed", id, status: patchRes.status }));
    return jsonResponse({ error: msg }, status, cookies);
  }

  const updatedRows = (await patchRes.json()) as Array<{ id: number }>;
  if (!updatedRows.length) {
    if (parsed.expectedUpdatedAt) {
      const checkRes = await supabaseRest(`artworks?id=eq.${id}&select=id`, token);
      const exists = checkRes.ok && ((await checkRes.json()) as unknown[]).length > 0;
      if (exists) {
        return jsonResponse(
          {
            error:
              "La fiche ou le stock a changé depuis son ouverture (une vente vient peut-être d’avoir lieu). Rechargez la liste avant de modifier.",
          },
          409,
          cookies
        );
      }
    }
    return jsonResponse({ error: "Œuvre introuvable." }, 404, cookies);
  }

  const variantsPayload = parsed.data.variants.map((v) => ({ ...v, artwork_id: id }));
  const varRes = await supabaseRest("artwork_variants?on_conflict=artwork_id,format_code", token, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates",
    },
    body: JSON.stringify(variantsPayload),
  });

  if (!varRes.ok) {
    console.error(JSON.stringify({ fn: "admin-artworks", event: "variants_upsert_failed", id, status: varRes.status }));
    return jsonResponse({ error: "Erreur lors de la mise à jour des formats et stocks." }, 502, cookies);
  }

  return jsonResponse({ id, slug: parsed.data.artwork.slug, updated: true }, 200, cookies);
}

async function deleteArtwork(id: number, token: string, cookies: string[]): Promise<Response> {
  const res = await supabaseRest(`artworks?id=eq.${id}`, token, {
    method: "DELETE",
    headers: { Prefer: "return=representation" },
  });
  if (!res.ok) return jsonResponse({ error: "Suppression impossible." }, 502, cookies);
  const deletedRows = (await res.json()) as Array<{ id: number }>;
  if (!deletedRows.length) return jsonResponse({ error: "Œuvre introuvable." }, 404, cookies);
  return jsonResponse({ deleted: true }, 200, cookies);
}

export default async (req: Request, context: Context): Promise<Response> => {
  const csrfErr = verifyCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAdmin(req, context);
  if ("error" in auth) return auth.error;

  const cfg = getSupabaseConfig();
  if (!cfg) return jsonResponse({ error: "Service Supabase non configuré." }, 503);

  const { accessToken, setCookieHeaders } = auth.session;
  const id = parseIdParam(context.params.id);

  if (req.method === "GET") {
    return listArtworks(accessToken, setCookieHeaders);
  }
  if (req.method === "POST") {
    return createArtwork(req, accessToken, cfg.url, setCookieHeaders);
  }
  if (req.method === "PUT") {
    if (!id) return jsonResponse({ error: "Identifiant d’œuvre invalide." }, 400, setCookieHeaders);
    return updateArtwork(req, id, accessToken, cfg.url, setCookieHeaders);
  }
  if (req.method === "DELETE") {
    if (!id) return jsonResponse({ error: "Identifiant d’œuvre invalide." }, 400, setCookieHeaders);
    return deleteArtwork(id, accessToken, setCookieHeaders);
  }
  return jsonResponse({ error: "Méthode non autorisée." }, 405, setCookieHeaders);
};

export const config: Config = {
  path: ["/api/admin/artworks", "/api/admin/artworks/:id"],
  method: ["GET", "POST", "PUT", "DELETE"],
};
