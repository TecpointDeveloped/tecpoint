import { Product } from "@/types/ProductTypes";
import validatedCatalog from "@/data/validated-web-catalog.json";
import currentCatalog from "@/data/current-catalog-w50.json";
import { applyRetailEditorials, type RetailEditorialMap } from "@/lib/retailEditorial";
import retailW51 from "@/data/retail-inventory-w51.json";
import retailBranches from "@/data/retail-branch-inventory.json";
import approvedImages from "@/data/approved-product-images.json";
import merryTecpointPrices from "@/data/merry-retail-prices.json";
import merryTecpointPriceHolds from "@/data/merry-retail-price-holds.json";
import { brandLogo, canonicalBrandName } from "@/lib/brands";
import { auditedRetailImage, auditedRetailSlug, retailCorrections } from "@/lib/retailAuditDec09";

const verifiedGhostekSkus = new Set([
  "GHOCAS3153", "GHOCAS3162", "GHOCAS3179", "GHOCAS3181", "GHOCAS3183",
  "GHOCAS2853", "GHOCAS2856", "GHOCAS2878", "GHOCAS2882", "GHOCAS2955", "GHOCAS3325", "GHOCAS3342", "GHOCAS3532", "GHOCAS3659", "GHOCAS3660",
  "GHOCAS3823", "GHOCAS3950", "GHOCAS3951", "GHOCAS3969", "GHOCAS4140", "GHOCAS4142", "GHOCAS4151", "GHOCAS4153",
  "GHOCAS4210", "GHOCAS4211", "GHOCAS4212", "GHOCAS4213", "GHOCAS4214", "GHOCAS4215",
  "GHOCAS4216", "GHOCAS4218", "GHOCAS4219", "GHOCAS4221", "GHOCAS4229",
  "GHOCAS4300", "GHOCAS4301", "GHOCAS4302", "GHOCAS4311", "GHOCAS4326", "GHOCAS4327",
]);

const ghostekGallerySkus = new Set([
  "GHOCAS2878", "GHOCAS2882", "GHOCAS2955", "GHOCAS3153", "GHOCAS3162", "GHOCAS3179", "GHOCAS3181", "GHOCAS3183", "GHOCAS3325", "GHOCAS3823", "GHOCAS3950", "GHOCAS3969", "GHOCAS4151",
  "GHOCAS4210", "GHOCAS4211", "GHOCAS4212", "GHOCAS4213", "GHOCAS4214", "GHOCAS4215",
  "GHOCAS4216", "GHOCAS4218", "GHOCAS4219", "GHOCAS4221", "GHOCAS4229",
  "GHOCAS4300", "GHOCAS4301", "GHOCAS4302", "GHOCAS4311", "GHOCAS4326", "GHOCAS4327",
]);

const fonengGallerySkus = new Set([
  "FN-40101", "FN-40102", "FN-40103", "FN-40104",
  "FN-40105", "FN-40106", "FN-40107", "FN-40108",
]);

const GENERIC_DEKEN_SCREEN_PROTECTOR_IMAGE =
  "/images/products/generic-deken-3d-5-en-1.png";
const GENERIC_NANOPOLYMER_WATCH_PROTECTOR_IMAGE =
  "/images/products/generic-nanopolymer-watch-protector.png";

function missingScreenProtectorFallback(candidate: {
  sku?: string;
  description?: string;
  category?: string;
  subcategory?: string;
}) {
  const sku = normalizeText(candidate.sku || "");
  const text = normalizeText(
    `${candidate.description || ""} ${candidate.category || ""} ${candidate.subcategory || ""}`,
  );
  const isThreeDOrFiveInOne = /\b3d\b/.test(text) || /\b5\s*(?:en|in)\s*1\b/.test(text);
  const isScreenProtector =
    /vidrio templado|protector de pantalla|proteccion de pantalla|screen protection/.test(text);

  if (sku.startsWith("em-") || !isThreeDOrFiveInOne || !isScreenProtector) return "";
  return GENERIC_DEKEN_SCREEN_PROTECTOR_IMAGE;
}

function missingNanopolymerFallback(candidate: {
  sku?: string;
  description?: string;
  category?: string;
  subcategory?: string;
}) {
  const sku = normalizeText(candidate.sku || "");
  const text = normalizeText(
    `${candidate.description || ""} ${candidate.category || ""} ${candidate.subcategory || ""}`,
  );

  if (sku.startsWith("em-") || !/nano\s*polimero/.test(text)) return "";
  return GENERIC_NANOPOLYMER_WATCH_PROTECTOR_IMAGE;
}

function missingProductImageFallback(candidate: {
  sku?: string;
  description?: string;
  category?: string;
  subcategory?: string;
}) {
  return missingScreenProtectorFallback(candidate) || missingNanopolymerFallback(candidate);
}

