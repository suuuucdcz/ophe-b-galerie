import type { Config, Context } from "@netlify/functions";
import { getSupabaseConfig } from "../lib/admin-auth.mts";

interface SeoVariant {
  price_cents: number | null;
  stock_qty: number | null;
  is_active: boolean;
}

interface SeoArtwork {
  slug: string;
  title: string;
  note: string;
  paper: string;
  is_custom: boolean;
  image_url: string;
  stock_mode: "on_demand" | "limited";
  has_available_stock: boolean;
  artwork_variants: SeoVariant[];
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const HTML_SECURITY_HEADERS: Record<string, string> = {
  "Content-Type": "text/html; charset=utf-8",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'self' https://fonts.bunny.net; font-src https://fonts.bunny.net; img-src 'self' https://zkqsokraeicxwomztrrv.supabase.co; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; upgrade-insecure-requests",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
};

function escapeHtml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function safeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replaceAll("<", "\\u003c");
}

function absoluteImage(origin: string, imageUrl: string): string {
  if (imageUrl.startsWith("https://")) return imageUrl;
  const clean = imageUrl.startsWith("/") ? imageUrl.slice(1) : imageUrl;
  return `${origin}/${clean}`;
}

function buildArtworkSchema(origin: string, art: SeoArtwork) {
  const canonical = `${origin}/oeuvres/${art.slug}`;
  const imgAbs = absoluteImage(origin, art.image_url);
  const desc = art.note
    ? `${art.note} ${art.paper}.`
    : `${art.title} · Tirage d’art signé par Ophé.B (Loire 42). ${art.paper}.`;

  const graph: Array<Record<string, unknown>> = [
    {
      "@type": "VisualArtwork",
      name: `${art.title} · Affiche Ophé.B`,
      description: desc,
      image: imgAbs,
      url: canonical,
      creator: { "@type": "Person", name: "Ophé.B" },
      artMedium: art.paper,
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Accueil", item: `${origin}/` },
        { "@type": "ListItem", position: 2, name: "Galerie", item: `${origin}/galerie.html` },
        { "@type": "ListItem", position: 3, name: art.title, item: canonical },
      ],
    },
  ];

  const priced = (art.artwork_variants || [])
    .filter((v) => v.is_active && typeof v.price_cents === "number" && v.price_cents >= 100)
    .map((v) => v.price_cents as number);

  if (!art.is_custom && priced.length > 0) {
    const inStock = art.stock_mode === "on_demand" || Boolean(art.has_available_stock);
    graph.push({
      "@type": "Product",
      name: `${art.title} · Tirage d’art signé`,
      description: desc,
      image: [imgAbs],
      brand: { "@type": "Brand", name: "Ophé.B" },
      offers: {
        "@type": "AggregateOffer",
        url: canonical,
        priceCurrency: "EUR",
        lowPrice: (Math.min(...priced) / 100).toFixed(2),
        highPrice: (Math.max(...priced) / 100).toFixed(2),
        offerCount: priced.length,
        availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      },
    });
  }

  return { "@context": "https://schema.org", "@graph": graph };
}

function injectHeadSeo(shellHtml: string, origin: string, art: SeoArtwork | null): string {
  const startMarker = "<!-- SSR_SEO_START -->";
  const endMarker = "<!-- SSR_SEO_END -->";
  const sIdx = shellHtml.indexOf(startMarker);
  const eIdx = shellHtml.indexOf(endMarker);
  if (sIdx < 0 || eIdx < 0 || eIdx <= sIdx) return shellHtml;

  let headBlock: string;
  if (!art) {
    headBlock = [
      startMarker,
      '  <meta name="robots" content="noindex, nofollow" />',
      "  <title>Œuvre introuvable · Ophé.B</title>",
      '  <meta name="description" content="Cette création n’est plus exposée en galerie." />',
      `  ${endMarker}`,
    ].join("\n");
  } else {
    const canonical = `${origin}/oeuvres/${art.slug}`;
    const imgAbs = absoluteImage(origin, art.image_url);
    const title = `${art.title} · Ophé.B · Galerie d’affiches`;
    const desc = art.note
      ? `${art.title} par Ophé.B : ${art.note} ${art.paper}.`
      : `${art.title} · Tirage d’art signé par Ophé.B (Loire 42). ${art.paper}.`;
    const ldJson = safeJsonLd(buildArtworkSchema(origin, art));

    headBlock = [
      startMarker,
      '  <meta name="robots" content="index, follow, max-image-preview:large" />',
      `  <title>${escapeHtml(title)}</title>`,
      `  <meta name="description" content="${escapeHtml(desc)}" />`,
      `  <link rel="canonical" href="${escapeHtml(canonical)}" />`,
      '  <meta property="og:type" content="product" />',
      '  <meta property="og:locale" content="fr_FR" />',
      `  <meta property="og:url" content="${escapeHtml(canonical)}" />`,
      `  <meta property="og:title" content="${escapeHtml(`${art.title} · Affiche signée Ophé.B`)}" />`,
      `  <meta property="og:description" content="${escapeHtml(desc)}" />`,
      `  <meta property="og:image" content="${escapeHtml(imgAbs)}" />`,
      '  <meta name="twitter:card" content="summary_large_image" />',
      `  <script type="application/ld+json">${ldJson}</script>`,
      `  ${endMarker}`,
    ].join("\n");
  }

  return `${shellHtml.slice(0, sIdx)}${headBlock}${shellHtml.slice(eIdx + endMarker.length)}`;
}

export default async (req: Request, context: Context): Promise<Response> => {
  const origin = new URL(req.url).origin;
  const slug = String(context.params.slug || "").trim().toLowerCase();

  const shellRes = await fetch(`${origin}/oeuvre.html`, {
    headers: { Accept: "text/html" },
  });
  if (!shellRes.ok) {
    return new Response("Page indisponible.", { status: 502, headers: HTML_SECURITY_HEADERS });
  }
  const shellHtml = await shellRes.text();

  const cfg = getSupabaseConfig();
  let art: SeoArtwork | null = null;
  if (cfg && SLUG_RE.test(slug)) {
    const res = await fetch(
      `${cfg.url}/rest/v1/artworks?slug=eq.${encodeURIComponent(slug)}&select=slug,title,note,paper,is_custom,image_url,stock_mode,has_available_stock,artwork_variants(price_cents,stock_qty,is_active)&limit=1`,
      { headers: { apikey: cfg.key, Accept: "application/json" } }
    ).catch(() => null);
    if (res?.ok) {
      const rows = (await res.json()) as SeoArtwork[];
      art = rows[0] || null;
    }
  }

  const html = injectHeadSeo(shellHtml, origin, art);
  const status = art ? 200 : 404;

  return new Response(html, {
    status,
    headers: {
      ...HTML_SECURITY_HEADERS,
      "Cache-Control": art
        ? "public, max-age=60, stale-while-revalidate=300"
        : "no-store",
      ...(art ? {} : { "X-Robots-Tag": "noindex, nofollow" }),
    },
  });
};

export const config: Config = {
  path: "/oeuvres/:slug",
  excludedPath: "/oeuvres/*.html",
  preferStatic: true,
  method: "GET",
};
