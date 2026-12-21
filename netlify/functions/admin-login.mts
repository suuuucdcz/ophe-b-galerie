import type { Config, Context } from "@netlify/functions";
import {
  getSupabaseConfig,
  isHttpsRequest,
  jsonResponse,
  makeSessionCookies,
  verifyCsrf,
  type SupabaseUser,
} from "../lib/admin-auth.mts";

export default async (req: Request, _context: Context): Promise<Response> => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Méthode non autorisée." }, 405);
  }

  const csrfErr = verifyCsrf(req);
  if (csrfErr) return csrfErr;

  const cfg = getSupabaseConfig();
  if (!cfg) {
    return jsonResponse({ error: "Service Supabase non configuré." }, 503);
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = (await req.json()) as { email?: unknown; password?: unknown };
  } catch {
    return jsonResponse({ error: "Corps de requête invalide." }, 400);
  }

  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!email || !password || email.length > 160 || password.length > 200) {
    return jsonResponse({ error: "Veuillez saisir votre e-mail et votre mot de passe." }, 400);
  }

  const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: cfg.key,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ email, password }),
  });

  if (!res.ok) {
    return jsonResponse({ error: "Identifiants invalides." }, 401);
  }

  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    user?: SupabaseUser;
  };

  if (!data.access_token || !data.refresh_token || !data.user) {
    return jsonResponse({ error: "Authentification incomplète." }, 401);
  }

  if (data.user.app_metadata?.role !== "admin") {
    return jsonResponse({ error: "Ce compte n’a pas les droits administrateur." }, 403);
  }

  const cookies = makeSessionCookies(
    data.access_token,
    data.refresh_token,
    isHttpsRequest(req)
  );

  return jsonResponse(
    { authenticated: true, user: { email: data.user.email || email } },
    200,
    cookies
  );
};

export const config: Config = {
  path: "/api/admin/login",
  method: "POST",
  rateLimit: {
    action: "rate_limit",
    aggregateBy: "ip",
    windowSize: 300,
    windowLimit: 10,
  },
};
