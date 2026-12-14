import type { NextApiRequest, NextApiResponse } from "next";
import { FieldValue, type Firestore, type Transaction } from "firebase-admin/firestore";
import { getFirebaseAdmin } from "@/lib/firebaseAdmin";
import { isAdminEmail } from "@/lib/adminAccess";
import { approvedCatalogProducts, enrichProduct, isPublicProduct, OFFICIAL_CATEGORIES, preferredProductSlug } from "@/lib/catalog";
import { auditedRetailRedirects } from "@/lib/retailAuditDec09";
import { applyRetailEditorial, editorialFromProduct, editorialSlug, retailSkuKey, validateEditorial, type RetailEditorial } from "@/lib/retailEditorial";
import { EDITORIAL_COLLECTION, EDITORIAL_SLUGS, editorialId, type EditorialRecord } from "@/lib/retailEditorial.server";
import { readRetailEditorialImport } from "@/lib/retailEditorialImport.server";
import type { Product } from "@/types/ProductTypes";

export const config = { api: { bodyParser: { sizeLimit: "3mb" } } };
const str = (value: unknown, max = 200) => typeof value === "string" ? value.trim().slice(0, max) : "";
class EditorError extends Error { constructor(message: string, readonly status = 400) { super(message); } }

async function baseCatalog(db: Firestore, collection: string) {
  const products = new Map(approvedCatalogProducts().map(p => [retailSkuKey(p.sku), p]));
  const snapshot = await db.collection(collection).get();
  const taken = new Map<string, string>();
  for (const row of snapshot.docs) {
    const product = row.data() as Product;
    if (!str(product.sku)) continue;
    const sku = retailSkuKey(product.sku);
    const composed = enrichProduct({ ...product, id: row.id, fecha_agregado: null });
    const old = products.get(sku);
    if (!old || old.id.startsWith("w40-") || row.data().slug === preferredProductSlug(composed)) products.set(sku, composed);
    taken.set(preferredProductSlug(composed), sku);
    const stored = editorialSlug(str(product.slug));
    if (stored) taken.set(stored, sku);
  }
  for (const product of products.values()) taken.set(preferredProductSlug(product), retailSkuKey(product.sku));
  return { products, taken };
}

async function readRecord(transaction: Transaction, db: Firestore, sku: string) {
  const ref = db.collection(EDITORIAL_COLLECTION).doc(editorialId(sku));
  const snap = await transaction.get(ref);
  return { ref, record: (snap.data() || { sku, version: 0 }) as EditorialRecord };
}

export async function saveRetailEditorial(
  db: Firestore, product: Product, content: RetailEditorial, publish: boolean,
  expectedVersion: number, actor: string, baseSlugs: Map<string, string>,
) {
  const sku = retailSkuKey(product.sku);
  if (publish && content.visible && !isPublicProduct(applyRetailEditorial(product, content))) {
    throw new EditorError("El producto no cumple las condiciones de venta. Puede guardar el borrador o publicar como oculto.");
  }
  if (publish && (content.slug in auditedRetailRedirects || (baseSlugs.has(content.slug) && baseSlugs.get(content.slug) !== sku))) {
    throw new EditorError("El slug ya está reservado por otro producto o una redirección.", 409);
  }
  return db.runTransaction(async transaction => {
    const { ref, record } = await readRecord(transaction, db, sku);
    const version = record.version || 0;
    if (!Number.isSafeInteger(expectedVersion) || version !== expectedVersion)
      throw new EditorError("Esta ficha cambió desde que se abrió. Recargue para comparar y vuelva a guardar.", 409);
    const oldSlug = record.published?.slug || preferredProductSlug(product);
    const aliases = [...new Set([...(record.previousSlugs || []), ...(oldSlug ? [oldSlug] : [])])].filter(slug => slug !== content.slug);
    if (publish && aliases.length > 100) throw new EditorError("La ficha ya alcanzó el límite de URLs anteriores.");
    if (publish) {
      const registry = db.collection(EDITORIAL_SLUGS);
      const slugs = [content.slug, ...aliases];
      const locks = await Promise.all(slugs.map(slug => transaction.get(registry.doc(slug))));
      if (locks.some(lock => lock.exists && lock.data()?.sku !== sku)) throw new EditorError("Otro producto usa este slug o ya lo usó antes.", 409);
      for (const slug of slugs) transaction.set(registry.doc(slug), { sku });
    }
    const nextVersion = version + 1;
    transaction.set(ref, {
      sku, version: nextVersion, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor,
      ...(publish ? { published: content, publishedReady: true, draft: null, previousSlugs: aliases } : { draft: content }),
    }, { mergeFields: publish ? ["sku", "version", "updatedAt", "updatedBy", "published", "publishedReady", "draft", "previousSlugs"] :
      ["sku", "version", "updatedAt", "updatedBy", "draft"] });
    transaction.create(ref.collection("history").doc(String(nextVersion)), {
      version: nextVersion, content, action: publish ? "publicar" : "borrador", actor, date: FieldValue.serverTimestamp(),
    });
    return { version: nextVersion, slug: publish ? content.slug : oldSlug, oldSlug, aliases };
  });
}

