import assert from "node:assert/strict";
import test from "node:test";
import { approvedCatalogProducts, effectiveRetailPrice, getCurrentInventory, preferredProductSlug } from "../src/lib/catalog";
import { auditedRetailImage, auditedRetailRedirects, auditedRetailSku, verifiedRecoveredRetailSkus } from "../src/lib/retailAuditDec09";
import { retailShippingEligibility } from "../src/lib/retailShipping";
import { searchConsoleCanonicalPairs } from "../src/lib/retailSearchConsoleCanonicals";

const retail = new Map(approvedCatalogProducts().map(p => [p.sku, p]));
const wholesale = new Map(approvedCatalogProducts(false, false).map(p => [p.sku, p]));

test("Search Console routes consolidate each verified SKU without chains or wholesale changes", () => {
  assert.equal(new Set(searchConsoleCanonicalPairs.map(([, , canonical]) => canonical)).size, searchConsoleCanonicalPairs.length);
  for (const [sku, duplicate, canonical] of searchConsoleCanonicalPairs) {
    const product = retail.get(sku);
    assert.ok(product, sku);
    assert.equal(auditedRetailSku(canonical), sku);
    assert.equal(auditedRetailRedirects[duplicate], canonical);
    assert.equal(auditedRetailRedirects[canonical], undefined);
    assert.equal(preferredProductSlug({ ...product, slug: duplicate }), canonical);
    if (duplicate.endsWith(`-${sku.toLowerCase()}`)) {
      assert.equal(preferredProductSlug({ ...product, slug: duplicate }, false), duplicate);
    }
  }
});

test("HO-10110 preserves the indexed canonical and redirects the duplicate for the same SKU", () => {
  const canonical = "soporte-universal-hoco-flying-para-bicicleta-y-motocicleta-ho-10110";
  const duplicate = "soporte-para-bici-o-moto-color-rojo-ho-10110";
  const product = retail.get("HO-10110")!;
  assert.equal(auditedRetailSku(canonical), "HO-10110");
  assert.equal(auditedRetailRedirects[duplicate], canonical);
  assert.equal(preferredProductSlug({ ...product, slug: duplicate }), canonical);
  assert.equal(effectiveRetailPrice(product), 650);
});

test("las rutas de Dekën resuelven SKU exacto y conservan el precio del listado", () => {
  for (const [sku, price] of [["DK-C15PRBK", 102], ["DK-C15PRSV", 74]] as const) {
    const product = retail.get(sku)!;
    assert.equal(auditedRetailSku(preferredProductSlug(product)), sku);
    assert.equal(effectiveRetailPrice(product), price);
    assert.doesNotMatch(product.producto + product.descripcion, /iPhone/i);
  }
  assert.equal(auditedRetailRedirects["vidrio-deken-para-camara-de-iphone-16-pro-15-max-black"], retail.get("DK-C15PRBK")?.slug);
  assert.equal(auditedRetailRedirects["vidrio-deken-para-camara-de-iphone-16-pro-15-max-silver"], retail.get("DK-C15PRSV")?.slug);
});

test("se publican solo imágenes verificadas al detalle, preservando precio y stock", () => {
  for (const sku of [...verifiedRecoveredRetailSkus, "HG-16350", "KR20121"]) {
    assert.equal(retail.get(sku)?.imagenes.imagen_01.img, auditedRetailImage(sku));
    assert.notEqual(wholesale.get(sku)?.imagenes.imagen_01.img, auditedRetailImage(sku));
    assert.deepEqual(retail.get(sku)?.precio, wholesale.get(sku)?.precio);
    assert.equal(retail.get(sku)?.extradata?.inventoryQuantity, getCurrentInventory(sku)?.stock);
    assert.equal(wholesale.get(sku)?.extradata?.inventoryQuantity, getCurrentInventory(sku, false)?.stock);
  }
});

test("envío Foneng y Volcano sigue usando el precio efectivo", () => {
  assert.equal(retailShippingEligibility(Math.round(effectiveRetailPrice(retail.get("FN-40107")!) * 100)).missingCents, 17000);
  assert.equal(retailShippingEligibility(Math.round(effectiveRetailPrice(retail.get("XO-30154")!) * 100)).missingCents, 97200);
});
