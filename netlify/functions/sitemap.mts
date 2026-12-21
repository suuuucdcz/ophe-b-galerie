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

const STATIC_PAGES: Array<{ path: string; priority: string }> = [
  { path: "/", priority: "1.0" },
  { path: "/galerie.html", priority: "0.9" },
  { path: "/sur-mesure.html", priority: "0.8" },
  { path: "/atelier.html", priority: "0.8" },
  { path: "/cgv.html", priority: "0.4" },
  { path: "/mentions-legales.html", priority: "0.3" },
  { path: "/politique-confidentialite.html", priority: "0.3" },
];

function escapeXml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function isoDate(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? fallback : d.toISOString().slice(0, 10);
}

export default async (req: Request, _context: Context): Promise<Response> => {
  const origin = new URL(req.url).origin;
  const today = new Date().toISOString().slice(0, 10);
  const cfg = getSupabaseConfig();

  let artworkEntries: Array<{ loc: string; lastmod: string; priority: string }> = [];

  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/artworks?select=slug,updated_at&order=sort_order.asc,id.asc`,
        { headers: { apikey: cfg.key, Accept: "application/json" } }
      );
      if (res.ok) {
        const rows = (await res.json()) as Array<{ slug: string; updated_at?: string }>;
        artworkEntries = rows
          .filter((r) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.slug))
          .map((r) => ({
            loc: STATIC_SLUGS.has(r.slug)
              ? `${origin}/oeuvres/${r.slug}.html`
              : `${origin}/oeuvres/${r.slug}`,
            lastmod: isoDate(r.updated_at, today),
            priority: "0.8",
          }));
      }
    } catch {
      /* fallback to static slugs below */
    }
  }

  if (!artworkEntries.length) {
    artworkEntries = Array.from(STATIC_SLUGS).map((slug) => ({
      loc: `${origin}/oeuvres/${slug}.html`,
      lastmod: today,
      priority: "0.8",
    }));
  }

  const allUrls = [
    ...STATIC_PAGES.map((p) => ({
      loc: `${origin}${p.path}`,
      lastmod: today,
      priority: p.priority,
    })),
    ...artworkEntries,
  ];

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...allUrls.map(
      (u) =>
        `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <priority>${u.priority}</priority>\n  </url>`
    ),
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