function approvedProductImages(sku: string, primaryImage: string): Product["imagenes"] {
  const images: Product["imagenes"] = {
    imagen_01: { id: "imagen_01", img: primaryImage },
  };
  if (ghostekGallerySkus.has(sku)) {
    images.imagen_02 = { id: "imagen_02", img: `/images/products/${sku}-02.jpg` };
    images.imagen_03 = { id: "imagen_03", img: `/images/products/${sku}-03.jpg` };
  } else if (fonengGallerySkus.has(sku)) {
    images.imagen_02 = { id: "imagen_02", img: `/images/products/${sku}-02.webp` };
  }
  return images;
}

export const OFFICIAL_CATEGORIES = [
  {
    name: "Power & Charge",
    slug: "power-and-charge",
    description: "Cargadores, cables, adaptadores y energía portátil.",
  },
  {
    name: "Screen Protection",
    slug: "screen-protection",
    description: "Protección de pantalla y privacidad para cada dispositivo.",
  },
  {
    name: "Sound Essentials",
    slug: "sound-essentials",
    description: "Audífonos, auriculares, parlantes y accesorios de audio.",
  },
  {
    name: "Smart Tech",
    slug: "smart-tech",
    description: "Cases, relojes, soportes y tecnología para el día a día.",
  },
  {
    name: "Travel & Carry",
    slug: "travel-and-carry",
    description: "Bolsos, organizadores y accesorios para llevar su tecnología.",
  },
  {
    name: "Smart Drive",
    slug: "smart-drive",
    description: "Carga, soporte, audio y seguridad para el vehículo.",
  },
  {
    name: "Outdoor Pro",
    slug: "outdoor-pro",
    description: "Tecnología resistente para actividades y espacios exteriores.",
  },
] as const;

type CatalogProduct = Pick<
  Product,
  "sku" | "producto" | "slug" | "descripcion" | "categorias" | "Subcategorias" | "imagenes"
> & {
  marca_producto?: { marca?: string };
  precio?: Product["precio"];
  extradata?: Product["extradata"];
};

type ValidatedEntry = {
  name: string;
  slug: string;
  brand: string;
  category: string;
  subcategory: string;
};

const records = validatedCatalog.records as Record<string, ValidatedEntry>;
const currentInventory = new Map(
  currentCatalog.records.map((item) => [String(item.sku).trim().toUpperCase(), item]),
);
type InventoryEntry = (typeof currentCatalog.records)[number] | (typeof retailW51.records)[number];
const retailInventory = new Map<string, InventoryEntry>(
  [...currentInventory].map(([sku, item]) => [sku, { ...item, stock: 0 }]),
);
for (const item of retailW51.records) {
  retailInventory.set(item.sku, { ...currentInventory.get(item.sku), ...item });
}
// Each branch snapshot supplements Eliezer for retail only. It never replaces
// an existing retail price or flows into the independent wholesale catalog.
const branchBaseStock = new Map<string, number>();
for (const point of retailBranches.records) {
  const existing = retailInventory.get(point.sku);
  branchBaseStock.set(point.sku, existing?.stock ?? 0);
  if (existing?.detailPrice && existing.detailPrice > 0) {
    retailInventory.set(point.sku, { ...existing, stock: existing.stock + point.stock });
  } else if (typeof point.detailPrice === "number" && point.detailPrice > 0 && point.description && point.brand && point.slug) {
    retailInventory.set(point.sku, {
      ...existing,
      sourceRow: existing?.sourceRow ?? 0,
      sku: point.sku,
      description: existing?.description || point.description,
      brand: existing?.brand || point.brand,
      category: existing?.category || "",
      subcategory: existing?.subcategory || "",
      upc: existing?.upc || point.upc || "",
      slug: existing?.slug || point.slug,
      stock: (existing?.stock ?? 0) + point.stock,
      detailPrice: point.detailPrice,
    });
  }
}

export function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const SEARCH_ALIASES: Array<[RegExp, string]> = [
  [/\b(rock\s*space|rockspace|rok\s*space|rokspace)\b/g, " rockspace "],
  [/\b(celular|telefono|movil|smartphone)\b/g, " telefono "],
  [/\b(audifonos?|auriculares?|headsets?|earbuds?|headphones?)\b/g, " audifono "],
  [/\b(bocinas?|parlantes?|altavoces|altavoz|speakers?)\b/g, " parlante "],
  [/\b(?:carga rapida|cargador(?:es)? rapid[oa]s?|fast charg(?:e|er|ing)|quick charg(?:e|er|ing))\b/g, " cargador rapido "],
  [/\b(?:soportes?|monturas?|holders?|mounts?)\b/g, " soporte "],
  [/\b(baterias? (?:externas?|portatil(?:es)?)|cargador(?:es)? portatil(?:es)?|power\s*banks?)\b/g, " powerbank "],
  [/\b(forros?|fundas?|cases?|cobertores?|forritos?|carcasas?|covers?|protector de telefono)\b/g, " case "],
  [/\b(protector(?:es)? de pantalla|vidrios? templados?|screen protectors?|tempered glass|micas?(?: de pantalla)?)\b/g, " protector "],
  [/\b(cargador|cargadores|chargers?|carga)\b/g, " cargador "],
  [/\b(cabeza|cabezal|cubo|cubito|taco|bloque|adaptador de pared)\b/g, " cargador "],
  [/\b(lamina|laminas|vidrio|protector|proteccion|film)\b/g, " protector "],
  [/\b(?:reloj(?:es)?(?: inteligentes?)?|smart\s*watch(?:es)?|watch(?:es)?|pulseras? inteligentes?|fitness trackers?)\b/g, " smartwatch "],
  [/\b(airpods?|airdop)\b/g, " audifono "],
  [/\b(usb\s*c|type c|tipo c|tipoc)\b/g, " usbc "],
  [/\b(inalambricos?|inalambricas?|wireless)\b/g, " inalambrico "],
  [/\b(iphone|aifon|ifon|ayfon)\b/g, " iphone "],
  [/\b(samsung|samsun|samsum|sansung)\b/g, " samsung "],
  [/\b(carro|vehiculo|auto|automovil|car)\b/g, " vehiculo "],
];