async function revalidate(res: NextApiResponse, slugs: string[], categories: string[]) {
  const paths = [...new Set([
    ...slugs.filter(Boolean).map(slug => "/shop/" + slug),
    ...OFFICIAL_CATEGORIES.filter(c => categories.includes(c.name)).map(c => "/categories/" + c.slug),
  ])].slice(0, 8);
  const results = await Promise.allSettled(paths.map(path => res.revalidate(path)));
  return results.every(result => result.status === "fulfilled");
}

function csvCell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  const admin = getFirebaseAdmin();
  const token = req.headers.authorization?.match(/^Bearer ([^ ]+)$/i)?.[1];
  const identity = admin && token ? await admin.auth.verifyIdToken(token, true).catch(() => null) : null;
  if (!admin || !identity?.email || !isAdminEmail(identity.email)) return res.status(403).json({ error: "Acceso administrativo requerido." });
  if (!["GET", "POST"].includes(req.method || "")) {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Método no permitido." });
  }
  const collection = process.env.NEXT_PUBLIC_DATABASE_NAME;
  if (!collection) return res.status(503).json({ error: "Catálogo no configurado." });

  try {
    const { products, taken } = await baseCatalog(admin.db, collection);
    const getSku = (value: unknown) => {
      const sku = retailSkuKey(str(value, 100));
      const product = products.get(sku);
      if (!product) throw new EditorError("SKU no encontrado.", 404);
      return { sku, product, ref: admin.db.collection(EDITORIAL_COLLECTION).doc(editorialId(sku)) };
    };
    if (req.method === "GET" && req.query.sku) {
      const { sku, product, ref } = getSku(req.query.sku);
      const [recordSnap, versions] = await Promise.all([ref.get(), ref.collection("history").orderBy("version", "desc").limit(25).get()]);
      const current = recordSnap.data() as EditorialRecord | undefined;
      const versionsList = versions.docs.map(doc => {
        const version = doc.data();
        return { version: version.version, by: version.actor, at: version.date?.toDate?.().toISOString() || "", action: version.action };
      });
      return res.json({
        sku, id: product.id, version: current?.version || 0, mode: current?.draft ? "draft" : current?.published ? "published" : "legacy",
        form: current?.draft || current?.published || editorialFromProduct(product),
        permalink: "/shop/" + (current?.published?.slug || preferredProductSlug(product)),
        commercial: { upc: product.extradata?.upc || "", price: product.precio?.detalle || 0, quantity: product.extradata?.inventoryQuantity ?? null },
        history: versionsList,
      });
    }
    if (req.method === "GET") {
      const records = await admin.db.collection(EDITORIAL_COLLECTION).get();
      const overlays = new Map(records.docs.map(doc => [doc.id, doc.data() as EditorialRecord]));
      const q = str(req.query.query).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const filter = str(req.query.filter, 40);
      const category = str(req.query.category, 150), subcategory = str(req.query.subcategory, 150);
      const items = [...products.values()].map(product => {
        const record = overlays.get(editorialId(product.sku));
        const content = record?.draft || record?.published || editorialFromProduct(product);
        const matchingText = [product.sku, product.extradata?.upc, content.name, content.brand, content.model,
          content.subcategory, ...content.categories].join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        const missing = [
          ...(!content.images.some(i => !/isologo|default-product|placeholder/.test(i.url)) ? ["images"] : []),
          ...(!content.description ? ["description"] : []),
          ...(!content.specifications.length ? ["specifications"] : []),
          ...(!content.benefits.length ? ["benefits"] : []),
          ...(!content.seoTitle || !content.seoDescription ? ["seo"] : []),
        ];
        return { sku: product.sku, name: content.name, brand: content.brand, categories: content.categories, subcategory: content.subcategory, model: content.model,
          missing, state: record?.draft ? "Borrador" : record?.published?.visible === false ? "Oculto" : "Publicado", content, matchingText };
      });
      const listed = items.filter(item =>
        (!category || item.categories.includes(category)) && (!subcategory || item.subcategory === subcategory) &&
        (!filter || item.missing.includes(filter)) &&
        (!q || q.split(/\s+/).every(token => item.matchingText.includes(token))
          || (q.length >= 4 && item.sku.replace(/[^a-z0-9]/gi, "").toLowerCase() === q.replace(/[^a-z0-9]/g, ""))),
      ).sort((a,b) => a.name.localeCompare(b.name, "es"));
      if (req.query.download === "csv") {
        const lines = ["SKU,Nombre,Marca,Modelo,Descripcion,Descripcion corta,Categorias,Subcategoria,Tags,Alias,Compatibilidad,SEO titulo,SEO descripcion"];
        for (const item of listed) {
          const c = item.content;
          lines.push([item.sku, c.name, c.brand, c.model, c.description, c.shortDescription, c.categories.join("|"), c.subcategory,
            c.tags.join("|"), c.aliases.join("|"), c.compatibility, c.seoTitle, c.seoDescription].map(csvCell).join(","));
        }
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", 'attachment; filename="tecpoint-catalogo-comercial.csv"');
        return res.send("\uFEFF" + lines.join("\r\n"));
      }
      const pages = Math.max(1, Math.ceil(listed.length / 25));
      const page = Math.min(pages, Math.max(1, Math.floor(Number(req.query.page)) || 1));
      return res.json({ total: listed.length, page, pages,
        categories: [...new Set(items.flatMap(i => i.categories))].sort(),
        subcategories: [...new Set(items.filter(i => !category || i.categories.includes(category)).map(i => i.subcategory).filter(Boolean))].sort(),
        items: listed.slice((page - 1) * 25, page * 25).map(({ content: _c, matchingText: _t, ...item }) => item),
      });
    }
    const action = str(req.body?.action, 40);
    if (action === "preview-import" || action === "apply-import") {
      const incoming = await readRetailEditorialImport(req.body);
      const output = [];
      for (const row of incoming) {
        if (row.error) { output.push(row); continue; }
        try {
          const { sku, product, ref } = getSku(row.sku);
          const current = (await ref.get()).data() as EditorialRecord | undefined;
          const baseline = current?.draft || current?.published || editorialFromProduct(product);
          const content = validateEditorial({ ...baseline, ...row.patch });
          const expected = current?.version || 0;
          const changed = Object.keys(row.patch).filter(key => {
            const field = key as keyof RetailEditorial;
            return JSON.stringify(content[field]) !== JSON.stringify(baseline[field]);
          });
          const differences = changed.map(key => {
            const field = key as keyof RetailEditorial;
            return { field: key, before: String(baseline[field] ?? "").slice(0, 170), after: String(content[field] ?? "").slice(0, 170) };
          });
          if (!changed.length) { output.push({ sku, changed, version: expected }); continue; }
          if (action === "apply-import") await saveRetailEditorial(admin.db, product, content, false, req.body?.versions?.[sku], identity.email, taken);
          output.push({ sku, changed, differences, version: expected, saved: action === "apply-import" });
        } catch (error) {
          output.push({ sku: row.sku, error: error instanceof EditorError ? error.message : "No se pudo aplicar la fila." });
        }
      }
      return res.json({ rows: output });
    }
    const { product, ref } = getSku(req.body?.sku);
    if (action === "restore") {
      const version = Number(req.body?.restoreVersion);
      if (!Number.isSafeInteger(version) || version < 1) throw new EditorError("Versión inválida.");
      const history = await ref.collection("history").doc(String(version)).get();
      if (!history.exists) throw new EditorError("La versión no existe.", 404);
      return res.json(await saveRetailEditorial(admin.db, product, validateEditorial(history.data()?.content), false,
        req.body?.version, identity.email, taken));
    }
    if (action !== "save-draft" && action !== "publish") throw new EditorError("Acción desconocida.");
    const publish = action === "publish";
    const content = validateEditorial(req.body?.content, publish);
    const result = await saveRetailEditorial(admin.db, product, content, publish, req.body?.version, identity.email, taken);
    const refreshed = publish ? await revalidate(res, [result.slug, result.oldSlug], [...product.categorias, ...content.categories]) : true;
    return res.json({ ...result, refreshed, published: publish });
  } catch (error) {
    if (error instanceof EditorError) return res.status(error.status).json({ error: error.message });
    // Validation errors can be shown without including Firebase's internal details.
    if (error instanceof Error && !("code" in error)) return res.status(400).json({ error: error.message });
    return res.status(500).json({ error: "No fue posible completar la operación. Los cambios del formulario siguen disponibles." });
  }
}
