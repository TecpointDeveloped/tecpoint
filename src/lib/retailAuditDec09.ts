import { searchConsoleCanonicalPairs } from "./retailSearchConsoleCanonicals";

const canonicalBySku: Readonly<Partial<Record<string, string>>> = {
  ...Object.fromEntries(searchConsoleCanonicalPairs.map(([sku, , canonical]) => [sku, canonical])),
  "DK-C15PRBK": "vidrio-deken-para-camara-negro-dk-c15prbk",
  "DK-C15PRSV": "vidrio-deken-para-camara-plateado-dk-c15prsv",
  "HG-15378": "cable-hypergear-flexi-mfi-lightning-blanco-hg-15378",
  "XO-30217": "xo-speaker-colorful-helmet-headsets-with-lighting-led-black",
  "HO-10110": "soporte-universal-hoco-flying-para-bicicleta-y-motocicleta-ho-10110",
};

export function auditedRetailSlug(sku: string) {
  return canonicalBySku[sku.trim().toUpperCase()];
}

export function auditedRetailSku(slug: string) {
  return Object.keys(canonicalBySku).find(sku => canonicalBySku[sku] === slug);
}

export const auditedRetailRedirects: Readonly<Record<string, string>> = {
  ...Object.fromEntries(searchConsoleCanonicalPairs.map(([, duplicate, canonical]) => [duplicate, canonical])),
  "vidrio-deken-para-camara-de-iphone-15-pro-max-6-7-black": canonicalBySku["DK-C15PRBK"]!,
  "vidrio-deken-para-camara-de-iphone-15-pro-max-6-7-silver": canonicalBySku["DK-C15PRSV"]!,
  "vidrio-deken-para-camara-de-iphone-16-pro-15-max-black": canonicalBySku["DK-C15PRBK"]!,
  "vidrio-deken-para-camara-de-iphone-16-pro-15-max-silver": canonicalBySku["DK-C15PRSV"]!,
  "vidrio-deken-para-camara-de-iphone-15-pro-pro-max-6-7-black-dk-c15prbk": canonicalBySku["DK-C15PRBK"]!,
  "vidrio-deken-para-camara-de-iphone-15-pro-pro-max-6-7-silver-dk-c15prsv": canonicalBySku["DK-C15PRSV"]!,
  "hypergear-cable-de-carga-y-sincronizacion-flexi-mfi-lightning-6ft-white-hg-13954": canonicalBySku["HG-15378"]!,
  "soporte-para-bici-o-moto-color-rojo-ho-10110": canonicalBySku["HO-10110"]!,
};

export const RETIRED_XBASE_GOLD_SLUG = "forro-xbase-sparkleline-samsung-galaxy-ultra-dorado";

// Verified on the W43 asset and its exact SKU/model/finish in W50.
export const verifiedRecoveredRetailSkus: ReadonlySet<string> = new Set([
  "GHOCAS2733", "GHOCAS2764", "GHOCAS2765", "GHOCAS2766", "GHOCAS2768",
  "BS-DHKPS26UC", "BS-DHP16PSB", "BS-GSCG-BK", "BS-HI14PMB",
  "BS-MI14PMP", "BS-MI15PMB", "BS-MI15PMC", "BS-MLG-BK", "BS-MLG-CL",
  "BS-MLG-IR", "BS-PI14PMB", "BS-S15PROC", "BS-S15PROR", "BS-S15PROW",
  "BS-V14PRMB", "BS-V16PRBR",
]);

export function auditedRetailImage(sku: string) {
  return verifiedRecoveredRetailSkus.has(sku)
    ? `/images/products/retail-audit-09dic/${sku}.png`
    : retailCorrections[sku]?.image;
}

type Correction = { name?: string; description?: string; image?: string; ports?: string; hideLegacyImage?: boolean };
export const retailCorrections: Readonly<Partial<Record<string, Correction>>> = {
  "DK-C15PRBK": {
    name: "Vidrio protector de cámara Dekën, negro",
    description: "Protector de cámara Dekën en color negro. Consulte la compatibilidad exacta con un asesor antes de comprar.",
  },
  "DK-C15PRSV": {
    name: "Vidrio protector de cámara Dekën, plateado",
    description: "Protector de cámara Dekën en color plateado. Consulte la compatibilidad exacta con un asesor antes de comprar.",
  },
  "KR20121": { image: "/images/products/retail-audit-09dic/KR20121.png" },
  "HG-16350": { image: "/images/products/retail-audit-09dic/HG-16350.png" },
  "HG-15378": {
    name: "Cable HyperGear Flexi MFi Lightning de 6 pies, blanco (HG-15378)",
    description: "Cable HyperGear Flexi MFi Lightning de 6 pies, en color blanco, para carga y sincronización. SKU HG-15378.",
    hideLegacyImage: true,
  },
  "PP-DVPCPD": {
    name: "Cargador de carro PowerPeak USB-C PD y USB-A QC, negro",
    description: "Cargador de carro PowerPeak negro con un puerto USB-C Power Delivery y un puerto USB-A Quick Charge.",
    ports: "1 USB-C PD y 1 USB-A QC",
  },
  "XO-30217": { name: "Audífonos XO para casco de moto con luces LED, negro", description: "Audífonos XO negros para casco de moto con luces LED." },
  "USG-AUDBOOM": { name: "Bocina inalámbrica USG SoundStorm 2 BOOM con luces, negra" },
  "USG-AUDPLAY3": { name: "Bocina Bluetooth USG Play 3 impermeable con luces, negra" },
};
