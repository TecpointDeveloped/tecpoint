import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

const source = JSON.parse(await readFile("src/data/black-friday-retail-2026.json", "utf8"));
const prices = new Map();
for (const [key, offer] of Object.entries(source)) {
  const sku = key.trim().toUpperCase();
  const cents = Math.round(offer.promotionalPrice * 100);
  assert.ok(sku && !prices.has(sku) && offer.sku.trim().toUpperCase() === sku);
  assert.ok(Number.isSafeInteger(cents) && cents > 0);
  prices.set(sku, cents);
}
assert.equal(prices.size, 796);
await writeFile("src/data/merry-retail-prices.json", JSON.stringify(Object.fromEntries(prices), null, 2) + "\n");
