import { auditedRetailImage } from '@/lib/retailAuditDec09';

const verifiedWhiteBackground = new Set([
  'HG-14492', 'HO-10101', 'HG-16181', 'HG-15378', 'HG-15644', 'XO-30113',
  'DK-USTA7L8', 'GHOCAS3100', 'HG-15164', 'XO-30173',
]);
// Block campaign or unverified photos in every public wholesale surface,
// including the gallery returned by previously cached API responses.
const photographyPending = new Set(['HG-16285', 'KR20119', 'AS-36416', 'EL-10205']);

export function verifiedWholesalePhotos(sku: string) {
  const key = sku.trim().toUpperCase();
  let image: string | undefined;
  if (verifiedWhiteBackground.has(key)) {
    image = `/tecpoint-catalog-ui/images/products/${key}-white-background.jpg`;
  } else if (key === 'HG-16350' || key === 'KR20121') {
    image = auditedRetailImage(key);
  } else if (!photographyPending.has(key)) {
    return undefined;
  }
  return { image: image ?? '/brand/isologo.svg', thumbnail: image ?? '/brand/isologo.svg', gallery: image ? [image] : [] };
}
