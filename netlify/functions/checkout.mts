import type { Config, Context } from "@netlify/functions";
import { getSupabaseConfig, jsonResponse } from "../lib/admin-auth.mts";
import {
  buildStripeSessionForm,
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

function resolveLineItems(
  rawItems: RawCartItem[],
  artMap: Map<string, DbArtwork>,
  settings: DbSettings
): { items: CheckoutLineItem[]; subtotalCents: number } | { error: string } {
  if (!rawItems.length || rawItems.length > 30) {
    return { error: "Votre panier est vide ou dépasse la limite autorisée." };
  }

  const items: CheckoutLineItem[] = [];
  let subtotalCents = 0;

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

    const art = artMap.get(slug);
    if (!art || art.is_custom) {
      return { error: `L’œuvre « ${slug} » n’est pas disponible au paiement direct.` };
    }

    const variant = (art.artwork_variants || []).find(
      (v) => v.format_code === fmtCode && v.is_active
    );
    if (!variant || typeof variant.price_cents !== "number") {
      return { error: `Le tarif de « ${art.title} » (${fmtCode}) n’est pas encore défini.` };
    }

    if (art.stock_mode === "limited") {
      const available = typeof variant.stock_qty === "number" ? variant.stock_qty : 0;
      if (available < qty) {
        return {
          error:
            available === 0
              ? `« ${art.title} » (${variant.format_label}) est épuisé.`
              : `Stock insuffisant pour « ${art.title} » (${available} restant(s)).`,
        };
      }
    }

    let unitCents = variant.price_cents;
    if (frmCode !== "none") {
      const add = frameAddForFormat(settings, fmtCode);
      if (typeof add !== "number") {
        return { error: `Le tarif d’encadrement (${variant.format_label}) n’est pas encore activé.` };
      }
      unitCents += add;
    }

    subtotalCents += unitCents * qty;
    items.push({
      slug: art.slug,
      title: art.title,
      format_code: variant.format_code,
      format_label: variant.format_label,
      frame_code: frmCode,
      frame_label: frameLabel,
      qty,
      unit_price_cents: unitCents,
    });
  }

  return { items, subtotalCents };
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

  const sbHeaders = { apikey: cfg.key, Accept: "application/json" };
  const [artRes, setRes] = await Promise.all([
    fetch(
      `${cfg.url}/rest/v1/artworks?select=slug,title,is_custom,stock_mode,artwork_variants(format_code,format_label,price_cents,stock_qty,is_active)`,
      { headers: sbHeaders }
    ),
    fetch(
      `${cfg.url}/rest/v1/shop_settings?select=shop_open,frame_add_a4_cents,frame_add_a3_cents,frame_add_50x70_cents,shipping_fee_cents,free_shipping_threshold_cents&limit=1`,
      { headers: sbHeaders }
    ),
  ]);

  if (!artRes.ok || !setRes.ok) {
    return jsonResponse({ error: "Impossible de vérifier les tarifs actuels." }, 502);
  }

  const [dbArtworks, dbSettingsList] = (await Promise.all([
    artRes.json(),
    setRes.json(),
  ])) as [DbArtwork[], DbSettings[]];

  const settings = dbSettingsList[0];
  if (!settings || settings.shop_open === false) {
    return jsonResponse({ error: "La boutique est momentanément en pause." }, 409);
  }

  const artMap = new Map(dbArtworks.map((a) => [a.slug, a]));
  const resolved = resolveLineItems(body.items as RawCartItem[], artMap, settings);
  if ("error" in resolved) return jsonResponse({ error: resolved.error }, 400);

  let shippingCents = settings.shipping_fee_cents ?? 0;
  if (
    typeof settings.free_shipping_threshold_cents === "number" &&
    resolved.subtotalCents >= settings.free_shipping_threshold_cents
  ) {
    shippingCents = 0;
  }

  const origin = new URL(req.url).origin;
  const stripeForm = buildStripeSessionForm({
    origin,
    items: resolved.items,
    shippingCents,
    freeThresholdCents: settings.free_shipping_threshold_cents,
  });

  const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${stripeSecret}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: stripeForm.toString(),
  });

  if (!stripeRes.ok) {
    return jsonResponse({ error: "Impossible d’ouvrir la page de paiement Stripe." }, 502);
  }

  const session = (await stripeRes.json()) as { id?: string; url?: string };
  if (!session.url) {
    return jsonResponse({ error: "URL de paiement Stripe indisponible." }, 502);
  }

  return jsonResponse({ url: session.url, sessionId: session.id || null }, 200);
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
