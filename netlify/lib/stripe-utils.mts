import { createHmac, timingSafeEqual } from "node:crypto";

export interface CheckoutLineItem {
  slug: string;
  title: string;
  format_code: string;
  format_label: string;
  frame_code: string;
  frame_label: string;
  qty: number;
  unit_price_cents: number;
}

const FRAME_LABELS: Record<string, string> = {
  none: "Sans cadre",
  oak: "Cadre chêne naturel",
  walnut: "Cadre noyer foncé",
  black: "Cadre noir mat",
};

export function getFrameLabel(frameCode: string): string | null {
  return Object.hasOwn(FRAME_LABELS, frameCode) ? FRAME_LABELS[frameCode] : null;
}

export function frameAddForFormat(
  settings: {
    frame_add_a4_cents: number | null;
    frame_add_a3_cents: number | null;
    frame_add_50x70_cents: number | null;
  } | null,
  formatCode: string
): number | null {
  if (!settings) return null;
  if (formatCode === "a4") return settings.frame_add_a4_cents;
  if (formatCode === "a3") return settings.frame_add_a3_cents;
  if (formatCode === "50x70") return settings.frame_add_50x70_cents;
  return null;
}

export function computeServerShippingCents(
  settings: {
    shipping_fee_cents: number | null;
    free_shipping_threshold_cents: number | null;
  },
  subtotalCents: number
): { shippingCents: number } | { error: string } {
  if (typeof settings.shipping_fee_cents !== "number" || settings.shipping_fee_cents < 0) {
    return {
      error:
        "Les frais de livraison ne sont pas encore configurés (renseignez un tarif ou 0 € dans l’espace Atelier).",
    };
  }
  const threshold = settings.free_shipping_threshold_cents;
  if (typeof threshold === "number" && threshold > 0 && subtotalCents >= threshold) {
    return { shippingCents: 0 };
  }
  return { shippingCents: settings.shipping_fee_cents };
}

export function buildStripeSessionForm(params: {
  origin: string;
  items: CheckoutLineItem[];
  shippingCents: number;
  freeThresholdCents: number | null;
}): URLSearchParams {
  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set("locale", "fr");
  form.set("currency", "eur");
  form.set("expires_at", String(Math.floor(Date.now() / 1000) + 1800));
  form.set("success_url", `${params.origin}/commande-confirmee.html?session_id={CHECKOUT_SESSION_ID}`);
  form.set("cancel_url", `${params.origin}/galerie.html`);
  form.set("billing_address_collection", "required");

  const countries = ["FR", "BE", "CH", "LU", "MC"];
  countries.forEach((code, idx) => {
    form.set(`shipping_address_collection[allowed_countries][${idx}]`, code);
  });

  form.set(
    "custom_text[submit][message]",
    "Paiement sécurisé Stripe. En validant, vous confirmez l’acceptation des CGV Ophé.B."
  );

  params.items.forEach((item, idx) => {
    form.set(`line_items[${idx}][quantity]`, String(item.qty));
    form.set(`line_items[${idx}][price_data][currency]`, "eur");
    form.set(`line_items[${idx}][price_data][unit_amount]`, String(item.unit_price_cents));
    form.set(`line_items[${idx}][price_data][product_data][name]`, item.title);
    form.set(
      `line_items[${idx}][price_data][product_data][description]`,
      `Format ${item.format_label} · ${item.frame_label}`
    );
  });

  const shippingLabel =
    params.shippingCents === 0 ? "Livraison offerte (emballage renforcé)" : "Livraison suivie (emballage renforcé)";
  form.set("shipping_options[0][shipping_rate_data][type]", "fixed_amount");
  form.set("shipping_options[0][shipping_rate_data][display_name]", shippingLabel);
  form.set("shipping_options[0][shipping_rate_data][fixed_amount][currency]", "eur");
  form.set("shipping_options[0][shipping_rate_data][fixed_amount][amount]", String(params.shippingCents));

  // Chunk compact line items in Stripe metadata (each metadata value max 500 chars)
  const compact = params.items.map((it) => ({
    s: it.slug,
    t: it.title.slice(0, 60),
    f: it.format_code,
    fr: it.frame_code,
    q: it.qty,
    u: it.unit_price_cents,
  }));
  const serialized = JSON.stringify(compact);
  const chunkSize = 480;
  const chunkCount = Math.ceil(serialized.length / chunkSize);
  form.set("metadata[items_chunks]", String(chunkCount));
  for (let i = 0; i < chunkCount; i += 1) {
    form.set(`metadata[items_${i}]`, serialized.slice(i * chunkSize, (i + 1) * chunkSize));
  }

  return form;
}

export function parseMetadataItems(metadata: Record<string, string> | undefined): Array<{
  slug: string;
  title: string;
  format_code: string;
  frame_code: string;
  qty: number;
  unit_price_cents: number;
}> {
  if (!metadata) return [];
  const count = Number(metadata.items_chunks || 0);
  if (!Number.isInteger(count) || count < 1 || count > 20) return [];
  let joined = "";
  for (let i = 0; i < count; i += 1) {
    joined += metadata[`items_${i}`] || "";
  }
  try {
    const parsed = JSON.parse(joined) as Array<Record<string, unknown>>;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((row) => ({
      slug: String(row.s || ""),
      title: String(row.t || ""),
      format_code: String(row.f || "a4"),
      frame_code: String(row.fr || "none"),
      qty: Math.max(1, Number(row.q || 1)),
      unit_price_cents: Math.max(0, Number(row.u || 0)),
    }));
  } catch {
    return [];
  }
}

export function verifyStripeSignature(
  rawBody: string,
  sigHeader: string,
  secret: string,
  toleranceSeconds = 300
): boolean {
  if (!sigHeader || !secret) return false;
  let timestamp = "";
  const signatures: string[] = [];

  for (const part of sigHeader.split(",")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key === "t") timestamp = val;
    if (key === "v1" && /^[0-9a-f]{64}$/i.test(val)) signatures.push(val);
  }

  if (!/^\d{9,12}$/.test(timestamp) || !signatures.length) return false;
  const tsNum = Number(timestamp);
  if (!Number.isSafeInteger(tsNum)) return false;

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > toleranceSeconds) return false;

  const expectedHex = createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  return signatures.some((sig) => {
    const actualBuf = Buffer.from(sig, "hex");
    return actualBuf.length === expectedBuf.length && timingSafeEqual(actualBuf, expectedBuf);
  });
}
