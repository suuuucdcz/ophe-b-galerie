import type { Config, Context } from "@netlify/functions";
import { getSupabaseConfig, jsonResponse } from "../lib/admin-auth.mts";
import { parseMetadataItems, verifyStripeSignature } from "../lib/stripe-utils.mts";

interface ShippingDetails {
  name?: string;
  address?: Record<string, unknown>;
}

interface StripeCheckoutSession {
  id: string;
  payment_intent?: string | null;
  payment_status?: string;
  currency?: string;
  amount_subtotal?: number;
  amount_total?: number;
  total_details?: { amount_shipping?: number };
  customer_details?: {
    email?: string;
    name?: string;
    address?: Record<string, unknown>;
  };
  shipping_details?: ShippingDetails;
  collected_information?: {
    shipping_details?: ShippingDetails;
  };
  metadata?: Record<string, string>;
}

interface StripeEvent {
  type?: string;
  data?: { object?: StripeCheckoutSession };
}

export default async (req: Request, _context: Context): Promise<Response> => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Méthode non autorisée." }, 405);
  }

  const webhookSecret = Netlify.env.get("STRIPE_WEBHOOK_SECRET");
  const supabaseSecret = Netlify.env.get("SUPABASE_SECRET_KEY");
  const cfg = getSupabaseConfig();

  if (!webhookSecret || !supabaseSecret || !cfg) {
    return jsonResponse({ error: "Webhook Stripe non configuré." }, 503);
  }

  const rawBody = await req.text();
  if (rawBody.length > 512_000) {
    return jsonResponse({ error: "Payload webhook trop volumineux." }, 413);
  }
  const sigHeader = req.headers.get("stripe-signature") || "";

  if (!verifyStripeSignature(rawBody, sigHeader, webhookSecret)) {
    return jsonResponse({ error: "Signature Stripe invalide." }, 400);
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(rawBody) as StripeEvent;
  } catch {
    return jsonResponse({ error: "Payload webhook invalide." }, 400);
  }

  if (event.type !== "checkout.session.completed") {
    return jsonResponse({ received: true, ignored: true }, 200);
  }

  const session = event.data?.object;
  if (!session?.id || session.payment_status !== "paid") {
    return jsonResponse({ received: true, skipped: true }, 200);
  }

  const items = parseMetadataItems(session.metadata);
  const shippingCents = session.total_details?.amount_shipping ?? 0;
  const totalCents = session.amount_total ?? 0;
  const subtotalCents = session.amount_subtotal ?? Math.max(0, totalCents - shippingCents);
  const collectedShipping = session.collected_information?.shipping_details;
  const shippingInfo = collectedShipping || session.shipping_details;
  const shippingAddr = shippingInfo?.address || session.customer_details?.address || null;
  const customerName = shippingInfo?.name || session.customer_details?.name || null;

  const rpcRes = await fetch(`${cfg.url}/rest/v1/rpc/fulfill_stripe_order`, {
    method: "POST",
    headers: {
      apikey: supabaseSecret,
      Authorization: `Bearer ${supabaseSecret}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      p_stripe_session_id: session.id,
      p_stripe_payment_intent_id: session.payment_intent || null,
      p_currency: session.currency || "eur",
      p_subtotal_cents: subtotalCents,
      p_shipping_cents: shippingCents,
      p_total_cents: totalCents,
      p_customer_email: session.customer_details?.email || "",
      p_customer_name: customerName,
      p_shipping_address: shippingAddr,
      p_items: items,
    }),
  });

  if (!rpcRes.ok) {
    return jsonResponse({ error: "Échec d’enregistrement atomique de la commande." }, 500);
  }

  const result = await rpcRes.json();
  return jsonResponse({ received: true, result }, 200);
};

export const config: Config = {
  path: "/api/stripe-webhook",
  method: "POST",
};
