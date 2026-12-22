import type { Config, Context } from "@netlify/functions";
import { getSupabaseConfig } from "../lib/admin-auth.mts";

interface SeoVariant {
  price_cents: number | null;
  stock_qty: number | null;
  is_active: boolean;
}

interface SeoArtwork {
  slug: string;
  catalog_num: string;
  title: string;
  year: string;
  category_label: string;
  note: string;
  paper: string;
  is_custom: boolean;
  image_url: string;
  image_width: number;
  image_height: number;
  stock_mode: "on_demand" | "limited";
  has_available_stock: boolean;
  artwork_variants: SeoVariant[];
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function buildSecurityHeaders(supabaseOrigin: string): Record<string, string> {
  const imgSrc = supabaseOrigin ? `'self' ${supabaseOrigin}` : "'self'";
  return {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": `default-src 'none'; script-src 'self'; style-src 'self' https://fonts.bunny.net; font-src https://fonts.bunny.net; img-src ${imgSrc}; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; upgrade-insecure-requests`,
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
}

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

function relImage(imageUrl: string): string {
  if (imageUrl.startsWith("https://")) return imageUrl;
  const normalized = imageUrl.startsWith("/") ? imageUrl : `/${imageUrl}`;
  const sep = normalized.includes("?") ? "&" : "?";
  return `${normalized}${sep}v=20261222`;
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

function replaceBetween(html: string, startMarker: string, endMarker: string, block: string): string {
  const sIdx = html.indexOf(startMarker);
  const eIdx = html.indexOf(endMarker);
  if (sIdx < 0 || eIdx < 0 || eIdx <= sIdx) return html;
  return `${html.slice(0, sIdx)}${startMarker}\n${block}\n  ${endMarker}${html.slice(eIdx + endMarker.length)}`;
}

function renderArtworkHtml(shellHtml: string, origin: string, art: SeoArtwork | null): string {
  if (!art) {
    const notFoundHead = [
      '  <meta name="robots" content="noindex, nofollow" />',
      "  <title>Œuvre introuvable · Ophé.B</title>",
      '  <meta name="description" content="Cette création n’est plus exposée en galerie." />',
    ].join("\n");
    return replaceBetween(shellHtml, "<!-- SSR_SEO_START -->", "<!-- SSR_SEO_END -->", notFoundHead);
  }

  const canonical = `${origin}/oeuvres/${art.slug}`;
  const imgAbs = absoluteImage(origin, art.image_url);
  const imgSrc = relImage(art.image_url);
  const title = `${art.title} · Ophé.B · Galerie d’affiches`;
  const desc = art.note
    ? `${art.title} par Ophé.B : ${art.note} ${art.paper}.`
    : `${art.title} · Tirage d’art signé par Ophé.B (Loire 42). ${art.paper}.`;
  const ldJson = safeJsonLd(buildArtworkSchema(origin, art));

  const headBlock = [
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
  ].join("\n");

  const num = art.catalog_num || "01";
  let out = replaceBetween(shellHtml, "<!-- SSR_SEO_START -->", "<!-- SSR_SEO_END -->", headBlock);
  out = out.replace(
    '<span id="dynBreadcrumbCurrent">Chargement…</span>',
    `<span id="dynBreadcrumbCurrent">N° ${escapeHtml(num)} · ${escapeHtml(art.title)}</span>`
  );
  out = out.replace(
    '<img id="dynPrintImg" src="/assets/artworks/summer-2026.jpg" alt="Œuvre Ophé.B" width="736" height="1058" fetchpriority="high" />',
    `<img id="dynPrintImg" src="${escapeHtml(imgSrc)}" alt="Illustration ${escapeHtml(art.title)} signée Ophé.B" width="${art.image_width || 900}" height="${art.image_height || 1200}" fetchpriority="high" />`
  );
  out = out.replace(
    '<span class="catalog-code" id="dynCatalogCode">Galerie Ophé.B</span>',
    `<span class="catalog-code" id="dynCatalogCode">N° ${escapeHtml(num)} · ${escapeHtml(art.category_label)} · ${escapeHtml(art.year)}</span>`
  );
  out = out.replace(
    '<h1 class="display-title artwork-buy__title" id="dynArtworkTitle">Chargement…</h1>',
    `<h1 class="display-title artwork-buy__title" id="dynArtworkTitle">${escapeHtml(art.title)}</h1>`
  );
  out = out.replace(
    '<p class="artwork-buy__note" id="dynArtworkNote"></p>',
    `<p class="artwork-buy__note" id="dynArtworkNote">${escapeHtml(art.note)}</p>`
  );
  return out;
}

export default async (req: Request, context: Context): Promise<Response> => {
  const reqUrl = new URL(req.url);
  const origin = reqUrl.origin;
  const rawSlug = String(context.params.slug || "").trim().toLowerCase();

  // Permanent 301 redirect from legacy /oeuvres/<slug>.html to clean canonical /oeuvres/<slug>
  if (rawSlug.endsWith(".html")) {
    const cleanSlug = rawSlug.slice(0, -5);
    if (SLUG_RE.test(cleanSlug)) {
      return new Response(null, {
        status: 301,
        headers: {
          Location: `${origin}/oeuvres/${cleanSlug}`,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }
  }

  const cfg = getSupabaseConfig();
  const supabaseOrigin = cfg ? new URL(cfg.url).origin : "";
  const headers = buildSecurityHeaders(supabaseOrigin);

  const shellRes = await fetch(`${origin}/oeuvre.html`, { headers: { Accept: "text/html" } });
  if (!shellRes.ok) {
    console.error(JSON.stringify({ fn: "artwork-seo", event: "shell_fetch_failed", status: shellRes.status }));
    return new Response("Service momentanément indisponible.", {
      status: 503,
      headers: { ...headers, "Retry-After": "60", "Cache-Control": "no-store" },
    });
  }
  const shellHtml = await shellRes.text();

  if (!SLUG_RE.test(rawSlug)) {
    return new Response(renderArtworkHtml(shellHtml, origin, null), {
      status: 404,
      headers: { ...headers, "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
    });
  }

  if (!cfg) {
    console.error(JSON.stringify({ fn: "artwork-seo", event: "supabase_unconfigured", slug: rawSlug }));
    return new Response("Service catalogue momentanément indisponible.", {
      status: 503,
      headers: { ...headers, "Retry-After": "60", "Cache-Control": "no-store" },
    });
  }

  const dbRes = await fetch(
    `${cfg.url}/rest/v1/artworks?slug=eq.${encodeURIComponent(rawSlug)}&select=slug,catalog_num,title,year,category_label,note,paper,is_custom,image_url,image_width,image_height,stock_mode,has_available_stock,artwork_variants(price_cents,stock_qty,is_active)&limit=1`,
    { headers: { apikey: cfg.key, Accept: "application/json" } }
  ).catch(() => null);

  // Critical SEO safeguard: on DB outage, return 503 Retry-After (NEVER 404 + noindex!)
  if (!dbRes || !dbRes.ok) {
    console.error(
      JSON.stringify({
        fn: "artwork-seo",
        event: "supabase_query_failed",
        slug: rawSlug,
        status: dbRes?.status ?? 0,
      })
    );
    return new Response("La galerie se recharge, merci de réessayer dans un instant.", {
      status: 503,
      headers: { ...headers, "Retry-After": "60", "Cache-Control": "no-store" },
    });
  }

  const rows = (await dbRes.json()) as SeoArtwork[];
  const art = rows[0] || null;
  const html = renderArtworkHtml(shellHtml, origin, art);

  return new Response(html, {
    status: art ? 200 : 404,
    headers: {
      ...headers,
      "Cache-Control": art ? "public, max-age=60, stale-while-revalidate=300" : "no-store",
      ...(art ? {} : { "X-Robots-Tag": "noindex, nofollow" }),
    },
  });
};

export const config: Config = {
  path: "/oeuvres/:slug",
  method: "GET",
};
