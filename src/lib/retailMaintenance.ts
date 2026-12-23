import type { RetailEditorial, EditorialSpec, EditorialMedia } from "./retailEditorial";

export const isReferenceImage = (url: string) => /generic-deken|generic-nanopolymer/i.test(url);
export const isPlaceholderImage = (url: string) => !url || /isologo|default-product|placeholder|sin-imagen/i.test(url);
export const isProductPhoto = (url: string) => !isPlaceholderImage(url) && !isReferenceImage(url) && /^(https?:\/\/|\/)/i.test(url);
export const maintenanceBrand = (brand: string) => brand.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
export const maintenanceExcludedBrand = (brand: string) => /^(?:varios|genericos?|generic|sin marca|unbranded|no brand|n\/a|fletes)?$/.test(maintenanceBrand(brand));
export const maintenanceFlags = (content: RetailEditorial) => ({
  photo: !content.images.some(i => isProductPhoto(i.url)) && !content.images.some(i => isReferenceImage(i.url)),
  reference: !content.images.some(i => isProductPhoto(i.url)) && content.images.some(i => isReferenceImage(i.url)),
  attributes: !content.specifications.some(s => s.label.trim() && s.value.trim()),
});

export function parseMaintenanceAttributes(value: string): EditorialSpec[] {
  const lines = value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines.length > 60) throw new Error("Máximo 60 atributos por ficha.");
  const seen = new Set<string>();
  return lines.map(line => {
    const colon = line.indexOf(":");
    const label = line.slice(0, colon).trim(), val = line.slice(colon + 1).trim();
    if (colon <= 0 || !label || !val || label.length > 90 || val.length > 750)
      throw new Error("Escribí cada atributo como Nombre: Valor (máximo 90/750 caracteres).");
    const key = maintenanceBrand(label);
    if (seen.has(key)) throw new Error("Hay atributos repetidos.");
    seen.add(key);
    return { label, value: val };
  });
}

export function mergeMaintenanceContent(base: RetailEditorial, photos: EditorialMedia[], specs: EditorialSpec[]): RetailEditorial {
  const current = base.images.filter(image => isProductPhoto(image.url));
  const images = photos.length ? [...photos, ...current.filter(image => !photos.some(p => p.url === image.url))] : base.images;
  if (images.length > 15) throw new Error("La ficha admite hasta 15 fotos. Quitá imágenes desde el editor completo.");
  const replacements = new Set(specs.map(spec => maintenanceBrand(spec.label)));
  const specifications = specs.length ? [...base.specifications.filter(s => !replacements.has(maintenanceBrand(s.label))), ...specs] : base.specifications;
  if (specifications.length > 60) throw new Error("La ficha admite hasta 60 atributos.");
  return { ...base, images, specifications };
}
