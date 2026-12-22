import type { Config, Context } from "@netlify/functions";
import { jsonResponse } from "../lib/admin-auth.mts";

const SESSION_ID_RE = /^cs_(?:test|live)_[a-zA-Z0-9]{10,120}$/;

export default async (req: Request, _context: Context): Promise<Response> => {
  if (req.method !== "GET") {
    return jsonResponse({ error: "Méthode non autorisée." }, 405);
  }

  const stripeSecret = Netlify.env.get("STRIPE_SECRET_KEY");
  if (!stripeSecret) {
    return jsonResponse({ verified: false, status: null, paymentStatus: null }, 503);
  }

  const sessionId = (new URL(req.url).searchParams.get("session_id") || "").trim();
  if (!SESSION_ID_RE.test(sessionId)) {
    return jsonResponse({ verified: false, status: null, paymentStatus: null }, 400);
  }

  let stripeRes: Response;
  try {
    stripeRes = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
      {
        headers: { Authorization: `Bearer ${stripeSecret}` },
        signal: AbortSignal.timeout(8_000),
      }
    );
  } catch (err) {
    console.error(
      JSON.stringify({
        fn: "checkout-status",
        event: "stripe_unreachable",
        detail: err instanceof Error ? err.message : "network_error",
      })
    );
    return jsonResponse({ verified: false, status: null, paymentStatus: null }, 503);
  }

  if (!stripeRes.ok) {
    return jsonResponse({ verified: false, status: null, paymentStatus: null }, 200);
  }

  const session = (await stripeRes.json()) as {
    status?: string;
    payment_status?: string;
  };
  const status = session.status || null;
  const paymentStatus = session.payment_status || null;
  const verified = status === "complete" || paymentStatus === "paid";

  return jsonResponse({ verified, status, paymentStatus }, 200);
};

export const config: Config = {
  path: "/api/checkout-status",
  method: "GET",
};
