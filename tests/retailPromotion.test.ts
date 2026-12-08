import assert from "node:assert/strict";
import test from "node:test";
import { effectiveRetailPrice, isRetailLiquidation, productPromotion } from "../src/lib/catalog";

const product = (sku: string, price: number, units: number) => ({
  sku, producto: sku, descripcion: sku, slug: sku, categorias: ["PROMOCIÓN 30%"],
  Subcategorias: "", imagenes: {}, precio: { detalle: price },
  extradata: { inventoryQuantity: units, stock: units > 0, discount: 50 },
}) as Parameters<typeof productPromotion>[0];

test("solo 1 o 2 a precio regular reciben 15%; se ignoran descuentos viejos", () => {
  for (const units of [1, 2]) {
    const promotion = productPromotion(product("NEW-TEST", 100.01, units));
    assert.equal(promotion?.percent, 15);
    assert.equal(promotion?.promotionalPrice, 85.01);
  }
  for (const units of [0, 3, 5]) assert.equal(productPromotion(product("NEW-TEST", 100, units)), null);
});

test("una oferta del HTML no acumula el 15%, incluso si es menos del 15%", () => {
  for (const units of [0, 1, 2, 5]) assert.equal(effectiveRetailPrice(product("AS-36388", 1150, units)), 1035);
});

test("se respeta el precio congelado y no se publica una oferta por encima de la base", () => {
  assert.equal(effectiveRetailPrice(product("USG-AUDBOOM", 2100, 1)), 1680);
  assert.equal(effectiveRetailPrice(product("GHOCAS3040", 295, 1)), 295);
});

test("Liquidación filtra por una o dos unidades, con o sin oferta del HTML", () => {
  assert.equal(isRetailLiquidation(product("NEW-TEST", 100, 1)), true);
  assert.equal(isRetailLiquidation(product("AS-36388", 1150, 2)), true);
  for (const units of [0, 3, 5]) assert.equal(isRetailLiquidation(product("NEW-TEST", 100, units)), false);
  assert.equal(effectiveRetailPrice(product("AS-36388", 1150, 2)), 1035);
});
