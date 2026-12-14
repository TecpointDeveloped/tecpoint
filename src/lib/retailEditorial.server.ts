import { getFirebaseAdmin } from "@/lib/firebaseAdmin";
import { retailSkuKey, type RetailEditorial } from "@/lib/retailEditorial";

export const EDITORIAL_COLLECTION = "retail_product_editorial";
export const EDITORIAL_SLUGS = "retail_product_editorial_slugs";
export const editorialId = (sku: string) => encodeURIComponent(retailSkuKey(sku));
export type EditorialRecord = {
  sku: string; version?: number;
  published?: RetailEditorial | null;
  draft?: RetailEditorial | null;
  previousSlugs?: string[];
};

// The public renderer reads only approved content. Drafts, authors and history
// are never serialized into storefront props.
export async function getPublicRetailEditorial() {
  const admin = getFirebaseAdmin();
  const contents = new Map<string, RetailEditorial>();
  const routes = new Map<string, string>();
  if (!admin) return { contents, routes };
  const snapshot = await admin.db.collection(EDITORIAL_COLLECTION).where("publishedReady", "==", true)
    .select("sku", "published", "previousSlugs").get();
  for (const doc of snapshot.docs) {
    const data = doc.data() as EditorialRecord;
    if (!data.published || !data.sku) continue;
    contents.set(retailSkuKey(data.sku), data.published);
    for (const slug of [...(data.previousSlugs || []), data.published.slug]) if (slug) routes.set(slug, data.sku);
  }
  return { contents, routes };
}
