import compatibilityData from "@/data/wholesale-compatibility-w43.json";
import blackNovemberData from "@/data/black-november-2026.json";
import wholesaleInventory from "@/data/current-catalog-w50.json";
import recoveredMedia from "@/data/recovered-product-media.json";
import { approvedCatalogProducts, publicCatalog } from "@/lib/catalog";
import { cleanCategory, titleFacts } from "@/lib/wholesale-ui/productPresentation";
import { verifiedWholesalePhotos } from "@/lib/wholesale-ui/verifiedProductPhotos";
import { normalizeDevices, reviewedDevices, roundNormalPriceUp, wholesalePricing, type DeviceCompatibility } from "@/lib/wholesale-ui/wholesaleProductRules";
import { Product } from "@/types/ProductTypes";

export type WholesaleProduct = {
  sku: string;
  name: string;
  brand: string;
  category: string;
  image: string;
  thumbnail: string;
  gallery?: string[];
  devices: DeviceCompatibility[];
  classification: string;
  originalPrice: number | null;
  discountPercent: number | null;
  price: number | null;
  retailPrice: number | null;
  dozenPrice: number | null;
  description: string;
  specifications: Record<string, string>;
  subcategory: string;
  upc: string;
  stock: number;
  stockKnown: boolean;
  promotionLabel: "offer" | "last-units" | "";
};

type BlackNovemberOffer = {
  name: string;
  category: string;
  brand: string;
  level: "A1" | "A2" | "B" | "C" | "D" | "E";
  stock: number;
  originalPrice: number;
  finalPrice: number;
  discountPercent: number;
};
const BLACK_NOVEMBER_OFFERS = blackNovemberData as Record<string, BlackNovemberOffer>;
const WHOLESALE_INVENTORY = new Map(
  wholesaleInventory.records.map((record) => [
    record.sku.trim().toUpperCase(),
    record,
  ]),
);
const BLACK_NOVEMBER_START = Date.UTC(2026, 10, 1, 6);
const BLACK_NOVEMBER_END = Date.UTC(2026, 11, 1, 6);
function activeBlackNovemberOffer(sku: string) {
  const now = Date.now();
  return now >= BLACK_NOVEMBER_START && now < BLACK_NOVEMBER_END
    ? BLACK_NOVEMBER_OFFERS[sku.trim().toUpperCase()]
    : undefined;
}

const HIDDEN_WHOLESALE_BRANDS = new Set([
  "crystaltech",
  "itskins",
  "qmadix",
  "tekya",
  "xiaomi",
]);
let cachedProducts: WholesaleProduct[] | undefined;
let cachedFacets: { brands: string[]; categories: string[] } | undefined;
const searchIndex = new Map<string, string>();

function imageFor(product: Product) {
  const recovered = (recoveredMedia as Record<string, { image: string }>)[product.sku];
  return (
    product.extradata?.wholesaleImage ||
    (product.extradata?.manualDetailImage ? product.imagenes?.imagen_01?.img : undefined) ||
    recovered?.image ||
    product.imagenes?.imagen_01?.img ||
    Object.values(product.imagenes || {})[0]?.img ||
    "/brand/isologo.svg"
  );
}

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function canonicalBrand(value: string) {
  const brand = String(value || "TECPOINT").trim();
  const normalized = normalize(brand);
  if (normalized === "deken") return "Dekën";
  if (normalized === "urban sound gear") return "USG";
  return brand;
}

