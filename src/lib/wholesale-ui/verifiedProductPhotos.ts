import { auditedRetailImage } from '@/lib/retailAuditDec09';

// Explicit SKU overrides for withdrawn wholesale artwork.
export function verifiedWholesalePhotos(sku: string) {
  const key = sku.trim().toUpperCase();
  if (key !== 'HG-16350' && key !== 'KR20121' && key !== 'HG-14492') return undefined;
  // HyperGear 14492, UPC 633755144929: product-only photo, with no sale graphics.
  const image = key === 'HG-14492'
    ? '/tecpoint-catalog-ui/images/products/HG-14492-white-background.jpg'
    : auditedRetailImage(key);
  return { image: image ?? '/brand/isologo.svg', thumbnail: image ?? '/brand/isologo.svg', gallery: image ? [image] : [] };
}
