import { auditedRetailImage } from '@/lib/retailAuditDec09';

// Only these wholesale listings had an inaccurate legacy photo.
export function verifiedWholesalePhotos(sku: string) {
  const key = sku.trim().toUpperCase();
  if (key !== 'HG-16350' && key !== 'KR20121') return undefined;
  const image = auditedRetailImage(key);
  return { image: image ?? '/brand/isologo.svg', thumbnail: image ?? '/brand/isologo.svg', gallery: image ? [image] : [] };
}
