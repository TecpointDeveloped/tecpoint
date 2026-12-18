import assert from "node:assert/strict";
import { test } from "node:test";
import { approvedCatalogProducts, isInternalCatalogProduct, isPublicProduct, publicCatalog, publicRetailEditorialCatalog } from "../src/lib/catalog";
import { editorialFromProduct } from "../src/lib/retailEditorial";

test("MP packaging is never visible for retail, including a published editorial override", () => {
  const base = approvedCatalogProducts().find(p => isPublicProduct(p))!;
  assert.ok(base);
  for (const sku of ["MP-TEST", "mp123", " MP123 ", "MpTEST"]) {
    const product = { ...base, id: sku, sku, slug: "test-packaging", producto:"Producto de prueba" };
    assert.equal(isInternalCatalogProduct(product), true);
    assert.equal(isPublicProduct(product), false);
    assert.equal(publicCatalog([product]).length, 0);
    assert.equal(publicRetailEditorialCatalog([product], new Map([[sku.trim().toUpperCase(), { ...editorialFromProduct(product), visible: true }]])).length, 0);
    assert.equal(isInternalCatalogProduct(product, false), false);
  }
  assert.equal(isInternalCatalogProduct({ ...base, sku: "AMP-TEST" }), false);
});
