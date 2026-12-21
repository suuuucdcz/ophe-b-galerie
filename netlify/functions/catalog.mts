import type { Config, Context } from "@netlify/functions";

interface DbVariant {
  format_code: string;
  format_label: string;
  dimensions_label: string;
  price_cents: number | null;
  frame_add_cents: number | null;
  stock_qty: number | null;
  sort_order: number;
  is_active: boolean;
}

interface DbArtwork {
  slug: string;
  catalog_num: string;
  title: string;
  year: string;
  category: string;
  category_label: string;
  note: string;
  paper: string;
  is_custom: boolean;
  image_url: string;
  image_width: number;
  image_height: number;
  room_image_url: string | null;
  room_image_width: number | null;
  room_image_height: number | null;
  is_featured: boolean;
  sort_order: number;
  stock_mode: "on_demand" | "limited";
  out_of_stock_behavior: "show_sold_out" | "hide";
  has_available_stock: boolean;
  artwork_variants: DbVariant[];
}

interface DbSettings {
  brand: string;
  instagram_url: string;
  instagram_handle: string;
  contact_email: string;
  location: string;
  price_label: string;
  short_price_label: string;
  frame_add_a4_cents: number | null;
  frame_add_a3_cents: number | null;
  frame_add_50x70_cents: number | null;
  shipping_fee_cents: number | null;
  free_shipping_threshold_cents: number | null;
  shop_open: boolean;
  vacation_notice: string | null;
}

const SECURITY_HEADERS: Record<string, string> = {
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Cache-Control": "public, max-age=15, stale-while-revalidate=60",
};

function centsToEur(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) / 100 : null;
}

function buildVariantsMap(variants: DbVariant[]) {
  const active = [...(variants || [])]
    .filter((v) => v.is_active)
    .sort((a, b) => a.sort_order - b.sort_order);

  const prices: Record<string, number> = {};
  const stock: Record<string, number | null> = {};
  let hasAnyPrice = false;

  for (const v of active) {
    const eur = centsToEur(v.price_cents);
    if (eur !== null) {
      prices[v.format_code] = eur;
      hasAnyPrice = true;
    }
    stock[v.format_code] = v.stock_qty;
  }

  return {
    activeVariants: active.map((v) => ({
      id: v.format_code,
      label: v.format_label,
      dims: v.dimensions_label,
      price: centsToEur(v.price_cents),
      frameAdd: centsToEur(v.frame_add_cents),
      stockQty: v.stock_qty,
    })),
    prices: hasAnyPrice ? prices : null,
    stock,
  };
}

export default async (req: Request, _context: Context): Promise<Response> => {
  if (req.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: {
        ...SECURITY_HEADERS,
        "Cache-Control": "no-store",
        Allow: "GET",
      },
    });
  }

  const supabaseUrl = Netlify.env.get("SUPABASE_URL");
  const supabaseKey = Netlify.env.get("SUPABASE_PUBLISHABLE_KEY");

  if (!supabaseUrl || !supabaseKey) {
    return new Response(JSON.stringify({ error: "Catalog service not configured" }), {
      status: 503,
      headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" },
    });
  }

  const headers = {
    apikey: supabaseKey,
    Accept: "application/json",
  };

  const artworksQuery =
    `${supabaseUrl}/rest/v1/artworks` +
    `?select=slug,catalog_num,title,year,category,category_label,note,paper,is_custom,` +
    `image_url,image_width,image_height,room_image_url,room_image_width,room_image_height,` +
    `is_featured,sort_order,stock_mode,out_of_stock_behavior,has_available_stock,` +
    `artwork_variants(format_code,format_label,dimensions_label,price_cents,frame_add_cents,stock_qty,sort_order,is_active)` +
    `&order=sort_order.asc,id.asc`;

  const settingsQuery =
    `${supabaseUrl}/rest/v1/shop_settings` +
    `?select=brand,instagram_url,instagram_handle,contact_email,location,price_label,short_price_label,` +
    `frame_add_a4_cents,frame_add_a3_cents,frame_add_50x70_cents,shipping_fee_cents,free_shipping_threshold_cents,` +
    `shop_open,vacation_notice&limit=1`;

  try {
    const [artRes, setRes] = await Promise.all([
      fetch(artworksQuery, { headers }),
      fetch(settingsQuery, { headers }),
    ]);

    if (!artRes.ok || !setRes.ok) {
      return new Response(JSON.stringify({ error: "Catalog temporarily unavailable" }), {
        status: 502,
        headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" },
      });
    }

    const [dbArtworks, dbSettingsList] = (await Promise.all([
      artRes.json(),
      setRes.json(),
    ])) as [DbArtwork[], DbSettings[]];

    const s = dbSettingsList[0];

    const payload = {
      brand: s?.brand ?? "Ophé.B",
      instagram: s?.instagram_url ?? "https://www.instagram.com/ophe__b/",
      handle: s?.instagram_handle ?? "@ophe__b",
      email: s?.contact_email ?? "bonjour@opheb-atelier.fr",
      location: s?.location ?? "Loire (42), France",
      priceLabel: s?.price_label ?? "Prix à définir",
      shortPriceLabel: s?.short_price_label ?? "À définir",
      freeShippingThreshold: centsToEur(s?.free_shipping_threshold_cents),
      shippingFee: centsToEur(s?.shipping_fee_cents),
      shopOpen: s?.shop_open ?? true,
      vacationNotice: s?.vacation_notice ?? null,
      stripeEnabled: Boolean(Netlify.env.get("STRIPE_SECRET_KEY")),
      formats: [
        { id: "a4", label: "A4", dims: "21 × 29,7 cm", price: null, frameAdd: centsToEur(s?.frame_add_a4_cents) },
        { id: "a3", label: "A3", dims: "29,7 × 42 cm", price: null, frameAdd: centsToEur(s?.frame_add_a3_cents) },
        { id: "50x70", label: "50 × 70", dims: "50 × 70 cm", price: null, frameAdd: centsToEur(s?.frame_add_50x70_cents) },
      ],
      frames: [
        { id: "none", label: "Nu", full: "Sans cadre", add: false },
        { id: "oak", label: "Chêne", full: "Cadre chêne naturel", add: true },
        { id: "walnut", label: "Noyer", full: "Cadre noyer foncé", add: true },
        { id: "black", label: "Noir", full: "Cadre noir mat", add: true },
      ],
      artworks: dbArtworks.map((art, index) => {
        const mapped = buildVariantsMap(art.artwork_variants);
        return {
          id: art.slug,
          num: art.catalog_num || String(index + 1).padStart(2, "0"),
          title: art.title,
          year: art.year,
          category: art.category,
          categoryLabel: art.category_label,
          note: art.note,
          paper: art.paper,
          isCustom: Boolean(art.is_custom),
          isFeatured: Boolean(art.is_featured),
          image: art.image_url,
          w: art.image_width,
          h: art.image_height,
          roomImage: art.room_image_url,
          roomW: art.room_image_width,
          roomH: art.room_image_height,
          stockMode: art.stock_mode,
          outOfStockBehavior: art.out_of_stock_behavior,
          inStock: art.stock_mode === "on_demand" ? true : Boolean(art.has_available_stock),
          prices: mapped.prices,
          stock: mapped.stock,
          variants: mapped.activeVariants,
        };
      }),
    };

    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: SECURITY_HEADERS,
    });
  } catch {
    return new Response(JSON.stringify({ error: "Unexpected catalog error" }), {
      status: 500,
      headers: { ...SECURITY_HEADERS, "Cache-Control": "no-store" },
    });
  }
};

export const config: Config = {
  path: "/api/catalog",
  method: "GET",
};
