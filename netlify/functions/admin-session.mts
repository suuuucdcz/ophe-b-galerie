import type { Config, Context } from "@netlify/functions";
import {
  ACCESS_COOKIE,
  getSupabaseConfig,
  isHttpsRequest,
  jsonResponse,
  makeClearedCookies,
  parseCookies,
  requireAdmin,
  verifyCsrf,
} from "../lib/admin-auth.mts";

export default async (req: Request, context: Context): Promise<Response> => {
  const path = new URL(req.url).pathname;

  if (path.endsWith("/logout")) {
    if (req.method !== "POST") return jsonResponse({ error: "Méthode non autorisée." }, 405);
    const csrfErr = verifyCsrf(req);
    if (csrfErr) return csrfErr;

    const cfg = getSupabaseConfig();
    const token = parseCookies(req)[ACCESS_COOKIE];
    if (cfg && token) {
      await fetch(`${cfg.url}/auth/v1/logout`, {
        method: "POST",
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${token}`,
        },
      }).catch(() => undefined);
    }

    return jsonResponse({ authenticated: false }, 200, makeClearedCookies(isHttpsRequest(req)));
  }

  if (req.method !== "GET") {
    return jsonResponse({ error: "Méthode non autorisée." }, 405);
  }

  const auth = await requireAdmin(req, context);
  if ("error" in auth) return auth.error;

  return jsonResponse(
    {
      authenticated: true,
      user: { email: auth.session.user.email || "" },
    },
    200,
    auth.session.setCookieHeaders
  );
};

export const config: Config = {
  path: ["/api/admin/session", "/api/admin/logout"],
  method: ["GET", "POST"],
};
