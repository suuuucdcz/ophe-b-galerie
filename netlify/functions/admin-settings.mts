import type { Config, Context } from "@netlify/functions";
import { jsonResponse, requireAdmin, supabaseRest, verifyCsrf } from "../lib/admin-auth.mts";
import { validateSettingsPayload } from "../lib/admin-validators.mts";

export default async (req: Request, context: Context): Promise<Response> => {
  const csrfErr = verifyCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAdmin(req, context);
  if ("error" in auth) return auth.error;

  const { accessToken, setCookieHeaders } = auth.session;

  if (req.method === "GET") {
    const res = await supabaseRest("shop_settings?id=eq.1&limit=1", accessToken);
    if (!res.ok) {
      return jsonResponse({ error: "Impossible de lire les réglages." }, 502, setCookieHeaders);
    }
    const rows = (await res.json()) as unknown[];
    return jsonResponse({ settings: rows[0] || null }, 200, setCookieHeaders);
  }

  if (req.method === "PUT") {
    let raw: Record<string, unknown>;
    try {
      raw = (await req.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: "Données JSON invalides." }, 400, setCookieHeaders);
    }

    const parsed = validateSettingsPayload(raw);
    if ("error" in parsed) {
      return jsonResponse({ error: parsed.error }, 400, setCookieHeaders);
    }

    const res = await supabaseRest("shop_settings?id=eq.1", accessToken, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(parsed.data),
    });

    if (!res.ok) {
      return jsonResponse({ error: "Impossible d’enregistrer les réglages." }, 502, setCookieHeaders);
    }

    const rows = (await res.json()) as unknown[];
    return jsonResponse({ settings: rows[0] || null }, 200, setCookieHeaders);
  }

  return jsonResponse({ error: "Méthode non autorisée." }, 405, setCookieHeaders);
};

export const config: Config = {
  path: "/api/admin/settings",
  method: ["GET", "PUT"],
};
