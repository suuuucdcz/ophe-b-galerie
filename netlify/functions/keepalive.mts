import type { Config } from "@netlify/functions";

/**
 * Daily lightweight read ping at 04:00 UTC (05:00 CET / 06:00 CEST Paris)
 * so the Supabase Free Postgres database stays awake without manual intervention.
 */
export default async (): Promise<void> => {
  const supabaseUrl = Netlify.env.get("SUPABASE_URL");
  const supabaseKey = Netlify.env.get("SUPABASE_PUBLISHABLE_KEY");

  if (!supabaseUrl || !supabaseKey) {
    return;
  }

  const res = await fetch(`${supabaseUrl}/rest/v1/shop_settings?select=id&limit=1`, {
    headers: {
      apikey: supabaseKey,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`Supabase keepalive failed with HTTP ${res.status}`);
  }
};

export const config: Config = {
  schedule: "0 4 * * *",
};
