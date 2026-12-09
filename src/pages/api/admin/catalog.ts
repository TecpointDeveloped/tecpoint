import type { NextApiRequest, NextApiResponse } from "next";
import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdmin } from "@/lib/firebaseAdmin";
import { approvedCatalogProducts, productBlockingIssues, productQualityIssues } from "@/lib/catalog";
import { pendingW34DraftProducts } from "@/lib/w34Drafts";
import type { Product } from "@/types/ProductTypes";
import { isAdminEmail } from "@/lib/adminAccess";

async function requireAdmin(req: NextApiRequest) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const admin = getFirebaseAdmin();
  if (!admin) return null;
  const decoded = await admin.auth.verifyIdToken(token);
  return isAdminEmail(decoded.email) ? admin : null;
}

function text(value: unknown, max = 5000) {
  return String(value ?? "").trim().slice(0, max);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const admin = await requireAdmin(req);
    if (!admin) return res.status(403).json({ error: "Acceso administrativo requerido." });
    const collectionName = process.env.NEXT_PUBLIC_DATABASE_NAME;
    if (!collectionName) return res.status(503).json({ error: "Colección de productos no configurada." });

    if (req.method === "GET") {
      const snapshot = await admin.db.collection(collectionName).get();
      const products = snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() } as Product));
      const skuCounts = new Map<string, number>();
      const upcCounts = new Map<string, number>();
      products.forEach((product) => {
        const sku = text(product.sku).toLowerCase();
        const upc = text(product.extradata?.upc).replace(/\s+/g, "");
        if (sku) skuCounts.set(sku, (skuCounts.get(sku) || 0) + 1);
        if (upc) upcCounts.set(upc, (upcCounts.get(upc) || 0) + 1);
      });
      const items = products.map((product) => {
        const issues = productQualityIssues(product);
        const sku = text(product.sku).toLowerCase();
        const upc = text(product.extradata?.upc).replace(/\s+/g, "");
        const duplicates = [
          ...(sku && (skuCounts.get(sku) || 0) > 1 ? ["sku"] : []),
          ...(upc && (upcCounts.get(upc) || 0) > 1 ? ["upc"] : []),
        ];
        return { ...product, issues, duplicates, publicReady: productBlockingIssues(product).length === 0 && duplicates.length === 0 };
      });
      const filter = text(req.query.filter, 30) || "incomplete";
      const search = text(req.query.query, 160).toLowerCase();
      const pageSize = Math.min(60, Math.max(10, Number(req.query.pageSize) || 30));
      const requestedPage = Math.max(1, Number(req.query.page) || 1);
      const filtered = items.filter((item) => {
        const matchesFilter = filter === "all"
          || (filter === "ready" && item.publicReady)
          || (filter === "incomplete" && item.issues.length > 0)
          || (filter === "duplicates" && item.duplicates.length > 0)
          || (filter === "wholesale" && (item.extradata?.wholesaleEnabled || Number(item.precio?.mayoreo) > 0));
        const haystack = `${item.sku || ""} ${item.producto || ""} ${item.extradata?.upc || ""} ${item.marca_producto?.marca || ""} ${item.extradata?.wholesaleCategory || ""}`.toLowerCase();
        return matchesFilter && (!search || haystack.includes(search));
      });
      const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
      const page = Math.min(requestedPage, totalPages);
      const pageItems = filtered.slice((page - 1) * pageSize, page * pageSize);
      return res.status(200).json({
        summary: {
          total: items.length,
          ready: items.filter((item) => item.publicReady).length,
          incomplete: items.filter((item) => item.issues.length > 0).length,
          duplicates: items.filter((item) => item.duplicates.length > 0).length,
          wholesale: items.filter((item) => item.extradata?.wholesaleEnabled === true || Number(item.precio?.mayoreo) > 0).length,
        },
        items: pageItems,
        pagination: { page, pageSize, totalItems: filtered.length, totalPages },
      });
    }

    if (req.method === "POST" && ["syncW34", "syncW34Drafts", "syncW35", "syncW40"].includes(req.body?.action)) {
      const approved = req.body.action === "syncW34Drafts"
        ? pendingW34DraftProducts()
        : approvedCatalogProducts(req.body.action === "syncW35" || req.body.action === "syncW40", false);
      const snapshot = await admin.db.collection(collectionName).get();
      const existingBySku = new Map(
        snapshot.docs
          .map((document) => [text(document.data().sku).toLowerCase(), document] as const)
          .filter(([sku]) => Boolean(sku)),
      );
      let created = 0;
      let updated = 0;
      const operations = approved.map((product) => {
        const skuKey = text(product.sku).toLowerCase();
        const existing = existingBySku.get(skuKey);
        const prefix = req.body.action === "syncW34Drafts" ? "w34-draft" : req.body.action === "syncW40" ? "w40" : req.body.action === "syncW35" ? "w35" : "w34";
        const documentId = `${prefix}-${text(product.sku, 100).replace(/[^a-z0-9_-]+/gi, "-")}`;
        const reference = existing?.ref || admin.db.collection(collectionName).doc(documentId);
        const existingData = existing?.data() as Product | undefined;
        const payload = {
          sku: product.sku,
          producto: product.producto,
          slug: product.slug,
          descripcion: product.descripcion,
          categorias: product.categorias,
          Subcategorias: product.Subcategorias,
          marca_producto: product.marca_producto,
          precio: {
            ...product.precio,
            ...(existingData?.extradata?.manualDetailPrice ? { detalle: existingData.precio?.detalle } : {}),
            ...(existingData?.extradata?.manualWholesalePrice ? { mayoreo: existingData.precio?.mayoreo } : {}),
          },
          imagenes: existingData?.extradata?.manualDetailImage ? existingData.imagenes : product.imagenes,
          extradata: {
            ...product.extradata,
            ...(existingData?.extradata?.manualDetailPrice ? { manualDetailPrice: true } : {}),
            ...(existingData?.extradata?.manualWholesalePrice ? { manualWholesalePrice: true } : {}),
            ...(existingData?.extradata?.manualDetailImage ? { manualDetailImage: true, imagePending: false } : {}),
            ...(typeof existingData?.extradata?.wholesaleEnabled === "boolean" ? { wholesaleEnabled: existingData.extradata.wholesaleEnabled } : {}),
            ...(existingData?.extradata?.wholesaleCategory ? { wholesaleCategory: existingData.extradata.wholesaleCategory } : {}),
            ...(existingData?.extradata?.wholesaleImage ? { wholesaleImage: existingData.extradata.wholesaleImage } : {}),
          },
          fecha_agregado: product.fecha_agregado,
          updatedAt: FieldValue.serverTimestamp(),
          ...(!existing ? { createdAt: FieldValue.serverTimestamp() } : {}),
        };
        if (existing) updated += 1;
        else created += 1;
        return { reference, payload };
      });
      for (let offset = 0; offset < operations.length; offset += 400) {
        const batch = admin.db.batch();
        operations.slice(offset, offset + 400).forEach(({ reference, payload }) => batch.set(reference, payload, { merge: true }));
        await batch.commit();
      }
      return res.status(200).json({ ok: true, total: approved.length, created, updated });
    }

    if (req.method === "PATCH") {
      const id = text(req.body?.id, 200);
      if (!id) return res.status(400).json({ error: "Producto inválido." });
      const reference = admin.db.collection(collectionName).doc(id);
      const before = await reference.get();
      if (!before.exists) return res.status(404).json({ error: "Producto no encontrado." });
      const previous = before.data() as Product;
      const updates: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
      if ("producto" in req.body) updates.producto = text(req.body.producto, 250);
      if ("slug" in req.body) updates.slug = text(req.body.slug, 300);
      if ("descripcion" in req.body) updates.descripcion = text(req.body.descripcion, 8000);
      if ("categoria" in req.body) updates.categorias = [text(req.body.categoria, 120)];
      if ("subcategoria" in req.body) updates.Subcategorias = text(req.body.subcategoria, 120);
      if ("marca" in req.body) updates["marca_producto.marca"] = text(req.body.marca, 120);
      if ("upc" in req.body) updates["extradata.upc"] = text(req.body.upc, 80);
      if ("color" in req.body) updates["extradata.color"] = text(req.body.color, 80);
      if ("precioDetalle" in req.body) {
        const price = Number(req.body.precioDetalle);
        if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: "Precio de detalle inválido." });
        updates["precio.detalle"] = price;
        if (price !== Number(previous.precio?.detalle)) updates["extradata.manualDetailPrice"] = true;
      }
      if ("precioMayoreo" in req.body) {
        const price = Number(req.body.precioMayoreo);
        if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: "Precio de mayoreo inválido." });
        updates["precio.mayoreo"] = price;
        if (price !== Number(previous.precio?.mayoreo)) updates["extradata.manualWholesalePrice"] = true;
      }
      if ("wholesaleEnabled" in req.body) updates["extradata.wholesaleEnabled"] = Boolean(req.body.wholesaleEnabled);
      if ("wholesaleCategory" in req.body) updates["extradata.wholesaleCategory"] = text(req.body.wholesaleCategory, 120);
      if ("imagen" in req.body) {
        const image = text(req.body.imagen, 2000);
        if (image !== (previous.imagenes?.imagen_01?.img || "")) {
          updates["imagenes.imagen_01"] = { id: "imagen_01", img: image };
          updates["extradata.manualDetailImage"] = Boolean(image);
          updates["extradata.imagePending"] = !image;
        }
      }
      await reference.update(updates);
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "Método no permitido." });
  } catch (error) {
    console.error("Catalog admin error", error);
    return res.status(500).json({ error: "No fue posible procesar el catálogo." });
  }
}
