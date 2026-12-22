import type { Config, Context } from "@netlify/functions";
import { jsonResponse, requireAdmin, supabaseRest, verifyCsrf } from "../lib/admin-auth.mts";

const ALLOWED_STATUSES = new Set(["paid", "shipped", "cancelled", "refunded"]);

export default async (req: Request, context: Context): Promise<Response> => {
  const csrfErr = verifyCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAdmin(req, context);
  if ("error" in auth) return auth.error;

  const { accessToken, setCookieHeaders } = auth.session;

  if (req.method === "GET") {
    const res = await supabaseRest(
      "orders?select=*,order_items(*)&order=created_at.desc&limit=50",
      accessToken
    );
    if (!res.ok) {
      return jsonResponse({ error: "Impossible de charger les commandes." }, 502, setCookieHeaders);
    }
    const orders = await res.json();
    return jsonResponse({ orders }, 200, setCookieHeaders);
  }

  if (req.method === "PATCH") {
    const idRaw = context.params.id;
    if (!idRaw || !/^\d+$/.test(idRaw)) {
      return jsonResponse({ error: "Identifiant de commande invalide." }, 400, setCookieHeaders);
    }

    let body: { status?: unknown };
    try {
      body = (await req.json()) as { status?: unknown };
    } catch {
      return jsonResponse({ error: "JSON invalide." }, 400, setCookieHeaders);
    }

    const status = String(body.status || "");
    if (!ALLOWED_STATUSES.has(status)) {
      return jsonResponse({ error: "Statut de commande invalide." }, 400, setCookieHeaders);
    }

    const res = await supabaseRest(`orders?id=eq.${idRaw}`, accessToken, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({ status }),
    });

    if (!res.ok) {
      return jsonResponse({ error: "Mise à jour impossible." }, 502, setCookieHeaders);
    }
    const updatedRows = (await res.json()) as Array<{ id: number }>;
    if (!updatedRows.length) {
      return jsonResponse({ error: "Commande introuvable." }, 404, setCookieHeaders);
    }
    return jsonResponse({ updated: true, status }, 200, setCookieHeaders);
  }

  return jsonResponse({ error: "Méthode non autorisée." }, 405, setCookieHeaders);
};

export const config: Config = {
  path: ["/api/admin/orders", "/api/admin/orders/:id"],
  method: ["GET", "PATCH"],
};
