import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const [origin, reportPath] = process.argv.slice(2);
if (!origin || !reportPath) throw new Error("Uso: node scripts/audit-merry-retail.mjs <URL> <reporte.json>");
const offers = JSON.parse(await readFile("src/data/black-friday-retail-2026.json", "utf8"));
const inventory = JSON.parse(await readFile("src/data/current-catalog-w50.json", "utf8"));
const entries = Object.entries(offers);
assert.equal(entries.length, 796);
const bySku = new Map(inventory.records.map(product => [product.sku, product]));
const quote = async (items) => {
  const response = await fetch(new URL("/api/retail-quote", origin), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items }),
  });
  if (!response.ok) throw new Error(`Cotización HTTP ${response.status}`);
  return (await response.json()).items;
};
const rows = [];
for (let offset = 0; offset < entries.length; offset += 60) {
  const batch = entries.slice(offset, offset + 60);
  const quoted = await quote(batch.map(([sku]) => ({ sku, quantity: 1 })));
  assert.equal(quoted.length, batch.length);
  quoted.forEach((item, index) => {
    const [sku, offer] = batch[index];
    assert.equal(item.sku, sku);
    const base = bySku.get(sku);
    const offeredCents = Math.round(offer.promotionalPrice * 100);
    const effectiveCents = Math.round(item.unitPrice * 100);
    assert.ok(Number.isSafeInteger(offeredCents) && offeredCents > 0);
    assert.ok(Number.isSafeInteger(effectiveCents) && effectiveCents >= 0);
    assert.ok(effectiveCents <= offeredCents, `Precio superior al aprobado: ${sku}`);
    if (base?.stock === 0) assert.equal(item.available, false, `Stock cero habilitado: ${sku}`);
    rows.push({
      sku, offeredCents, baseW50Cents: base ? Math.round(base.detailPrice * 100) : null,
      effectiveCents, available: item.available,
      pricing: effectiveCents === 0 ? "sin ficha pública" : effectiveCents === offeredCents ? "coincide" : "conserva menor precio",
      evidence: "cotización del servidor",
    });
  });
}
const summary = {};
for (const row of rows) summary[row.pricing] = (summary[row.pricing] || 0) + 1;
const sample = rows.find(row => row.available && row.pricing === "coincide" && bySku.get(row.sku)?.stock >= 2);
assert.ok(sample);
const [two] = await quote([{ sku: sample.sku, quantity: 2 }]);
assert.equal(Math.round(two.lineTotal * 100), sample.effectiveCents * 2);
assert.ok(two.available);
await mkdir(dirname(reportPath), { recursive: true });
await writeFile(reportPath, JSON.stringify({ origin, checkedAt: new Date().toISOString(), summary, twoUnits: two, rows }, null, 2) + "\n");
console.log(JSON.stringify({ summary, unavailable: rows.filter(row => !row.available).length, twoUnits: two }));
