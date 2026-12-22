import type { Config, Context } from "@netlify/functions";
import { getSupabaseConfig, jsonResponse } from "../lib/admin-auth.mts";
import {
  buildStripeSessionForm,
  computeServerShippingCents,
  frameAddForFormat,
  getFrameLabel,
  type CheckoutLineItem,
} from "../lib/stripe-utils.mts";

interface RawCartItem {
  id?: unknown;
  format?: unknown;
  frame?: unknown;
  qty?: unknown;
}

interface DbVariant {
  format_code: string;
  format_label: string;
  price_cents: number | null;
  stock_qty: number | null;
  is_active: boolean;
}

interface DbArtwork {
  slug: string;
  title: string;
  is_custom: boolean;
  stock_mode: "on_demand" | "limited";
  artwork_variants: DbVariant[];
}

interface DbSettings {
  shop_open: boolean;
  frame_add_a4_cents: number | null;
  frame_add_a3_cents: number | null;
  frame_add_50x70_cents: number | null;
  shipping_fee_cents: number | null;
  free_shipping_threshold_cents: number | null;
}

function validateOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  return origin === new URL(req.url).origin;
}

function normalizeRequestedLines(
  rawItems: RawCartItem[]
): { lines: Array<{ slug: string; fmtCode: string; frmCode: string; frameLabel: string; qty: number }> } | { error: string } {
  if (!rawItems.length || rawItems.length > 30) {
    return { error: "Votre panier est vide ou dépasse la limite autorisée." };
  }

  const merged = new Map<
    string,
    { slug: string; fmtCode: string; frmCode: string; frameLabel: string; qty: number }
  >();

  for (const entry of rawItems) {
    const slug = String(entry?.id || "").trim();
    const fmtCode = String(entry?.format || "").trim();
    const frmCode = String(entry?.frame || "none").trim();
    const qty = Number(entry?.qty);

    if (!Number.isInteger(qty) || qty < 1 || qty > 20) {
      return { error: "Quantité invalide dans le panier." };
    }

    const frameLabel = getFrameLabel(frmCode);
    if (!frameLabel) return { error: "Option d’encadrement invalide." };

    const key = `${slug}::${fmtCode}::${frmCode}`;
    const prev = merged.get(key);
    if (prev) {
      if (prev.qty + qty > 20) {
        return { error: "Quantité maximale dépassée pour un tirage (20 max)." };
      }
      prev.qty += qty;
    } else {
      merged.set(key, { slug, fmtCode, frmCode, frameLabel, qty });
    }
  }

  return { lines: Array.from(merged.values()) };
}

function checkVariantStock(
  art: DbArtwork,
  variant: DbVariant,
  totalVariantQty: number
): string | null {
  if (totalVariantQty > 20) {
    return `Quantité maximale dépassée pour « ${art.title} » (${variant.format_label}).`;
  }
  if (art.stock_mode !== "limited") return null;
  const available = typeof variant.stock_qty === "number" ? variant.stock_qty : 0;
  if (available >= totalVariantQty) return null;
  if (available === 0) return `« ${art.title} » (${variant.format_label}) est épuisé.`;
  return `Stock insuffisant pour « ${art.title} » (${available} restant(s)).`;
}

