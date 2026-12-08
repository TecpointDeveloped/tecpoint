import assert from "node:assert/strict";
import test from "node:test";
import { FREE_RETAIL_SHIPPING_BANNER, retailProductsSubtotalCents, retailShippingEligibility, retailShippingWhatsApp } from "../src/lib/retailShipping";

test("banner y límite inclusivo en centavos", () => {
  assert.equal(FREE_RETAIL_SHIPPING_BANNER, "Envío gratis en compras desde L1,500");
  assert.equal(retailShippingEligibility(149_999).qualifies, false);
  assert.equal(retailShippingEligibility(149_999).missingCents, 1);
  assert.equal(retailShippingEligibility(150_000).qualifies, true);
});

test("FN-40107 a L1,330 y cantidad seleccionada", () => {
  const subtotal = (quantity: number) => retailProductsSubtotalCents([{ price: 1330, quantity }]);
  assert.equal(retailShippingEligibility(subtotal(1)).message, "Te faltan L170 para obtener envío gratis");
  assert.equal(retailShippingEligibility(subtotal(2)).qualifies, true);
});

test("el descuento aplicado puede quitar el beneficio", () => {
  const shipping = retailShippingEligibility(160_000, 10_001);
  assert.equal(shipping.netSubtotalCents, 149_999);
  assert.equal(shipping.qualifies, false);
  assert.match(retailShippingWhatsApp(shipping), /L1,499\.99.*no alcanza.*L0\.01/);
});

test("dos productos distintos califican al sumar L1,500", () => {
  const subtotal = retailProductsSubtotalCents([{ price: 1330, quantity: 1 }, { price: 170, quantity: 1 }]);
  assert.equal(subtotal, 150_000);
  assert.match(retailShippingWhatsApp(retailShippingEligibility(subtotal)), /L1,500.*califica.*condiciones vigentes/);
});
