import assert from "node:assert/strict";
import test from "node:test";
import { approvedCatalogProducts, isRetailWatch, matchesProductSearch, OFFICIAL_CATEGORIES, publicCatalog, scoreProductSearch } from "../src/lib/catalog";
import { retailProductSeo } from "../src/lib/retailProductSeo";
import { RETAIL_CATEGORY_GROUPS, RETAIL_CATEGORY_LABELS, RETAIL_WATCH_CATEGORY } from "../src/lib/retailDiscovery";

const catalog = approvedCatalogProducts();

test("covers each existing category with a unique generic label without replacing its route", () => {
  assert.deepEqual(Object.keys(RETAIL_CATEGORY_LABELS).sort(), OFFICIAL_CATEGORIES.map(c => c.slug).sort());
  assert.equal(new Set(Object.values(RETAIL_CATEGORY_LABELS)).size, OFFICIAL_CATEGORIES.length);
  assert.deepEqual(RETAIL_CATEGORY_GROUPS.flatMap(group => [...group.categories]).sort(),
    [...OFFICIAL_CATEGORIES.map(c => c.slug), RETAIL_WATCH_CATEGORY].sort());
});

test("watch searches find actual W51 watches without phone cases or internal displays", () => {
  const publicProducts = publicCatalog(catalog);
  const stocked = publicProducts.filter(p => p.extradata?.stock);
  const expected = ["XO-30109", "HO-10140", "HG-16031"];
  for (const term of ["smartwatch", "smart watch", "reloj", "relojes inteligentes"]) {
    const results = stocked.filter(p => matchesProductSearch(p, term));
    assert.ok(expected.every(sku => results.some(p => p.sku === sku)), term);
    assert.ok(results.every(isRetailWatch), term);
    assert.ok(!results.some(p => ["XO-30143", "BS-DHKS26UBK", "DK-NAW38", "DK-NAWS741", "HG-15082"].includes(p.sku)), term);
    assert.ok(results.every(p => p.categorias?.[0] === "Smart Tech"), term);
  }
  const exact = stocked.find(p => p.sku === "XO-30109")!;
  assert.equal(scoreProductSearch(exact, "XO30109"), 1000);
  assert.equal(exact.extradata?.inventoryQuantity, 15);
  assert.equal(exact.precio.detalle, 1420);
});

test("supports common searches without a brand, maintaining specific product intent", () => {
  const powerBank = catalog.find(p => p.sku === "FN-40103")!;
  const holder = catalog.find(p => p.sku === "HO-10110")!;
  const carCharger = { ...powerBank, sku: "TEST-CHARGER", producto: "Car Charger Fast Charging 27W", descripcion: "", categorias: [], Subcategorias: "", extradata: { ...powerBank.extradata, searchAliases: [], tags: [] } };
  assert.ok(matchesProductSearch(powerBank, "batería portátil"));
  assert.ok(matchesProductSearch(holder, "soporte para bicicleta"));
  assert.ok(matchesProductSearch(carCharger, "cargador rápido para carro"));
  assert.ok(!matchesProductSearch(carCharger, "cargador rápido para carro 77W"));
});

test("does not mistake a cable or case for a battery or screen protector", () => {
  const powerBank = catalog.find(p => p.sku === "FN-40103")!;
  const screen = catalog.find(p => p.sku === "DK-PVSS24U")!;
  const cable = { ...powerBank, sku: "TEST-CABLE", producto: "Cable USB-C", descripcion: "Conecta fácilmente a una batería portátil" };
  const cover = { ...screen, sku: "TEST-FUNDA", producto: "Funda para celular", descripcion: "Compatible con mica de pantalla" };
  assert.ok(matchesProductSearch(screen, "mica de pantalla"));
  assert.ok(!matchesProductSearch(cover, "mica de pantalla"));
  assert.ok(!matchesProductSearch(cable, "batería portátil"));
});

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