function resolveSingleLine(
  line: { slug: string; fmtCode: string; frmCode: string; frameLabel: string; qty: number },
  artMap: Map<string, DbArtwork>,
  settings: DbSettings,
  qtyByVariant: Map<string, number>
): { item: CheckoutLineItem; lineCents: number } | { error: string } {
  const art = artMap.get(line.slug);
  if (!art || art.is_custom) {
    return { error: `L’œuvre « ${line.slug} » n’est pas disponible au paiement direct.` };
  }

  const variant = (art.artwork_variants || []).find(
    (v) => v.format_code === line.fmtCode && v.is_active
  );
  if (!variant || typeof variant.price_cents !== "number") {
    return { error: `Le tarif de « ${art.title} » (${line.fmtCode}) n’est pas encore défini.` };
  }
  if (variant.price_cents < 50) {
    return {
      error: `Le tarif de « ${art.title} » (${variant.format_label}) est trop bas pour le paiement en ligne.`,
    };
  }

  const variantKey = `${art.slug}::${variant.format_code}`;
  const totalVariantQty = (qtyByVariant.get(variantKey) || 0) + line.qty;
  const stockError = checkVariantStock(art, variant, totalVariantQty);
  if (stockError) return { error: stockError };
  qtyByVariant.set(variantKey, totalVariantQty);

  let unitCents = variant.price_cents;
  if (line.frmCode !== "none") {
    const add = frameAddForFormat(settings, line.fmtCode);
    if (typeof add !== "number") {
      return { error: `Le tarif d’encadrement (${variant.format_label}) n’est pas encore activé.` };
    }
    unitCents += add;
  }

  return {
    lineCents: unitCents * line.qty,
    item: {
      slug: art.slug,
      title: art.title,
      format_code: variant.format_code,
      format_label: variant.format_label,
      frame_code: line.frmCode,
      frame_label: line.frameLabel,
      qty: line.qty,
      unit_price_cents: unitCents,
    },
  };
}

function resolveLineItems(
  rawItems: RawCartItem[],
  artMap: Map<string, DbArtwork>,
  settings: DbSettings
): { items: CheckoutLineItem[]; subtotalCents: number } | { error: string } {
  const normalized = normalizeRequestedLines(rawItems);
  if ("error" in normalized) return normalized;

  const items: CheckoutLineItem[] = [];
  const qtyByVariant = new Map<string, number>();
  let subtotalCents = 0;

  for (const line of normalized.lines) {
    const resolved = resolveSingleLine(line, artMap, settings, qtyByVariant);
    if ("error" in resolved) return resolved;
    subtotalCents += resolved.lineCents;
    items.push(resolved.item);
  }

  return { items, subtotalCents };
}

async function fetchCatalogAndSettings(
  cfg: { url: string; key: string }
): Promise<{ artworks: DbArtwork[]; settings: DbSettings | undefined } | { errorResponse: Response }> {
  const sbHeaders = { apikey: cfg.key, Accept: "application/json" };
  let artRes: Response;
  let setRes: Response;
  try {
    [artRes, setRes] = await Promise.all([
      fetch(
        `${cfg.url}/rest/v1/artworks?select=slug,title,is_custom,stock_mode,artwork_variants(format_code,format_label,price_cents,stock_qty,is_active)`,
        { headers: sbHeaders, signal: AbortSignal.timeout(10_000) }
      ),
      fetch(
        `${cfg.url}/rest/v1/shop_settings?select=shop_open,frame_add_a4_cents,frame_add_a3_cents,frame_add_50x70_cents,shipping_fee_cents,free_shipping_threshold_cents&limit=1`,
        { headers: sbHeaders, signal: AbortSignal.timeout(10_000) }
      ),
    ]);
  } catch (err) {
    console.error(
      JSON.stringify({
        fn: "checkout",
        event: "supabase_unreachable",
        detail: err instanceof Error ? err.message : "network_error",
      })
    );
    return {
      errorResponse: jsonResponse(
        {
          error:
            "La boutique ne parvient pas à vérifier les tarifs et stocks pour le moment. Réessayez dans quelques instants.",
        },
        503
      ),
    };
  }

  if (!artRes.ok || !setRes.ok) {
    console.error(
      JSON.stringify({
        fn: "checkout",
        event: "supabase_read_failed",
        artStatus: artRes.status,
        setStatus: setRes.status,
      })
    );
    return {
      errorResponse: jsonResponse(
        { error: "Impossible de vérifier les tarifs et stocks actuels. Réessayez dans quelques instants." },
        503
      ),
    };
  }

  try {
    const [artworks, settingsList] = (await Promise.all([
      artRes.json(),
      setRes.json(),
    ])) as [DbArtwork[], DbSettings[]];
    return { artworks, settings: settingsList[0] };
  } catch {
    console.error(JSON.stringify({ fn: "checkout", event: "supabase_invalid_json" }));
    return {
      errorResponse: jsonResponse(
        { error: "Réponse catalogue invalide. Réessayez dans un instant." },
        502
      ),
    };
  }
}