export function wholesaleCatalog(sourceProducts?: Product[]): WholesaleProduct[] {
  if (!sourceProducts && cachedProducts) return cachedProducts;
  const result = publicCatalog(sourceProducts || approvedCatalogProducts(false, false), false)
    .filter(
      (product) => {
        const inventory = WHOLESALE_INVENTORY.get(String(product.sku || "").trim().toUpperCase());
        return (
          Boolean(inventory) &&
          !HIDDEN_WHOLESALE_BRANDS.has(
            normalize(String(product.marca_producto?.marca || "")),
          ) &&
          (activeBlackNovemberOffer(String(product.sku || ""))?.stock ||
            Number(inventory?.stock || 0) > 0) &&
          (Number(inventory?.bronzePrice || 0) > 0 ||
            Boolean(activeBlackNovemberOffer(String(product.sku || "")))) &&
          product.extradata?.wholesaleEnabled !== false
        );
      },
    )
    .map((product) => {
      const inventory = WHOLESALE_INVENTORY.get(String(product.sku || "").trim().toUpperCase())!;
      const rawPrice = Number(inventory.bronzePrice || 0);
      const reference = (compatibilityData as Record<string, { devices?: DeviceCompatibility[]; classification?: string }>)[String(product.sku || "").trim().toLowerCase()];
      const devices = reviewedDevices(
        String(product.producto || ""),
        normalizeDevices(product.extradata?.compatibleDevices ?? reference?.devices),
        [product.extradata?.wholesaleCategory, ...(product.categorias || []), product.Subcategorias].filter(Boolean).join(" "),
      );
      const pricing = wholesalePricing(rawPrice, product.extradata?.wholesalePromotion);
      const blackNovember = activeBlackNovemberOffer(String(product.sku || ""));
      const campaignPricing = blackNovember ? {
        originalPrice: blackNovember.originalPrice,
        discountPercent: blackNovember.discountPercent,
        price: blackNovember.finalPrice,
      } : pricing;
      const promotionLabel: WholesaleProduct["promotionLabel"] =
        blackNovember?.level === "A1" ? "last-units" : blackNovember ? "offer" : "";
      const verifiedPhotos = verifiedWholesalePhotos(product.sku);
      const image = verifiedPhotos?.image ?? imageFor(product);
      const recordedStock = Math.max(0, Number(blackNovember?.stock ?? inventory.stock ?? 0));
      const stockKnown = true;
      return {
        sku: String(product.sku || "").trim(),
        name: String(product.producto || "Producto TECPOINT").trim(),
        brand: canonicalBrand(String(product.marca_producto?.marca || "TECPOINT")),
        category: cleanCategory(String(
          product.extradata?.wholesaleCategory ||
            product.categorias?.[0] ||
            "Otros",
        ).trim(), String(product.producto || ""), String(product.Subcategorias || "")),
        image,
        thumbnail: verifiedPhotos?.thumbnail ?? (product.extradata?.wholesaleThumbnail || image),
        gallery: verifiedPhotos?.gallery ?? Object.values(product.imagenes || {}).map(entry => entry?.img).filter((url): url is string => typeof url === "string" && url.startsWith("/")),
        devices,
        classification: product.extradata?.wholesaleClassification ?? reference?.classification ?? "",
        ...campaignPricing,
        retailPrice: roundNormalPriceUp(Number(inventory.detailPrice || 0)),
        dozenPrice: roundNormalPriceUp(Number(product.extradata?.wholesaleDozenPrice || 0)),
        description: String(product.descripcion || "").trim(),
        specifications: {
          ...titleFacts(String(product.producto || "")),
          ...Object.fromEntries(Object.entries(product.extradata?.especificaciones || {}).filter((entry): entry is [string, string] => typeof entry[1] === "string")),
        },
        subcategory: String(product.Subcategorias || "").trim(),
        upc: String(product.extradata?.upc || "").trim(),
        stock: stockKnown ? recordedStock : 9999,
        stockKnown,
        promotionLabel,
      };
    })
    .sort((left, right) => {
      const brandOrder = left.brand.localeCompare(right.brand, "es");
      return brandOrder || left.name.localeCompare(right.name, "es");
    });
  const includedSkus = new Set(result.map((product) => product.sku.toUpperCase()));
  for (const [sku, offer] of Object.entries(BLACK_NOVEMBER_OFFERS)) {
    if (
      !activeBlackNovemberOffer(sku) ||
      includedSkus.has(sku) ||
      HIDDEN_WHOLESALE_BRANDS.has(normalize(offer.brand)) ||
      offer.stock <= 0
    ) continue;
    result.push({
      sku,
      name: offer.name,
      brand: canonicalBrand(offer.brand),
      category: cleanCategory(offer.category, offer.name, ""),
      image: "/brand/isologo.svg",
      thumbnail: "/brand/isologo.svg",
      gallery: [],
      devices: [],
      classification: "",
      originalPrice: offer.originalPrice,
      discountPercent: offer.discountPercent,
      price: offer.finalPrice,
      retailPrice: null,
      dozenPrice: null,
      description: offer.name,
      specifications: titleFacts(offer.name),
      subcategory: "",
      upc: "",
      stock: offer.stock,
      stockKnown: true,
      promotionLabel: offer.level === "A1" ? "last-units" : "offer",
    });
  }
  result.sort((left, right) => {
    const brandOrder = left.brand.localeCompare(right.brand, "es");
    return brandOrder || left.name.localeCompare(right.name, "es");
  });
  result.forEach((product) => {
    searchIndex.set(product.sku, normalize(`${product.name} ${product.brand} ${product.sku}`));
  });
  if (!sourceProducts) cachedProducts = result;
  return result;
}

export function wholesaleFacets(products = wholesaleCatalog()) {
  if (products === cachedProducts && cachedFacets) return cachedFacets;
  const facets = {
    brands: Array.from(new Set(products.map((product) => product.brand))).sort(
      (a, b) => a.localeCompare(b, "es"),
    ),
    categories: Array.from(
      new Set(products.map((product) => product.category)),
    ).sort((a, b) => a.localeCompare(b, "es")),
  };
  if (products === cachedProducts) cachedFacets = facets;
  return facets;
}

export function filterWholesaleCatalog(
  products: WholesaleProduct[],
  filters: { search?: string; brand?: string; category?: string; liquidation?: boolean },
) {
  const query = normalize(String(filters.search || "").trim());
  return products.filter((product) => {
    if (filters.brand && product.brand !== filters.brand) return false;
    if (filters.category && product.category !== filters.category) return false;
    if (filters.liquidation && product.stock > 2) return false;
    if (!query) return true;
    return (searchIndex.get(product.sku) || normalize(`${product.name} ${product.brand} ${product.sku}`)).includes(query);
  });
}
