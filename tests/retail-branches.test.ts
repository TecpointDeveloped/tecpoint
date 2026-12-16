import assert from "node:assert/strict";
import { test } from "node:test";
import { approvedCatalogProducts, getCurrentInventory, isPublicProduct, productPromotion } from "../src/lib/catalog";
import branches from "../src/data/retail-branch-inventory.json";
import eliezer from "../src/data/retail-inventory-w51.json";
import wholesale from "../src/data/current-catalog-w50.json";

test("el stock de las sucursales se suma solo a detalle, y los precios de Eliezer se conservan", () => {
  const initial = new Map(eliezer.records.map(row=>[row.sku,row]));
  const wholesaleBySku = new Map(wholesale.records.map(row=>[row.sku,row]));
  assert.equal(new Set(branches.records.map(row=>row.sku)).size,branches.records.length);
  for (const row of branches.records) {
    const before = initial.get(row.sku);
    const old = wholesaleBySku.get(row.sku);
    const after = getCurrentInventory(row.sku);
    assert.equal(after?.stock,(before?.stock??0) + row.stock,row.sku);
    assert.equal(after?.detailPrice, before?.detailPrice || old?.detailPrice || ("detailPrice" in row ? row.detailPrice : 0),row.sku);
    assert.deepEqual(getCurrentInventory(row.sku,false),old,row.sku);
  }
  assert.equal(getCurrentInventory("BS-GSCG-CL")?.stock,17);
  assert.equal(getCurrentInventory("BS-GSCG-CL")?.detailPrice,550);
});

test("el stock adicional no activa liquidación para un producto antes agotado", () => {
  const product = approvedCatalogProducts().find(row=>row.sku==="HO-10110")!;
  assert.ok(product.extradata?.stock);
  assert.equal(productPromotion(product),null);
});

test("los SKU de sucursal con datos confirmados son vendibles y mantienen el precio regular de detalle", () => {
  const list = approvedCatalogProducts();
  const product = list.find(row=>row.sku==="GHOLP014");
  assert.ok(product && isPublicProduct(product));
  assert.equal(product.extradata?.inventoryQuantity,10);
  assert.equal(product.precio.detalle,300);
  assert.equal(productPromotion(product),null);
  assert.ok(!approvedCatalogProducts(false,false).some(row=>row.sku==="GHOLP014"));
});
