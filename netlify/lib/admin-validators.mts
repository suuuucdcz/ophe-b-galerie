const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function trimEndChar(raw: string, ch: string): string {
  let end = raw.length;
  while (end > 0 && raw[end - 1] === ch) end -= 1;
  return raw.slice(0, end);
}

function isValidEmail(raw: string): boolean {
  if (raw.length < 5 || raw.length > 120 || /\s/.test(raw)) return false;
  const at = raw.indexOf("@");
  if (at <= 0 || at !== raw.lastIndexOf("@")) return false;
  const domain = raw.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  return dot > 0 && dot < domain.length - 1;
}

const CATEGORY_LABELS: Record<string, string> = {
  pop: "Pop & Humour",
  "musique-nature": "Musique & Nature",
  "sur-mesure": "Sur mesure",
};

const FORMAT_DEFAULTS: Record<string, { label: string; dims: string; sort_order: number }> = {
  a4: { label: "A4", dims: "21 × 29,7 cm", sort_order: 1 },
  a3: { label: "A3", dims: "29,7 × 42 cm", sort_order: 2 },
  "50x70": { label: "50 × 70", dims: "50 × 70 cm", sort_order: 3 },
};

export interface ValidatedVariant {
  format_code: string;
  format_label: string;
  dimensions_label: string;
  price_cents: number | null;
  frame_add_cents: number | null;
  stock_qty: number | null;
  sort_order: number;
  is_active: boolean;
}

export interface ValidatedArtwork {
  artwork: {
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
    is_published: boolean;
    sort_order: number;
    stock_mode: "on_demand" | "limited";
    out_of_stock_behavior: "show_sold_out" | "hide";
  };
  variants: ValidatedVariant[];
}

export function cleanStr(val: unknown, maxLen: number): string {
  return String(val ?? "")
    .replaceAll(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLen);
}

export function toSlug(raw: string): string {
  const cleaned = raw
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-");
  let start = 0;
  while (start < cleaned.length && cleaned[start] === "-") start += 1;
  return trimEndChar(cleaned.slice(start), "-").slice(0, 72);
}

export function eurToCents(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const num = Number(String(raw).replace(",", "."));
  if (!Number.isFinite(num) || num < 0 || num > 100000) return null;
  return Math.round(num * 100);
}

export function parseStockQty(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 0 || num > 10000) return null;
  return num;
}

export function parsePositiveInt(raw: unknown, fallback: number, max = 9999): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1 || num > max) return fallback;
  return num;
}

export function isAllowedImageUrl(raw: string, supabaseUrl: string): boolean {
  const value = raw.trim();
  if (!value || value.includes("..")) return false;
  if (/^assets\/[a-zA-Z0-9_./-]+$/.test(value)) return true;
  const prefix = `${trimEndChar(supabaseUrl, "/")}/storage/v1/object/public/artworks/`;
  if (value.startsWith(prefix)) {
    const rest = value.slice(prefix.length);
    return /^[a-zA-Z0-9_./-]+$/.test(rest);
  }
  return false;
}

function buildValidatedVariants(
  rawVariants: unknown,
  stockMode: "on_demand" | "limited"
): { variants: ValidatedVariant[] } | { error: string } {
  const variantByCode = new Map<string, Record<string, unknown>>();
  if (Array.isArray(rawVariants)) {
    for (const item of rawVariants) {
      if (!item || typeof item !== "object") continue;
      const code = cleanStr((item as Record<string, unknown>).format_code, 16);
      if (Object.hasOwn(FORMAT_DEFAULTS, code)) {
        variantByCode.set(code, item as Record<string, unknown>);
      }
    }
  }

  const variants: ValidatedVariant[] = [];
  for (const [code, meta] of Object.entries(FORMAT_DEFAULTS)) {
    const entry = variantByCode.get(code) || {};
    const priceCents = eurToCents(entry.price_eur);
    if (priceCents !== null && priceCents < 100) {
      return {
        error: `Le prix du format ${meta.label} doit être d’au moins 1 € (ou laissé vide pour « Prix à définir »).`,
      };
    }
    variants.push({
      format_code: code,
      format_label: meta.label,
      dimensions_label: meta.dims,
      price_cents: priceCents,
      frame_add_cents: null,
      stock_qty: stockMode === "limited" ? parseStockQty(entry.stock_qty) ?? 0 : null,
      sort_order: meta.sort_order,
      is_active: entry.is_active !== false,
    });
  }
  return { variants };
}

