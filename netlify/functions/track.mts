import type { Config, Context } from "@netlify/functions";
import { getSupabaseConfig } from "../lib/admin-auth.mts";

const BOT_TOKENS = [
  "bot",
  "crawler",
  "spider",
  "headless",
  "lighthouse",
  "prerender",
  "curl/",
  "python-",
  "wget/",
  "go-http-client",
];

const STATIC_PATH_ALIASES: Record<string, string> = {
  "/": "/",
  "/index": "/",
  "/index.html": "/",
  "/galerie": "/galerie.html",
  "/galerie.html": "/galerie.html",
  "/sur-mesure": "/sur-mesure.html",
  "/sur-mesure.html": "/sur-mesure.html",
  "/personnalise": "/sur-mesure.html",
  "/graphisme": "/graphisme.html",
  "/graphisme.html": "/graphisme.html",
  "/atelier": "/atelier.html",
  "/atelier.html": "/atelier.html",
  "/a-propos": "/atelier.html",
  "/cgv": "/cgv.html",
  "/cgv.html": "/cgv.html",
  "/mentions-legales": "/mentions-legales.html",
  "/mentions-legales.html": "/mentions-legales.html",
  "/politique-confidentialite": "/politique-confidentialite.html",
  "/politique-confidentialite.html": "/politique-confidentialite.html",
};

const SOCIAL_DOMAINS = [
  "facebook.com",
  "fb.com",
  "pinterest.com",
  "pinterest.fr",
  "tiktok.com",
  "linkedin.com",
  "x.com",
  "twitter.com",
  "t.co",
  "youtube.com",
  "youtu.be",
];

const ARTWORK_PATH_RE = /^\/oeuvres\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:\.html)?$/;

function trimEndSlashes(path: string): string {
  let end = path.length;
  while (end > 1 && path[end - 1] === "/") end -= 1;
  return path.slice(0, end);
}

function isDomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

function isGoogleHost(host: string): boolean {
  const parts = host.split(".");
  const gIdx = parts.lastIndexOf("google");
  if (gIdx < 0) return false;
  const tail = parts.length - 1 - gIdx;
  return tail === 1 || tail === 2;
}

function isAutomatedAgent(ua: string): boolean {
  const low = ua.toLowerCase();
  if (!low) return true;
  return BOT_TOKENS.some((tok) => low.includes(tok));
}

export function normalizeTrackedPath(raw: unknown): string | null {
  let clean = String(raw || "/").trim().toLowerCase();
  const qIdx = clean.indexOf("?");
  if (qIdx >= 0) clean = clean.slice(0, qIdx);
  const hIdx = clean.indexOf("#");
  if (hIdx >= 0) clean = clean.slice(0, hIdx);
  clean = trimEndSlashes(clean);

  if (!clean || clean === "/") return "/";
  if (clean.length > 120) return null;
  if (Object.hasOwn(STATIC_PATH_ALIASES, clean)) return STATIC_PATH_ALIASES[clean];

  const artMatch = ARTWORK_PATH_RE.exec(clean);
  if (artMatch) return `/oeuvres/${artMatch[1]}`;

  return null;
}

export function classifyReferrer(rawRef: unknown, siteHost: string): string {
  const str = String(rawRef || "").trim();
  if (!str) return "direct";
  let host: string;
  try {
    host = new URL(str).hostname.toLowerCase();
  } catch {
    return "direct";
  }
  if (!host || isDomain(host, siteHost)) return "direct";
  if (isDomain(host, "instagram.com")) return "instagram";
  if (isGoogleHost(host)) return "google";
  if (SOCIAL_DOMAINS.some((d) => isDomain(host, d))) return "social";
  return "other";
}

function classifyDevice(rawMobile: unknown, ua: string): "mobile" | "desktop" {
  if (rawMobile === true) return "mobile";
  if (rawMobile === false) return "desktop";
  const low = ua.toLowerCase();
  return low.includes("mobi") || low.includes("android") || low.includes("iphone")
    ? "mobile"
    : "desktop";
}

export default async (req: Request, _context: Context): Promise<Response> => {
  if (req.method !== "POST") return new Response(null, { status: 405 });

  const reqUrl = new URL(req.url);
  if (req.headers.get("origin") !== reqUrl.origin) {
    return new Response(null, { status: 403 });
  }

  const ua = req.headers.get("user-agent") || "";
  if (isAutomatedAgent(ua)) return new Response(null, { status: 204 });

  const rawText = await req.text();
  if (!rawText || rawText.length > 2048) return new Response(null, { status: 204 });

  let payload: { path?: unknown; referrer?: unknown; mobile?: unknown };
  try {
    payload = JSON.parse(rawText) as { path?: unknown; referrer?: unknown; mobile?: unknown };
  } catch {
    return new Response(null, { status: 400 });
  }

  const trackedPath = normalizeTrackedPath(payload.path);
  if (!trackedPath) return new Response(null, { status: 204 });

  const cfg = getSupabaseConfig();
  const supabaseSecret = Netlify.env.get("SUPABASE_SECRET_KEY");
  if (!cfg || !supabaseSecret) return new Response(null, { status: 204 });

  const refSource = classifyReferrer(payload.referrer, reqUrl.hostname.toLowerCase());
  const deviceType = classifyDevice(payload.mobile, ua);

  const res = await fetch(`${cfg.url}/rest/v1/rpc/record_page_view`, {
    method: "POST",
    headers: {
      apikey: supabaseSecret,
      Authorization: `Bearer ${supabaseSecret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      p_path: trackedPath,
      p_referrer_source: refSource,
      p_device_type: deviceType,
    }),
  }).catch(() => null);

  if (res && !res.ok) {
    console.error(JSON.stringify({ fn: "track", event: "rpc_failed", status: res.status }));
  }

  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
};

export const config: Config = {
  path: "/api/track",
  method: "POST",
};
