import { approvedCatalogProducts, deduplicateProducts, effectiveRetailPrice, enrichProduct, isPublicProduct } from "@/lib/catalog";
import { getFirebaseAdmin } from "@/lib/firebaseAdmin";
import type { Product } from "@/types/ProductTypes";

export async function retailQuote(input: unknown) {
  if (!Array.isArray(input) || input.length > 100) throw new Error("Pedido inválido.");
  const requested = input.map((raw) => ({
    sku: typeof raw?.sku === "string" ? raw.sku.trim().toUpperCase() : "",
    quantity: Number(raw?.quantity),
  }));
  if (requested.some(({ sku, quantity }) => !sku || sku.length > 100 || !Number.isSafeInteger(quantity) || quantity < 1)) {
    throw new Error("Hay un producto o una cantidad inválida en tu pedido.");
  }
  const keys = [...new Set(requested.map(({ sku }) => sku))];
  const saved: Product[] = [];
  const admin = getFirebaseAdmin();
  const collection = process.env.NEXT_PUBLIC_DATABASE_NAME;
  if (admin && collection) {
    for (let i = 0; i < keys.length; i += 30) {
      const snapshot = await admin.db.collection(collection).where("sku", "in", keys.slice(i, i + 30)).get();
      saved.push(...snapshot.docs.map(doc => enrichProduct({ ...doc.data(), id: doc.id } as Product)));
    }
  }
  const wanted = new Set(keys);
  const products = deduplicateProducts([
    ...saved,
    ...approvedCatalogProducts().filter(product => wanted.has(product.sku.trim().toUpperCase())),
  ]);
  const bySku = new Map(products.map(product => [product.sku.trim().toUpperCase(), product]));
  const quantities = new Map<string, number>();
  for (const { sku, quantity } of requested) quantities.set(sku, (quantities.get(sku) || 0) + quantity);
  return requested.map(({ sku, quantity }) => {
    const product = bySku.get(sku);
    const publicProduct = product && isPublicProduct(product) ? product : null;
    const cents = publicProduct ? Math.round(effectiveRetailPrice(publicProduct) * 100) : 0;
    const stock = publicProduct?.extradata?.inventoryQuantity;
    const available = Boolean(cents > 0 && publicProduct?.extradata?.stock &&
      (typeof stock !== "number" || stock >= (quantities.get(sku) || 0)));
    return { sku, quantity, name: publicProduct?.producto || sku, unitPrice: cents / 100, lineTotal: cents * quantity / 100, available };
  });
}
