import type { Product } from "@/types/ProductTypes";

export const BENEFIT_ICONS = ["sparkles", "connection", "shield", "battery", "sound", "compatibility"] as const;
export type BenefitIcon = (typeof BENEFIT_ICONS)[number];
export type EditorialBenefit = { icon: BenefitIcon; title: string; description: string; hidden: boolean };
export type EditorialSpec = { label: string; value: string };
export type EditorialMedia = { url: string; alt: string };
export type RetailEditorial = {
  name: string; brand: string; model: string; shortDescription: string; description: string;
  categories: string[]; subcategory: string; tags: string[]; aliases: string[];
  features: string[]; compatibility: string; specifications: EditorialSpec[]; benefits: EditorialBenefit[];
  showBenefits: boolean; automatic: boolean; images: EditorialMedia[]; videos: EditorialMedia[];
  seoTitle: string; seoDescription: string; slug: string; relatedSkus: string[]; visible: boolean;
};
export type RetailEditorialMap = ReadonlyMap<string, RetailEditorial>;
export const retailSkuKey = (sku: string) => sku.trim().toUpperCase();
export const editorialSlug = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const clean = (v: unknown, max: number) => typeof v === "string" ? v.trim().slice(0, max) : "";
const list = (v: unknown, count = 30, max = 150) => Array.isArray(v)
  ? [...new Set(v.map(item => clean(item, max)).filter(Boolean))].slice(0, count) : [];
const rows = (v: unknown, count: number) => Array.isArray(v)
  ? v.filter((item): item is Record<string, unknown> => item !== null && typeof item === "object" && !Array.isArray(item)).slice(0, count) : [];

function media(v: unknown, video = false): EditorialMedia[] {
  return rows(v, 15).map(item => {
    const url = clean(item.url, 1800);
    if (!url) return null;
    let valid = !video && /^\/(?:images|brand|logos)\/[^\\?#]+$/i.test(url) && !url.includes("..");
    if (!valid) {
      try {
        const parsed = new URL(url);
        valid = parsed.protocol === "https:" && !!parsed.hostname && !parsed.username && !parsed.password &&
          !/\.(?:html?|svgz)(?:$)/i.test(parsed.pathname) && (!video || /\.(?:mp4|webm|mov)$/i.test(decodeURIComponent(parsed.pathname)));
      } catch { valid = false; }
    }
    if (!valid) throw new Error(video ? "Video inválido. Use un enlace HTTPS a MP4, WebM o MOV." : "La imagen debe tener una dirección HTTPS o una ruta de imágenes válida.");
    return { url, alt: clean(item.alt, 180) };
  }).filter((item): item is EditorialMedia => Boolean(item));
}

export function validateEditorial(input: unknown, publish = false): RetailEditorial {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Ficha comercial inválida.");
  const v = input as Record<string, unknown>;
  const slug = editorialSlug(clean(v.slug, 180));
  const name = clean(v.name, 250), brand = clean(v.brand, 120);
  if (publish && (!name || !brand || !slug)) throw new Error("Nombre, marca y slug son obligatorios para publicar.");
  const specs = rows(v.specifications, 60).map(item => ({ label: clean(item.label, 90), value: clean(item.value, 750) }))
    .filter(item => item.label && item.value);
  if (new Set(specs.map(spec => spec.label.toLowerCase())).size !== specs.length) throw new Error("Hay atributos técnicos repetidos.");
  return {
    slug, name, brand, model: clean(v.model, 120), shortDescription: clean(v.shortDescription, 400),
    description: clean(v.description, 8000), categories: list(v.categories, 8), subcategory: clean(v.subcategory, 120),
    tags: list(v.tags), aliases: list(v.aliases), features: list(v.features, 24, 500),
    compatibility: clean(v.compatibility, 1800), specifications: specs,
    benefits: rows(v.benefits, 20).map(item => ({
      icon: BENEFIT_ICONS.includes(item.icon as BenefitIcon) ? item.icon as BenefitIcon : "sparkles" as const,
      title: clean(item.title, 110), description: clean(item.description, 750), hidden: item.hidden === true,
    })).filter(item => item.title && item.description),
    visible: v.visible !== false, automatic: v.automatic !== false, showBenefits: v.showBenefits !== false,
    images: media(v.images), videos: media(v.videos, true),
    seoTitle: clean(v.seoTitle, 120), seoDescription: clean(v.seoDescription, 300),
    relatedSkus: list(v.relatedSkus, 12, 100).map(retailSkuKey),
  };
}

export function editorialFromProduct(product: Product): RetailEditorial {
  return {
    name: product.producto || "", brand: product.marca_producto?.marca || "", model: product.extradata?.modelId || "",
    shortDescription: "", description: product.descripcion || "", categories: product.categorias || [],
    subcategory: product.Subcategorias || "", tags: product.extradata?.tags || [],
    aliases: Array.isArray(product.extradata?.searchAliases) ? product.extradata.searchAliases : String(product.extradata?.searchAliases || "").split(",").map(value => value.trim()).filter(Boolean),
    features: [], compatibility: "", specifications: Object.entries(product.extradata?.especificaciones || {}).map(([label, value]) => ({ label, value })),
    benefits: [], showBenefits: true, automatic: true, visible: true,
    images: Object.keys(product.imagenes || {}).sort().map(key => product.imagenes[key]).filter(item => item?.img).map(item => ({ url: item.img, alt: item.alt || "" })),
    videos: [], seoTitle: "", seoDescription: "", slug: product.slug || "", relatedSkus: [],
  };
}

export function applyRetailEditorial(product: Product, content?: RetailEditorial): Product {
  if (!content) return product;
  return {
    ...product, producto: content.name, slug: content.slug, descripcion: content.description,
    marca_producto: { ...product.marca_producto, marca: content.brand },
    categorias: content.categories.length ? content.categories : product.categorias,
    Subcategorias: content.subcategory,
    imagenes: Object.fromEntries(content.images.map(({ url, alt }, index) => {
      const id = "imagen_" + String(index + 1).padStart(2, "0");
      return [id, { id, img: url, alt }];
    })),
    extradata: {
      ...product.extradata, modelId: content.model, tags: content.tags, searchAliases: content.aliases,
      especificaciones: Object.fromEntries(content.specifications.map(({ label, value }) => [label, value])),
      imagePending: !content.images.length, manualDetailImage: true,
      retailEditorial: { ...content, benefits: content.showBenefits ? content.benefits.filter(item => !item.hidden) : [] },
    },
  };
}

export function applyRetailEditorials(products: Product[], content: RetailEditorialMap): Product[] {
  return products.map(product => applyRetailEditorial(product, content.get(retailSkuKey(product.sku))));
}