async function createStripeSession(
  stripeSecret: string,
  stripeForm: URLSearchParams
): Promise<Response> {
  let stripeRes: Response;
  try {
    stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeSecret}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: stripeForm.toString(),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        fn: "checkout",
        event: "stripe_unreachable",
        detail: err instanceof Error ? err.message : "network_error",
      })
    );
    return jsonResponse(
      { error: "Le service de paiement Stripe est momentanément injoignable. Réessayez dans un instant." },
      503
    );
  }

  if (!stripeRes.ok) {
    const errText = await stripeRes.text().catch(() => "");
    console.error(
      JSON.stringify({
        fn: "checkout",
        event: "stripe_session_failed",
        status: stripeRes.status,
        detail: errText.slice(0, 300),
      })
    );
    return jsonResponse({ error: "Impossible d’ouvrir la page de paiement Stripe." }, 502);
  }

  const session = (await stripeRes.json()) as { id?: string; url?: string };
  if (!session.url) {
    return jsonResponse({ error: "URL de paiement Stripe indisponible." }, 502);
  }

  return jsonResponse({ url: session.url, sessionId: session.id || null }, 200);
}

export default async (req: Request, _context: Context): Promise<Response> => {
  if (req.method !== "POST") return jsonResponse({ error: "Méthode non autorisée." }, 405);
  if (!validateOrigin(req)) return jsonResponse({ error: "Origine de requête invalide." }, 403);

  const stripeSecret = Netlify.env.get("STRIPE_SECRET_KEY");
  if (!stripeSecret) {
    return jsonResponse(
      { error: "Le paiement en ligne Stripe n’est pas encore activé sur la boutique." },
      503
    );
  }

  const cfg = getSupabaseConfig();
  if (!cfg) return jsonResponse({ error: "Service catalogue indisponible." }, 503);

  let body: { items?: unknown; cgvAccepted?: unknown };
  try {
    body = (await req.json()) as { items?: unknown; cgvAccepted?: unknown };
  } catch {
    return jsonResponse({ error: "Requête JSON invalide." }, 400);
  }

  if (body.cgvAccepted !== true) {
    return jsonResponse({ error: "Veuillez accepter les CGV avant de passer au paiement." }, 400);
  }
  if (!Array.isArray(body.items)) {
    return jsonResponse({ error: "Liste d’articles invalide." }, 400);
  }

  const db = await fetchCatalogAndSettings(cfg);
  if ("errorResponse" in db) return db.errorResponse;

  const { artworks: dbArtworks, settings } = db;
  if (!settings || settings.shop_open === false) {
    return jsonResponse({ error: "La boutique est momentanément en pause." }, 409);
  }

  const artMap = new Map(dbArtworks.map((a) => [a.slug, a]));
  const resolved = resolveLineItems(body.items as RawCartItem[], artMap, settings);
  if ("error" in resolved) return jsonResponse({ error: resolved.error }, 400);

  const shippingCalc = computeServerShippingCents(settings, resolved.subtotalCents);
  if ("error" in shippingCalc) return jsonResponse({ error: shippingCalc.error }, 409);

  const stripeForm = buildStripeSessionForm({
    origin: new URL(req.url).origin,
    items: resolved.items,
    shippingCents: shippingCalc.shippingCents,
    freeThresholdCents: settings.free_shipping_threshold_cents,
  });

  return createStripeSession(stripeSecret, stripeForm);
};

export const config: Config = {
  path: "/api/checkout",
  method: "POST",
  rateLimit: {
    action: "rate_limit",
    aggregateBy: "ip",
    windowSize: 60,
    windowLimit: 15,
  },
};