export function normalizeSearchText(value: string) {
  return SEARCH_ALIASES.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    normalizeText(value).replace(/[^a-z0-9]+/g, " "),
  )
    .replace(/\b(?:de|del|para|el|la|las|los|con|en)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function editDistance(left: string, right: string) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const above = previous[j];
      previous[j] = Math.min(
        previous[j] + 1,
        previous[j - 1] + 1,
        diagonal + (left[i - 1] === right[j - 1] ? 0 : 1),
      );
      diagonal = above;
    }
  }
  return previous[right.length];
}

function tokenMatches(queryToken: string, candidateToken: string) {
  if (/\d/.test(queryToken) || /\d/.test(candidateToken)) return queryToken === candidateToken;
  if (queryToken === candidateToken || (queryToken.length >= 3 && candidateToken.startsWith(queryToken))) return true;
  if (queryToken.length < 5 || candidateToken.length < 5 || Math.abs(queryToken.length - candidateToken.length) > 1) return false;
  return editDistance(queryToken, candidateToken) <= 1;
}

const WATCH_ACCESSORY = /\b(?:protector(?:es)?|micas?|laminas?|nano\s*polimeros?|nano\s*shield|hidrogel|vidrios?|cargadores?|chargers?|cables?|correas?|straps?|case|cover|fundas?|display stand|estuches?|band(?:s)? for|banda(?:s)? (?:de|para)(?: el)? reloj|(?:leather|silicone|nylon|replacement) band(?:s)?)\b/;

export function isRetailWatch(product: CatalogProduct) {
  const record = getCurrentInventory(product.sku);
  const category = normalizeText(record?.category || "");
  if (/^(?:nanopolimero|vidrio templado|proteccion de pantalla|cobertores|empaque|merchandising)\b/.test(category)) return false;
  const name = normalizeText([product.producto, record?.description].join(" ")).replace(/[^a-z0-9]+/g, " ");
  if (WATCH_ACCESSORY.test(name) || WATCH_ACCESSORY.test(normalizeText(record?.subcategory || ""))) return false;
  return /\b(?:smart\s*watch(?:es)?|watch|reloj(?:es)?|fitness tracker|smart band|pulsera inteligente)\b/.test(name)
    || category === "reloj inteligente";
}

export function scoreProductSearch(product: CatalogProduct, query: string) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return 1;
  const compactIdentifier = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const identifier = compactIdentifier(query);
  if (/\d/.test(identifier) && [product.sku, product.extradata?.upc]
    .some((code) => code && compactIdentifier(String(code)) === identifier)) return 1000;
  const name = preferredProductName(product);
  const identity = normalizeText(name).replace(/[^a-z0-9]+/g, " ");
  const request = normalizeText(query).replace(/[^a-z0-9]+/g, " ");
  // Compatibility copy and broad category tags are not evidence of a product's own type.
  const powerBank = /\b(?:power\s*banks?|baterias? (?:externas?|portatil(?:es)?)|cargador(?:es)? portatil(?:es)?)\b/;
  const screen = /\b(?:micas?|vidrios? templados?|protector(?:es)? de pantalla|screen protectors?|tempered glass)\b/;
  const screenProduct = /\b(?:vidrios?|micas?|laminas?|hidrogel|nanopolimero|screen protectors?|tempered glass|protector(?:es)? de pantalla)\b/;
  if (powerBank.test(request) && !powerBank.test(identity)) return 0;
  if (screen.test(request) &&
      (!screenProduct.test(identity) || /\b(?:forros?|fundas?|carcasas?|cases?|cobertores?|camaras?|lente|lens)\b/.test(identity))) return 0;
  const watchQuery = normalizedQuery.split(" ").includes("smartwatch") && !WATCH_ACCESSORY.test(request);
  if (watchQuery && !isRetailWatch(product)) return 0;

  const inventory = getCurrentInventory(product.sku);
  const direct = normalizeSearchText([name, product.producto, inventory?.description, product.marca_producto?.marca, product.extradata?.modelId].join(" "));
  const supporting = normalizeSearchText(
    [
      product.sku,
      product.descripcion,
      product.Subcategorias,
      inventory?.subcategory,
      product.extradata?.upc,
      Array.isArray(product.extradata?.tags) ? product.extradata?.tags.join(" ") : product.extradata?.tags,
      Array.isArray(product.extradata?.searchAliases) ? product.extradata?.searchAliases.join(" ") : product.extradata?.searchAliases,
      ...(product.categorias || []),
    ].join(" "),
  );

  const primaryTokens = new Set(direct.split(" "));
  const secondaryTokens = new Set(supporting.split(" "));
  let score = ` ${direct} `.includes(` ${normalizedQuery} `) ? 45 : 0;
  for (const token of new Set(normalizedQuery.split(" "))) {
    if (primaryTokens.has(token)) score += 16;
    else if (watchQuery && token === "smartwatch") score += 12;
    else if ([...primaryTokens].some(candidate => tokenMatches(token, candidate))) score += 8;
    else if (secondaryTokens.has(token)) score += 4;
    else if ([...secondaryTokens].some(candidate => tokenMatches(token, candidate))) score += 1;
    else return 0;
  }
  return score;
}

