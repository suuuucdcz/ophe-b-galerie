import type { Config, Context } from "@netlify/functions";
import { getSupabaseConfig } from "../lib/admin-auth.mts";

const STATIC_SLUGS = new Set([
  "summer-2026",
  "homard-toilettes",
  "coin-coin-queen",
  "halloween",
  "fete-la-musique",
  "fete-musique-vinyle",
  "boobs-gang",
  "coeur-artichaut",
  "leandre-naissance",
]);

const STATIC_PAGE_LASTMOD = "2026-12-22";

const FIXED_INFO_PAGES: Array<{ path: string; lastmod: string }> = [
  { path: "/sur-mesure.html", lastmod: STATIC_PAGE_LASTMOD },
  { path: "/atelier.html", lastmod: STATIC_PAGE_LASTMOD },
  { path: "/cgv.html", lastmod: STATIC_PAGE_LASTMOD },
  { path: "/mentions-legales.html", lastmod: STATIC_PAGE_LASTMOD },
  { path: "/politique-confidentialite.html", lastmod: STATIC_PAGE_LASTMOD },
];

function escapeXml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function isoDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

function maxIsoDate(dates: Array<string | null>): string {
  let best = STATIC_PAGE_LASTMOD;
  for (const d of dates) {
    if (d && d > best) best = d;
  }
  return best;
}

function renderUrlEntry(loc: string, lastmod: string | null): string {
  const lines = ["  <url>", `    <loc>${escapeXml(loc)}</loc>`];
  if (lastmod) lines.push(`    <lastmod>${lastmod}</lastmod>`);
  lines.push("  </url>");
  return lines.join("\n");
}

export default async (req: Request, _context: Context): Promise<Response> => {
  const origin = new URL(req.url).origin;
  const cfg = getSupabaseConfig();

  let artworkEntries: Array<{ loc: string; lastmod: string | null }> = [];
  let catalogLastmod = STATIC_PAGE_LASTMOD;

  if (cfg) {
    try {
      const sbHeaders = { apikey: cfg.key, Accept: "application/json" };
      const [artRes, setRes] = await Promise.all([
        fetch(`${cfg.url}/rest/v1/artworks?select=slug,updated_at&order=sort_order.asc,id.asc`, {
          headers: sbHeaders,
        }),
        fetch(`${cfg.url}/rest/v1/shop_settings?select=updated_at&limit=1`, {
          headers: sbHeaders,
        }),
      ]);

      const artDates: Array<string | null> = [];
      if (artRes.ok) {
        const rows = (await artRes.json()) as Array<{ slug: string; updated_at?: string }>;
        artworkEntries = rows
          .filter((r) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.slug))
          .map((r) => {
            const lm = isoDate(r.updated_at);
            artDates.push(lm);
            return {
              loc: STATIC_SLUGS.has(r.slug)
                ? `${origin}/oeuvres/${r.slug}.html`
                : `${origin}/oeuvres/${r.slug}`,
              lastmod: lm,
            };
          });
      }
      if (setRes.ok) {
        const setRows = (await setRes.json()) as Array<{ updated_at?: string }>;
        artDates.push(isoDate(setRows[0]?.updated_at));
      }
      catalogLastmod = maxIsoDate(artDates);
    } catch {
      /* fallback to static slugs below */
    }
  }

  if (!artworkEntries.length) {
    artworkEntries = Array.from(STATIC_SLUGS).map((slug) => ({
      loc: `${origin}/oeuvres/${slug}.html`,
      lastmod: STATIC_PAGE_LASTMOD,
    }));
  }

  const allUrls: Array<{ loc: string; lastmod: string | null }> = [
    { loc: `${origin}/`, lastmod: catalogLastmod },
    { loc: `${origin}/galerie.html`, lastmod: catalogLastmod },
    ...FIXED_INFO_PAGES.map((p) => ({ loc: `${origin}${p.path}`, lastmod: p.lastmod })),
    ...artworkEntries,
  ];

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...allUrls.map((u) => renderUrlEntry(u.loc, u.lastmod)),
    "</urlset>",
  ].join("\n");

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
};

export const config: Config = {
  path: "/sitemap.xml",
  method: "GET",
};
