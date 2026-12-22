import type { Config, Context } from "@netlify/functions";
import { jsonResponse, requireAdmin, supabaseRest, verifyCsrf } from "../lib/admin-auth.mts";

interface DailyViewRow {
  view_date: string;
  path: string;
  referrer_source: string;
  device_type: string;
  views: number;
}

interface OrderRow {
  status: string;
  total_cents: number;
}

interface ArtworkTitleRow {
  slug: string;
  title: string;
}

const ALLOWED_DAYS = new Set([7, 30, 90]);

const PAGE_LABELS: Record<string, string> = {
  "/": "Accueil",
  "/galerie.html": "Galerie",
  "/sur-mesure.html": "Création sur mesure",
  "/atelier.html": "L’Atelier",
  "/cgv.html": "CGV",
  "/mentions-legales.html": "Mentions légales",
  "/politique-confidentialite.html": "Confidentialité",
};

function parisTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
}

function buildDateWindow(todayIso: string, days: number): string[] {
  const [y, m, d] = todayIso.split("-").map(Number);
  const anchor = new Date(Date.UTC(y, m - 1, d));
  const dates: string[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const dt = new Date(anchor.getTime() - offset * 86_400_000);
    dates.push(dt.toISOString().slice(0, 10));
  }
  return dates;
}

function addCount(map: Map<string, number>, key: string, amount: number): void {
  map.set(key, (map.get(key) || 0) + amount);
}

function summarizeViews(
  rows: DailyViewRow[],
  dates: string[],
  todayIso: string,
  titleBySlug: Map<string, string>
) {
  const byDate = new Map<string, number>(dates.map((d) => [d, 0]));
  const bySource = new Map<string, number>();
  const byPage = new Map<string, number>();
  const byArtwork = new Map<string, number>();
  let periodViews = 0;
  let todayViews = 0;
  let mobileViews = 0;
  let desktopViews = 0;

  for (const row of rows) {
    const n = Number(row.views) || 0;
    if (n <= 0) continue;
    periodViews += n;
    if (row.view_date === todayIso) todayViews += n;
    if (byDate.has(row.view_date)) addCount(byDate, row.view_date, n);
    if (row.device_type === "mobile") mobileViews += n;
    else desktopViews += n;
    addCount(bySource, row.referrer_source, n);
    if (row.path.startsWith("/oeuvres/")) addCount(byArtwork, row.path.slice(9), n);
    else addCount(byPage, row.path, n);
  }

  const daily = dates.map((date) => ({ date, views: byDate.get(date) || 0 }));
  const sources = Array.from(bySource.entries())
    .map(([source, views]) => ({ source, views }))
    .sort((a, b) => b.views - a.views);
  const topArtworks = Array.from(byArtwork.entries())
    .map(([slug, views]) => ({
      slug,
      title: titleBySlug.get(slug) || slug,
      views,
    }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 8);
  const topPages = Array.from(byPage.entries())
    .map(([path, views]) => ({
      path,
      label: PAGE_LABELS[path] || path,
      views,
    }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 6);

  const mobilePct = periodViews > 0 ? Math.round((mobileViews / periodViews) * 100) : 0;

  return {
    todayViews,
    periodViews,
    mobilePct,
    devices: { mobile: mobileViews, desktop: desktopViews },
    daily,
    sources,
    topArtworks,
    topPages,
  };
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
  const todayIso = parisTodayIso();
  const dates = buildDateWindow(todayIso, days);
  const startDate = dates[0];

  const [viewsRes, ordersRes, artRes] = await Promise.all([
    supabaseRest(
      `page_views_daily?view_date=gte.${startDate}&select=view_date,path,referrer_source,device_type,views&limit=10000`,
      accessToken
    ),
    supabaseRest(
      `orders?created_at=gte.${startDate}T00:00:00Z&select=status,total_cents&limit=1000`,
      accessToken
    ),
    supabaseRest("artworks?select=slug,title&limit=200", accessToken),
  ]);

  if (!viewsRes.ok || !ordersRes.ok || !artRes.ok) {
    return jsonResponse({ error: "Impossible de charger les statistiques." }, 502, setCookieHeaders);
  }

  const [viewRows, orderRows, artRows] = (await Promise.all([
    viewsRes.json(),
    ordersRes.json(),
    artRes.json(),
  ])) as [DailyViewRow[], OrderRow[], ArtworkTitleRow[]];

  const titleBySlug = new Map(artRows.map((a) => [a.slug, a.title]));
  const stats = summarizeViews(viewRows, dates, todayIso, titleBySlug);

  const completedOrders = orderRows.filter(
    (o) => o.status === "paid" || o.status === "shipped"
  );
  const revenueCents = completedOrders.reduce((acc, o) => acc + (Number(o.total_cents) || 0), 0);

  return jsonResponse(
    {
      days,
      today: todayIso,
      ...stats,
      paidOrders: completedOrders.length,
      revenueCents,
    },
    200,
    setCookieHeaders
  );
};

export const config: Config = {
  path: "/api/admin/stats",
  method: "GET",
};