export function matchesProductSearch(product: CatalogProduct, query: string) {
  return scoreProductSearch(product, query) > 0;
}

export function productSearchTerms(product: CatalogProduct) {
  const aliases = product.extradata?.searchAliases;
  const tags = product.extradata?.tags;
  return [...new Set([
    preferredProductName(product),
    product.marca_producto?.marca,
    ...(product.categorias || []),
    product.Subcategorias,
    ...(Array.isArray(tags) ? tags : String(tags || "").split(",")),
    ...(Array.isArray(aliases) ? aliases : String(aliases || "").split(",")),
  ].map((item) => String(item || "").trim()).filter(Boolean))];
}

export function slugify(value: string) {
  return normalizeText(value)
    .replace(/&/g, " y ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

function cleanProductSlug(value: string, sku?: string) {
  const skuSlug = slugify(sku || "");
  const withoutSku = skuSlug
    ? slugify(value)
        .replace(new RegExp(`(?:^|-)${skuSlug}(?:-|$)`, "g"), "-")
        .replace(/^-+|-+$/g, "")
    : slugify(value);
  const tokens = withoutSku
    .split("-")
    .filter(Boolean);
  const withoutGenericPrefix =
    tokens[0] === "accesorio" && tokens[1] === "tecnologico"
      ? tokens.slice(2)
      : tokens;

  return withoutGenericPrefix
    .filter((token, index, list) => {
      if (index > 0 && token === list[index - 1]) return false;
      if (index > 1 && token === list[index - 2]) return false;
      return true;
    })
    .join("-");
}

export function getValidatedEntry(sku?: string) {
  return sku ? records[String(sku).trim()] : undefined;
}

export function getCurrentInventory(sku?: string, retail = true) {
  return sku ? (retail ? retailInventory : currentInventory).get(String(sku).trim().toUpperCase()) : undefined;
}

export type ProductPromotion = {
  percent: number;
  regularPrice: number;
  promotionalPrice: number;
  label: string;
};

/**
 * Reads the active commercial promotion from the inventory source of truth.
 * We intentionally do not infer discounts from visual labels or product copy.
 */
const MERRY_TECPOINT_ACTIVE = true; // Disable only on request; no scheduled end.
const approvedRetailPrices: Readonly<Partial<Record<string, number>>> = merryTecpointPrices;
// Explicit no-increase exceptions from the prior audited production rollout.
const priceHolds: Readonly<Partial<Record<string, number>>> = merryTecpointPriceHolds;
const LAST_UNITS_DISCOUNT_PERCENT = 15;
export const RETAIL_LIQUIDATION_SLUG = "liquidacion";

export function isRetailLiquidation(product: CatalogProduct) {
  const stock = product.extradata?.inventoryQuantity ?? getCurrentInventory(product.sku)?.stock;
  return product.extradata?.stock !== false && (stock === 1 || stock === 2);
}

export function productPromotion(product: CatalogProduct): ProductPromotion | null {
  if (!MERRY_TECPOINT_ACTIVE) return null;
  const sku = String(product.sku || "").trim().toUpperCase();
  const approved = approvedRetailPrices[sku];
  const regular = Math.round(Number(product.precio?.detalle || 0) * 100);
  if (!Number.isSafeInteger(regular) || regular <= 0) return null;
  const htmlOffer = approved !== undefined;
  // Importing stock must not activate or remove a previously configured price.
  const originalStock = branchBaseStock.get(sku);
  const previousLiquidation = originalStock === undefined
    ? isRetailLiquidation(product)
    : product.extradata?.stock !== false && (originalStock === 1 || originalStock === 2);
  if (!htmlOffer && !previousLiquidation) return null;
  // Offers in the HTML always take precedence; the 15% is never stacked.
  const promotional = htmlOffer
    ? Math.min(approved, priceHolds[sku] ?? approved)
    : Math.round(regular * (100 - LAST_UNITS_DISCOUNT_PERCENT) / 100);
  if (promotional <= 0 || promotional >= regular) return null;
  const percent = htmlOffer
    ? Math.round(10_000 * (regular - promotional) / regular) / 100
    : LAST_UNITS_DISCOUNT_PERCENT;
  return {
    percent,
    regularPrice: regular / 100,
    promotionalPrice: promotional / 100,
    label: htmlOffer || !isRetailLiquidation(product) ? "OFERTA MERRY TECPOINT" : "MERRY TECPOINT · ÚLTIMAS UNIDADES",
  };
}

export function effectiveRetailPrice(product: CatalogProduct) {
  return productPromotion(product)?.promotionalPrice ?? Number(product.precio?.detalle || 0);
}

export function productAddedTime(product: Pick<Product, "fecha_agregado">) {
  if (!product.fecha_agregado) return 0;
  const time = new Date(product.fecha_agregado).getTime();
  return Number.isFinite(time) ? time : 0;
}

/** Products keep their entry date internally, but the storefront only exposes the badge. */
export function isNewProduct(product: Pick<Product, "fecha_agregado">, referenceTime = Date.now()) {
  const addedAt = productAddedTime(product);
  if (!addedAt) return false;
  const age = referenceTime - addedAt;
  const fortyFiveDays = 45 * 24 * 60 * 60 * 1000;
  return age >= 0 && age <= fortyFiveDays;
}

export function approvedCatalogProducts(includeMissingPrice = false, retail = true): Product[] {
  const imageMap = approvedImages as Record<string, string>;
  return [...(retail ? retailInventory : currentInventory).values()].flatMap((inventory) => {
    const sku = String(inventory.sku || "").trim();
    if (!sku || (!includeMissingPrice && inventory.detailPrice <= 0)) {
      return [];
    }
    const exactImage = imageMap[sku];
    const genericImage = missingProductImageFallback(inventory);
    const image = exactImage || genericImage || "/brand/isologo.svg";
    const brand = canonicalBrandName(inventory.brand);
    const product = {
      id: `w40-${sku}`,
      sku,
      producto: inventory.description,
      slug: inventory.slug,
      descripcion: inventory.description,
      categorias: [inventory.category],
      Subcategorias: inventory.subcategory,
      marca_producto: { marca: brand, logo: brandLogo(brand) },
      precio: { detalle: inventory.detailPrice, mayoreo: "bronzePrice" in inventory ? inventory.bronzePrice : 0 },
      imagenes: approvedProductImages(sku, image),
      extradata: {
        upc: inventory.upc,
        stock: inventory.stock > 0,
        inventoryQuantity: inventory.stock,
        imagePending: !exactImage,
        wholesaleEnabled: "bronzePrice" in inventory && inventory.bronzePrice > 0,
        wholesaleCategory: inventory.category,
        ...("dozenPrice" in inventory && Number(inventory.dozenPrice) > 0
          ? { wholesaleDozenPrice: inventory.dozenPrice }
          : {}),
      },
      fecha_agregado: "2026-08-31T00:00:00.000Z",
    } satisfies Product;
    return [enrichProduct(product, retail)];
  });
}

export function isGenericProduct(product: CatalogProduct, retail = true) {
  const inventory = getCurrentInventory(product.sku, retail);
  return normalizeText(inventory?.brand || product.marca_producto?.marca || "") === "varios";
}

function cleanProductName(value: string) {
  return value
    .replace(/^accesorio tecnol[oó]gico\s+/i, "")
    .replace(/\s*\/\s*\/(?:\s*\/)*/g, " / ")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .trim();
}

export function preferredProductName(product: CatalogProduct, retail = true) {
  if (retail && product.extradata?.retailEditorial?.name) return product.extradata.retailEditorial.name;
  const sku = String(product.sku || "").trim().toUpperCase();
  const correction = retail ? retailCorrections[sku]?.name : undefined;
  if (correction) return correction;
  if (product.sku === "HO-10110") {
    return "Soporte universal HOCO Flying para bicicleta y motocicleta";
  }
  const validatedName = getValidatedEntry(product.sku)?.name || "";
  const inventoryName = getCurrentInventory(product.sku, retail)?.description || "";
  const source =
    /(?:\/\s*){2,}/.test(validatedName) && inventoryName
      ? inventoryName
      : validatedName || inventoryName || product.producto;
  const name = cleanProductName(source);
  return retail ? name.replace(/\b(con|ultra)\s+\1\b/gi, "$1").replace(/\bsolicona\b/gi, "silicona") : name;
}

export function preferredProductSlug(product: CatalogProduct, retail = true) {
  if (retail && product.extradata?.retailEditorial?.slug) return product.extradata.retailEditorial.slug;
  const audited = retail ? auditedRetailSlug(String(product.sku || "")) : undefined;
  if (audited) return audited;
  const storedSlug = slugify(product.slug || "");
  const storedSkuSlug = slugify(product.sku || "");
  if (storedSlug && storedSkuSlug && storedSlug.endsWith(`-${storedSkuSlug}`)) {
    return storedSlug;
  }
  const validated = getValidatedEntry(product.sku)?.slug;
  if (validated) {
    const base = cleanProductSlug(preferredProductName(product, false));
    const skuSlug = slugify(product.sku || "");
    const validatedSlug = slugify(validated);
    const preservesCollisionSuffix =
      skuSlug && validatedSlug.endsWith(`-${skuSlug}`);
    return preservesCollisionSuffix ? `${base}-${skuSlug}` : base;
  }

  const sku = normalizeText(product.sku || "");
  const baseName = normalizeText(product.producto || product.slug || "producto");
  const withoutSku = sku
    ? baseName.replace(new RegExp(`(?:^|\\s)${sku.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|\\s)`, "g"), " ")
    : baseName;

  return cleanProductSlug(withoutSku, product.sku) || slugify(product.producto || "producto");
}

function categoryByKeywords(product: CatalogProduct) {
  const text = normalizeText(
    [
      product.producto,
      product.descripcion,
      product.Subcategorias,
      ...(product.categorias || []),
    ].join(" "),
  );

  if (/(carro|vehiculo|automovil|car charger|transmisor fm|dash|soporte.*car)/.test(text)) {
    return "Smart Drive";
  }
  if (/(outdoor|exterior|camping|resistente al agua|impermeable|rugged)/.test(text)) {
    return "Outdoor Pro";
  }
  if (/(bolso|mochila|maletin|organizador|travel|estuche de viaje)/.test(text)) {
    return "Travel & Carry";
  }
  if (/(vidrio|lamina|protector de pantalla|privacy|privacidad|screen protector)/.test(text)) {
    return "Screen Protection";
  }
  if (/(audif|auricular|parlante|bocina|speaker|microfono|audio|sound)/.test(text)) {
    return "Sound Essentials";
  }
  if (/(cargador|cable|power bank|bateria portatil|adaptador|energia|power|usb|lightning)/.test(text)) {
    return "Power & Charge";
  }
  return "Smart Tech";
}

export function officialCategory(product: CatalogProduct, retail = true) {
  if (isGenericProduct(product, retail)) return "Accesorios Genéricos";
  if (retail) {
    if (product.extradata?.retailEditorial?.categories.length) return product.extradata.retailEditorial.categories[0];
    if (isRetailWatch(product)) return "Smart Tech";
    const inventory = getCurrentInventory(product.sku);
    const sourceCategory = normalizeText(inventory?.category || "");
    if (/^(vidrio templado|nanopolimero|proteccion de pantalla)$/.test(sourceCategory)) return "Screen Protection";
    if (sourceCategory === "cobertores") return "Smart Tech";
    if (sourceCategory === "audio") return "Sound Essentials";
  }
  return getValidatedEntry(product.sku)?.category || categoryByKeywords(product);
}

export function categorySlug(category: string) {
  return OFFICIAL_CATEGORIES.find((item) => item.name === category)?.slug || slugify(category);
}

export function normalizeColor(value?: string) {
  if (!value) return "";
  const text = normalizeText(value);
  const aliases: Array<[RegExp, string]> = [
    [/(negro|black|carbon|grafito|space gray)/, "Negro"],
    [/(blanco|white|marfil|crema)/, "Blanco"],
    [/(rojo|red|carmesi|vino|burgundy)/, "Rojo"],
    [/(azul|blue|navy|celeste)/, "Azul"],
    [/(verde|green|olive|oliva|menta)/, "Verde"],
    [/(morado|purple|violeta|lila|lavanda)/, "Morado"],
    [/(rosado|rosa|pink|rose)/, "Rosado"],
    [/(gris|gray|grey|plata|silver)/, "Gris"],
    [/(dorado|gold|champagne)/, "Dorado"],
    [/(naranja|orange)/, "Naranja"],
    [/(amarillo|yellow)/, "Amarillo"],
    [/(transparente|clear|crystal)/, "Transparente"],
    [/(iridiscente|tornasol|multicolor)/, "Multicolor"],
  ];
  return aliases.find(([pattern]) => pattern.test(text))?.[1] || "";
}

export function productColor(product: CatalogProduct & { extradata?: { color?: string } }) {
  return (
    normalizeColor(product.extradata?.color) ||
    normalizeColor(`${product.producto} ${product.descripcion}`)
  );
}

function auditTimestampMillis(value: unknown) {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof value === "object") {
    const timestamp = value as {
      toMillis?: () => number;
      seconds?: number;
      _seconds?: number;
    };
    if (typeof timestamp.toMillis === "function") return timestamp.toMillis();
    const seconds = timestamp.seconds ?? timestamp._seconds;
    if (Number.isFinite(seconds)) return Number(seconds) * 1000;
  }
  return 0;
}

function hasCurrentManualPrice(product: CatalogProduct, flag: "manualDetailPrice" | "manualWholesalePrice") {
  if (!product.extradata?.[flag]) return false;
  const catalogUpdatedAt = new Date(currentCatalog.generatedAt).getTime();
  const productUpdatedAt = auditTimestampMillis(
    (product as CatalogProduct & { updatedAt?: unknown }).updatedAt,
  );
  return !Number.isFinite(catalogUpdatedAt) || productUpdatedAt > catalogUpdatedAt;
}

export function enrichProduct<T extends CatalogProduct>(product: T, retail = true) {
  // Firestore agrega marcas de tiempo de auditoría que Next.js no puede
  // serializar directamente desde getStaticProps/getServerSideProps.
  const serializableProduct = Object.fromEntries(
    Object.entries(product).filter(
      ([key]) => key !== "createdAt" && key !== "updatedAt",
    ),
  ) as T;
  const category = isInternalCatalogProduct(product, retail)
    ? String(product.categorias?.[0] || "Merchandising")
    : officialCategory(product, retail);
  const inventory = getCurrentInventory(product.sku, retail);
  const bronzePrice = inventory && "bronzePrice" in inventory ? Number(inventory.bronzePrice) : undefined;
  const keepManualDetailPrice = hasCurrentManualPrice(product, "manualDetailPrice");
  const keepManualWholesalePrice = hasCurrentManualPrice(product, "manualWholesalePrice");
  const brand = canonicalBrandName(
    inventory?.brand || product.marca_producto?.marca,
  );
  const displayBrand = isGenericProduct(product, retail) ? "Genérico" : brand;
  const auditSku = String(product.sku || "").trim().toUpperCase();
  const correction = retail ? retailCorrections[auditSku] : undefined;
  const verifiedRetailImage = retail ? auditedRetailImage(auditSku) : undefined;
  const hideLegacyImage = correction?.hideLegacyImage && !product.extradata?.manualDetailImage;
  const approvedPrimaryImage = product.extradata?.manualDetailImage
    ? undefined
    : hideLegacyImage
      ? "/brand/isologo.svg"
      : verifiedRetailImage || (approvedImages as Record<string, string>)[product.sku];
  const officialGhostekImage = brand === "Ghostek" && verifiedGhostekSkus.has(product.sku)
    ? approvedPrimaryImage
    : undefined;
  const genericMissingImage = !approvedPrimaryImage && !usableImageUrls(serializableProduct).length
    ? missingProductImageFallback({
        sku: product.sku,
        description: inventory?.description || product.producto || product.descripcion,
        category: inventory?.category || product.categorias?.[0],
        subcategory: inventory?.subcategory || product.Subcategorias,
      })
    : "";
  const synchronizedImages = approvedPrimaryImage
    ? approvedProductImages(product.sku, approvedPrimaryImage)
    : genericMissingImage
      ? approvedProductImages(product.sku, genericMissingImage)
      : product.imagenes;
  return {
    ...serializableProduct,
    ...(synchronizedImages ? { imagenes: synchronizedImages } : {}),
    ...(officialGhostekImage ? { imagenes: approvedProductImages(product.sku, officialGhostekImage) } : {}),
    producto: preferredProductName(product, retail),
    slug: preferredProductSlug(product, retail),
    ...(correction?.description ? { descripcion: correction.description } : {}),
    categorias: [category],
    Subcategorias:
      getValidatedEntry(product.sku)?.subcategory ||
      inventory?.subcategory ||
      product.Subcategorias ||
      "",
    marca_producto: {
      ...(product.marca_producto || {}),
      marca: displayBrand,
      logo: isGenericProduct(product, retail) ? "" : brandLogo(brand),
    },
    precio: {
      ...(product.precio || {}),
      detalle: keepManualDetailPrice
        ? product.precio?.detalle ?? inventory?.detailPrice ?? 0
        : inventory?.detailPrice ?? product.precio?.detalle ?? 0,
      mayoreo: keepManualWholesalePrice
        ? product.precio?.mayoreo ?? bronzePrice ?? 0
        : bronzePrice ?? product.precio?.mayoreo ?? 0,
    },
    extradata: {
      ...(product.extradata || {}),
      ...(correction?.ports ? { especificaciones: { Puertos: correction.ports } } : {}),
      ...(verifiedRetailImage && !product.extradata?.manualDetailImage ? { imagePending: false } : {}),
      upc: inventory?.upc || product.extradata?.upc || "",
      stock: inventory
        ? inventory.stock > 0
        : product.extradata?.stock,
      inventoryQuantity: inventory?.stock ?? product.extradata?.inventoryQuantity,
      ...(genericMissingImage || hideLegacyImage ? { imagePending: true } : {}),
      wholesaleEnabled: product.extradata?.wholesaleEnabled ?? (inventory
        ? inventory.stock > 0 && (bronzePrice ?? 0) > 0
        : undefined),
      ...(
        Number(product.extradata?.wholesaleDozenPrice || 0) > 0
          ? { wholesaleDozenPrice: product.extradata?.wholesaleDozenPrice }
          : inventory && "dozenPrice" in inventory && Number(inventory.dozenPrice) > 0
            ? { wholesaleDozenPrice: inventory.dozenPrice }
            : {}
      ),
    },
  };
}

function completenessScore(product: Product) {
  return 12 - productQualityIssues(product).length;
}

export type ProductQualityIssue =
  | "sku"
  | "upc"
  | "nombre"
  | "slug"
  | "descripcion"
  | "categoria"
  | "marca"
  | "precio"
  | "imagen";

function usableImageUrls(product: Pick<Product, "imagenes">) {
  return Object.values(product.imagenes || {})
    .map((image) => image?.img?.trim())
    .filter((url): url is string =>
      Boolean(
        url &&
          !/default-product|placeholder|sin-imagen|brand\/isologo|generic-deken-3d-5-en-1|generic-nanopolymer-watch-protector/i.test(url) &&
          (/^https?:\/\//i.test(url) || url.startsWith("/")),
      ),
    );
}

export function productQualityIssues(product: Product): ProductQualityIssue[] {
  const issues: ProductQualityIssue[] = [];
  if (!String(product.sku || "").trim()) issues.push("sku");
  if (!String(product.extradata?.upc || "").trim()) issues.push("upc");
  if (!String(product.producto || "").trim()) issues.push("nombre");
  if (!String(product.slug || "").trim()) issues.push("slug");
  if (String(product.descripcion || "").trim().length < 20) issues.push("descripcion");
  if (!Array.isArray(product.categorias) || !product.categorias.some(Boolean)) issues.push("categoria");
  if (!String(product.marca_producto?.marca || "").trim()) issues.push("marca");
  if (!(Number(product.precio?.detalle) > 0)) issues.push("precio");
  if (!usableImageUrls(product).length) issues.push("imagen");
  return issues;
}

export function isPublicProduct(product: Product, retail = true) {
  return (
    (!retail || product.extradata?.retailEditorial?.visible !== false) &&
    productBlockingIssues(product).length === 0 &&
    !isInternalCatalogProduct(product, retail) &&
    !isGenericProduct(product, retail)
  );
}

/** Operational packaging, store displays and explicitly non-sellable SKUs stay in the CRUD only. */
export function isInternalCatalogProduct(product: CatalogProduct, retail = true) {
  const inventory = getCurrentInventory(product.sku, retail);
  const category = normalizeText(inventory?.category || product.categorias?.[0] || "");
  const subcategory = normalizeText(inventory?.subcategory || product.Subcategorias || "");
  const sku = normalizeText(inventory?.sku || product.sku || "");
  const excludedSkus = new Set([
    "mipa109pcmjt011",
    "ipadpro105myjk976np",
    "mipp129csrsss001",
    "mipp105pcmjt011",
    "mipp11csrsss221",
  ]);
  return (
    excludedSkus.has(sku) ||
    sku.startsWith("em-") ||
    // MP identifies operational packaging in the retail catalog only.
    (retail && sku.startsWith("mp")) ||
    category.startsWith("empaque ") ||
    category === "empaque" ||
    category === "merchandising" ||
    (category.includes("merchandising") && subcategory.includes("display"))
  );
}

/** UPC and photography remain visible quality tasks, but do not hide a priced SKU. */
export function productBlockingIssues(product: Product) {
  return productQualityIssues(product).filter(
    (issue) => issue !== "imagen" && issue !== "upc" && issue !== "descripcion",
  );
}

export function deduplicateProducts<T extends Product>(products: T[]) {
  const bySku = new Map<string, T>();
  for (const product of products) {
    const key = normalizeText(product.sku || "") || product.id;
    const existing = bySku.get(key);
    const hasManualImage = Boolean(product.extradata?.manualDetailImage);
    const existingManualImage = Boolean(existing?.extradata?.manualDetailImage);
    const hasManualPrice = Boolean(product.extradata?.manualDetailPrice || product.extradata?.manualWholesalePrice);
    const existingManualPrice = Boolean(existing?.extradata?.manualDetailPrice || existing?.extradata?.manualWholesalePrice);
    if (!existing || (hasManualImage && !existingManualImage) || (hasManualImage === existingManualImage && ((hasManualPrice && !existingManualPrice) || (hasManualPrice === existingManualPrice && completenessScore(product) > completenessScore(existing))))) {
      bySku.set(key, product);
    }
  }
  // UPC is audited in the CRUD but is not a safe deduplication key: W40 contains
  // legitimate variants that share one UPC while keeping distinct SKUs.
  return [...bySku.values()];
}

export function publicCatalog<T extends Product>(products: T[], retail = true) {
  return deduplicateProducts(products).filter(product => isPublicProduct(product, retail));
}

export function publicRetailEditorialCatalog(products: Product[], contents: RetailEditorialMap) {
  return applyRetailEditorials(deduplicateProducts(products), contents).filter(product => isPublicProduct(product));
}
