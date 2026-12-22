import type { Config, Context } from "@netlify/functions";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  getSupabaseConfig,
  isHttpsRequest,
  jsonResponse,
  makeClearedCookies,
  parseCookies,
  refreshSupabaseSession,
  requireAdmin,
  verifyCsrf,
} from "../lib/admin-auth.mts";

async function revokeSessionGlobally(
  cfg: { url: string; key: string },
  accessToken: string,
  refreshToken: string
): Promise<void> {
  let token = accessToken;
  if (!token && refreshToken) {
    const refreshed = await refreshSupabaseSession(cfg, refreshToken).catch(() => null);
    token = refreshed?.access_token || "";
  }
  if (!token) return;

  const res = await fetch(`${cfg.url}/auth/v1/logout?scope=global`, {
    method: "POST",
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${token}`,
    },
  }).catch(() => null);

  if ((!res || !res.ok) && refreshToken && token === accessToken) {
    const refreshed = await refreshSupabaseSession(cfg, refreshToken).catch(() => null);
    if (refreshed?.access_token) {
      await fetch(`${cfg.url}/auth/v1/logout?scope=global`, {
        method: "POST",
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${refreshed.access_token}`,
        },
      }).catch(() => undefined);
    }
  }
}

export default async (req: Request, context: Context): Promise<Response> => {
  const csrfErr = verifyCsrf(req);
  if (csrfErr) return csrfErr;

  const path = new URL(req.url).pathname;

  if (path.endsWith("/logout")) {
    if (req.method !== "POST") return jsonResponse({ error: "Méthode non autorisée." }, 405);

    const cfg = getSupabaseConfig();
    const cookies = parseCookies(req);
    if (cfg) {
      await revokeSessionGlobally(
        cfg,
        cookies[ACCESS_COOKIE] || "",
        cookies[REFRESH_COOKIE] || ""
      );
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
