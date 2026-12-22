import type { Config, Context } from "@netlify/functions";
import { jsonResponse, requireAdmin, supabaseRest, verifyCsrf } from "../lib/admin-auth.mts";

const ALLOWED_DAYS = new Set([7, 30, 90]);

const PAGE_LABELS: Record<string, string> = {
  "/": "Accueil",
  "/galerie.html": "Affiches",
  "/sur-mesure.html": "Personnalisé",
  "/graphisme.html": "Graphisme",
  "/atelier.html": "À propos",
  "/cgv.html": "CGV",
  "/mentions-legales.html": "Mentions légales",
  "/politique-confidentialite.html": "Confidentialité",
};

interface RawStatsPayload {
  days: number;
  today: string;
  todayViews: number;
  periodViews: number;
  mobilePct: number;
  devices: { mobile: number; desktop: number };
  daily: Array<{ date: string; views: number }>;
  sources: Array<{ source: string; views: number }>;
  topArtworks: Array<{ slug: string; title: string; views: number }>;
  topPages: Array<{ path: string; views: number }>;
  paidOrders: number;
  revenueCents: number;
}

export default async (req: Request, context: Context): Promise<Response> => {
  if (req.method !== "GET") return jsonResponse({ error: "Méthode non autorisée." }, 405);

  const csrfErr = verifyCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAdmin(req, context);
  if ("error" in auth) return auth.error;

  const { accessToken, setCookieHeaders } = auth.session;
  const rawDays = Number(new URL(req.url).searchParams.get("days") || 30);
  const days = ALLOWED_DAYS.has(rawDays) ? rawDays : 30;

  const rpcRes = await supabaseRest("rpc/get_admin_stats", accessToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ p_days: days }),
  });

  if (!rpcRes.ok) {
    console.error(JSON.stringify({ fn: "admin-stats", event: "rpc_failed", status: rpcRes.status }));
    return jsonResponse({ error: "Impossible de charger les statistiques." }, 502, setCookieHeaders);
  }

  const data = (await rpcRes.json()) as RawStatsPayload;
  const topPages = (data.topPages || []).map((p) => ({
    ...p,
    label: PAGE_LABELS[p.path] || p.path,
  }));

  return jsonResponse({ ...data, topPages }, 200, setCookieHeaders);
};

export const config: Config = {
  path: "/api/admin/stats",
  method: "GET",
};
