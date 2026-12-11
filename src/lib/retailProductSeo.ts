const productFamilies: Array<[RegExp, string]> = [
  [/\b(?:power\s*bank|bateria(?: externa| portatil)|cargador portatil)\b/, "Batería portátil"],
  [/\b(?:car charger|cargador (?:de|para) (?:carro|auto|automovil|vehiculo))\b/, "Cargador para carro"],
  [/\b(?:protector de (?:camara|lente)|vidrio.{0,35}(?:camara|lente)|camera lens protector)\b/, "Protector de cámara"],
  [/\b(?:screen protector|tempered glass|vidrio templado|mica(?: de pantalla)?|protector de pantalla|screen protection film)\b/, "Protector de pantalla"],
  [/\b(?:forro|funda|cobertor|case|cover|carcasa)\b/, "Funda protectora"],
  [/\b(?:audifonos?|auriculares?|headphones?|earbuds?|headsets?)\b/, "Audífonos"],
  [/\b(?:bocina|parlante|altavoz|speaker)\b/, "Parlante"],
  [/\b(?:smart\s*watch|reloj inteligente)\b/, "Reloj inteligente"],
  [/\b(?:wall charger|cargador (?:de|para) pared)\b/, "Cargador de pared"],
];

const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const clean = (value: string) => value.replace(/\s+/g, " ").trim();

export function retailProductSeo({ name, brand = "", sku = "", description = "" }: {
  name: string;
  brand?: string;
  sku?: string;
  description?: string;
}) {
  name = clean(name) || "Producto";
  brand = clean(brand);
  const brandTerms = fold(brand).replace(/[^a-z0-9]/g, "");
  const nameWithBrand = brandTerms && !fold(name).replace(/[^a-z0-9]/g, "").includes(brandTerms)
    ? `${name} · ${brand}` : name;
  // Classify from the actual product name, not broad categories or unrelated search tags.
  const family = productFamilies.find(([pattern]) => pattern.test(fold(name)))?.[1];
  const alternate = family && !fold(name).includes(fold(family)) ? family : undefined;
  const title = alternate && nameWithBrand.length + alternate.length + 3 <= 68
    ? `${nameWithBrand} · ${alternate} | TECPOINT` : `${nameWithBrand} | TECPOINT Honduras`;
  const primary = `${nameWithBrand}${alternate ? ` · ${alternate}` : ""}`;
  const detail = clean(description);
  const identifier = sku && !fold(primary).includes(fold(sku)) ? ` · SKU ${sku}` : "";
  const extra = detail && !fold(detail).includes(fold(name)) && !fold(primary).includes(fold(detail))
    && primary.length + detail.length + identifier.length <= 150 ? `. ${detail}` : "";
  return { title, description: `${primary}${extra}${identifier}.`, alternate };
}