export function validateArtworkPayload(
  raw: Record<string, unknown>,
  supabaseUrl: string
): { data: ValidatedArtwork } | { error: string } {
  const title = cleanStr(raw.title, 120);
  if (!title) return { error: "Le titre de l’œuvre est obligatoire." };

  const slug = toSlug(cleanStr(raw.slug, 80) || title);
  if (!SLUG_RE.test(slug)) return { error: "L’identifiant URL (slug) est invalide." };

  const category = cleanStr(raw.category, 32);
  if (!Object.hasOwn(CATEGORY_LABELS, category)) {
    return { error: "La catégorie sélectionnée est invalide." };
  }

  const imageUrl = cleanStr(raw.image_url, 400);
  if (!isAllowedImageUrl(imageUrl, supabaseUrl)) {
    return { error: "L’image principale doit être téléversée depuis l’espace atelier ou provenir du catalogue." };
  }

  const roomRaw = cleanStr(raw.room_image_url, 400);
  if (roomRaw && !isAllowedImageUrl(roomRaw, supabaseUrl)) {
    return { error: "L’image en situation est invalide." };
  }

  const stockMode = raw.stock_mode === "limited" ? "limited" : "on_demand";
  const outBehavior = raw.out_of_stock_behavior === "hide" ? "hide" : "show_sold_out";
  const builtVariants = buildValidatedVariants(raw.variants, stockMode);
  if ("error" in builtVariants) return builtVariants;

  return {
    data: {
      artwork: {
        slug,
        catalog_num: cleanStr(raw.catalog_num, 6),
        title,
        year: cleanStr(raw.year || "2026", 8) || "2026",
        category,
        category_label: CATEGORY_LABELS[category],
        note: cleanStr(raw.note, 300),
        paper: cleanStr(raw.paper || "Papier coton mat 300 g · Tirage signé", 140),
        is_custom: Boolean(raw.is_custom),
        image_url: imageUrl,
        image_width: parsePositiveInt(raw.image_width, 900, 12000),
        image_height: parsePositiveInt(raw.image_height, 1200, 12000),
        room_image_url: roomRaw || null,
        room_image_width: roomRaw ? parsePositiveInt(raw.room_image_width, 1344, 12000) : null,
        room_image_height: roomRaw ? parsePositiveInt(raw.room_image_height, 756, 12000) : null,
        is_featured: Boolean(raw.is_featured),
        is_published: raw.is_published !== false,
        sort_order: parsePositiveInt(raw.sort_order, 100, 9999),
        stock_mode: stockMode,
        out_of_stock_behavior: outBehavior,
      },
      variants: builtVariants.variants,
    },
  };
}

export function validateSettingsPayload(
  raw: Record<string, unknown>
): { data: Record<string, unknown> } | { error: string } {
  const email = cleanStr(raw.contact_email, 120);
  if (!isValidEmail(email)) return { error: "Adresse e-mail professionnelle invalide." };

  const location = cleanStr(raw.location, 80);
  if (!location) return { error: "La localisation est obligatoire." };

  const notice = cleanStr(raw.vacation_notice, 240);

  return {
    data: {
      contact_email: email,
      location,
      price_label: cleanStr(raw.price_label || "Prix à définir", 40) || "Prix à définir",
      short_price_label: cleanStr(raw.short_price_label || "À définir", 24) || "À définir",
      frame_add_a4_cents: eurToCents(raw.frame_add_a4_eur),
      frame_add_a3_cents: eurToCents(raw.frame_add_a3_eur),
      frame_add_50x70_cents: eurToCents(raw.frame_add_50x70_eur),
      shipping_fee_cents: eurToCents(raw.shipping_fee_eur),
      free_shipping_threshold_cents: eurToCents(raw.free_shipping_threshold_eur),
      shop_open: raw.shop_open !== false,
      vacation_notice: notice || null,
    },
  };
}

export function detectImageMagic(bytes: Uint8Array): { mime: string; ext: string } | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { mime: "image/png", ext: "png" };
  }
  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const webp = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (riff === "RIFF" && webp === "WEBP") {
    return { mime: "image/webp", ext: "webp" };
  }
  const ftyp = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (ftyp === "ftyp" && (brand === "avif" || brand === "avis")) {
    return { mime: "image/avif", ext: "avif" };
  }
  return null;
}
