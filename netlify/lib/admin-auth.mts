import type { Context } from "@netlify/functions";

export const ACCESS_COOKIE = "opheb_admin_at";
export const REFRESH_COOKIE = "opheb_admin_rt";

export interface SupabaseUser {
  id: string;
  email?: string;
  app_metadata?: { role?: string };
}

export interface AdminSession {
  accessToken: string;
  user: SupabaseUser;
  setCookieHeaders: string[];
}

function trimTrailingSlashes(raw: string): string {
  let end = raw.length;
  while (end > 0 && raw[end - 1] === "/") end -= 1;
  return raw.slice(0, end);
}

export function getSupabaseConfig(): { url: string; key: string } | null {
  const url = Netlify.env.get("SUPABASE_URL");
  const key = Netlify.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!url || !key) return null;
  return { url: trimTrailingSlashes(url), key };
}

export function jsonResponse(
  body: unknown,
  status = 200,
  setCookies: string[] = []
): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
  });
  for (const cookie of setCookies) {
    headers.append("Set-Cookie", cookie);
  }
  return new Response(JSON.stringify(body), { status, headers });
}

export function isHttpsRequest(req: Request): boolean {
  const url = new URL(req.url);
  if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1") return true;
  return url.protocol === "https:";
}

function buildCookie(name: string, value: string, maxAge: number, secure: boolean): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/api/admin",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${maxAge}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function makeSessionCookies(
  accessToken: string,
  refreshToken: string,
  secure: boolean
): string[] {
  return [
    buildCookie(ACCESS_COOKIE, accessToken, 3600, secure),
    buildCookie(REFRESH_COOKIE, refreshToken, 604800, secure),
  ];
}

export function makeClearedCookies(secure: boolean): string[] {
  return [
    buildCookie(ACCESS_COOKIE, "", 0, secure),
    buildCookie(REFRESH_COOKIE, "", 0, secure),
  ];
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.get("cookie") || "";
  const map: Record<string, string> = {};
  for (const pair of header.split(";")) {
    const idx = pair.indexOf("=");
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    const rawVal = pair.slice(idx + 1).trim();
    try {
      map[key] = decodeURIComponent(rawVal);
    } catch {
      map[key] = rawVal;
    }
  }
  return map;
}

export function verifyCsrf(req: Request): Response | null {
  if (req.headers.get("x-requested-with") !== "opheb-admin") {
    return jsonResponse({ error: "Requête non autorisée (en-tête CSRF manquant)." }, 403);
  }
  if (req.method === "GET" || req.method === "HEAD") return null;
  const origin = req.headers.get("origin");
  if (!origin) {
    return jsonResponse({ error: "Origine requise." }, 403);
  }
  const expectedOrigin = new URL(req.url).origin;
  if (origin !== expectedOrigin) {
    return jsonResponse({ error: "Origine invalide." }, 403);
  }
  return null;
}

async function fetchSupabaseUser(
  cfg: { url: string; key: string },
  accessToken: string
): Promise<SupabaseUser | null> {
  const res = await fetch(`${cfg.url}/auth/v1/user`, {
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });
  if (!res.ok) return null;
  const user = (await res.json()) as SupabaseUser;
  return user?.id ? user : null;
}

export async function refreshSupabaseSession(
  cfg: { url: string; key: string },
  refreshToken: string
): Promise<{ access_token: string; refresh_token: string; user?: SupabaseUser } | null> {
  const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: {
      apikey: cfg.key,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    user?: SupabaseUser;
  };
  if (!data.access_token || !data.refresh_token) return null;
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    user: data.user,
  };
}

export async function requireAdmin(
  req: Request,
  _context: Context
): Promise<{ session: AdminSession } | { error: Response }> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return { error: jsonResponse({ error: "Service Supabase non configuré." }, 503) };
  }

  const secure = isHttpsRequest(req);
  const cookies = parseCookies(req);
  let accessToken = cookies[ACCESS_COOKIE] || "";
  const refreshToken = cookies[REFRESH_COOKIE] || "";
  let setCookieHeaders: string[] = [];

  let user = accessToken ? await fetchSupabaseUser(cfg, accessToken) : null;

  if (!user && refreshToken) {
    const refreshed = await refreshSupabaseSession(cfg, refreshToken);
    if (refreshed) {
      accessToken = refreshed.access_token;
      user = refreshed.user?.id ? refreshed.user : await fetchSupabaseUser(cfg, accessToken);
      setCookieHeaders = makeSessionCookies(
        refreshed.access_token,
        refreshed.refresh_token,
        secure
      );
    }
  }

  if (!user) {
    return {
      error: jsonResponse({ error: "Session expirée ou non connectée." }, 401, makeClearedCookies(secure)),
    };
  }

  if (user.app_metadata?.role !== "admin") {
    return {
      error: jsonResponse({ error: "Accès réservé à l’administratrice." }, 403, makeClearedCookies(secure)),
    };
  }

  return { session: { accessToken, user, setCookieHeaders } };
}

export async function supabaseRest(
  path: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<Response> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return new Response(JSON.stringify({ error: "Not configured" }), { status: 503 });
  }
  const headers = new Headers(init.headers);
  headers.set("apikey", cfg.key);
  headers.set("Authorization", `Bearer ${accessToken}`);
  headers.set("Accept", "application/json");
  return fetch(`${cfg.url}/rest/v1/${path}`, { ...init, headers });
}
