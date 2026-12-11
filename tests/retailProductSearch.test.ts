import assert from "node:assert/strict";
import test from "node:test";
import { approvedCatalogProducts, matchesProductSearch } from "../src/lib/catalog";
import { retailProductSeo } from "../src/lib/retailProductSeo";

const catalog = approvedCatalogProducts();

test("matches local product vocabulary without losing SKU, color or device", () => {
  const foneng = catalog.find(p => p.sku === "FN-40103")!;
  const ghostek = catalog.find(p => p.sku === "GHOCAS4326")!;
  assert.ok(matchesProductSearch(foneng, "batería portátil Foneng"));
  assert.ok(matchesProductSearch(foneng, "FN40103"));
  assert.ok(matchesProductSearch(ghostek, "carcasa Ghostek iPhone 17 Pro Max"));
  assert.ok(!matchesProductSearch(ghostek, "carcasa Ghostek iPhone 16 Pro Max"));
});

test("keeps cable and USB-C as separate search requirements", () => {
  const charger = catalog.find(p => p.sku === "FN-40103")!;
  const fixture = { ...charger, sku: "TEST-CABLE", producto: "Cable USB-C 60W", descripcion: "", categorias: [], Subcategorias: "", extradata: { ...charger.extradata, searchAliases: [], tags: [] } };
  assert.ok(matchesProductSearch(fixture, "cable de tipo C"));
  assert.ok(!matchesProductSearch(fixture, "cable Lightning"));
});

test("writes accurate Spanish alternatives without inferring unsupported specs", () => {
  const powerBank = retailProductSeo({ name: "Foneng Power Bank 10,000 mAh", brand: "FONENG", sku: "FN-40103" });
  assert.match(powerBank.title, /10,000 mAh · Batería portátil/);
  assert.match(powerBank.description, /SKU FN-40103/);
  assert.equal(retailProductSeo({ name: "HyperGear 27W Car Charger" }).alternate, "Cargador para carro");
  assert.equal(retailProductSeo({ name: "Cable USB-C", description: "Para conectar un cargador portátil." }).alternate, undefined);
});
