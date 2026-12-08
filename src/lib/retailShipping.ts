export const FREE_RETAIL_SHIPPING_MINIMUM_CENTS = 150_000;

export function formatLempiras(cents: number) {
  const fractionDigits = cents % 100 === 0 ? 0 : 2;
  return "L" + new Intl.NumberFormat("en-US", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(cents / 100);
}

export const FREE_RETAIL_SHIPPING_BANNER =
  `Envío gratis en compras desde ${formatLempiras(FREE_RETAIL_SHIPPING_MINIMUM_CENTS)}`;

export function retailProductsSubtotalCents(items: ReadonlyArray<{ price: number; quantity: number }>) {
  return items.reduce((subtotal, { price, quantity }) => subtotal + Math.round(price * 100) * quantity, 0);
}

export function retailShippingEligibility(productsSubtotalCents: number, appliedDiscountCents = 0) {
  const netSubtotalCents = Math.max(0, productsSubtotalCents - appliedDiscountCents);
  const missingCents = Math.max(0, FREE_RETAIL_SHIPPING_MINIMUM_CENTS - netSubtotalCents);
  return {
    netSubtotalCents,
    missingCents,
    qualifies: missingCents === 0,
    message: missingCents === 0
      ? "Tu subtotal califica para envío gratis."
      : `Te faltan ${formatLempiras(missingCents)} para obtener envío gratis`,
  };
}

export function retailShippingWhatsApp(shipping: ReturnType<typeof retailShippingEligibility>) {
  const status = shipping.qualifies
    ? "califica para envío gratis, según cobertura y condiciones vigentes."
    : `no alcanza el mínimo para envío gratis (faltan ${formatLempiras(shipping.missingCents)}).`;
  return `Subtotal de productos después de descuentos y antes del envío: ${formatLempiras(shipping.netSubtotalCents)} · ${status}`;
}
