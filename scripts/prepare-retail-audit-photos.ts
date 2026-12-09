import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import sharp from "sharp";
import { auditedRetailImage, verifiedRecoveredRetailSkus } from "../src/lib/retailAuditDec09";
import source from "../src/data/recovered-product-media.json";
import inventory from "../src/data/current-catalog-w50.json";

async function prepare() {
  const records = new Map(inventory.records.map(p => [p.sku, p]));
  const assets: Record<string, { image: string; sourceDescription: string; sha256: string }> = source;
  await mkdir("public/images/products/retail-audit-09dic", { recursive: true });
  for (const sku of verifiedRecoveredRetailSkus) {
    const asset = assets[sku];
    const item = records.get(sku);
    assert.ok(asset && item && item.stock > 0);
    assert.equal(asset.sourceDescription.replace(/\s+/g, " ").trim(), item.description.replace(/\s+/g, " ").trim());
    const binary = await readFile("public/tecpoint-catalog-ui" + asset.image);
    // The manifest stores the original spreadsheet asset hash; the tracked
    // .webp is the catalog derivative named after that original hash.
    assert.equal(asset.image, `/images/recovered/${asset.sha256.slice(0, 16)}.webp`);
    const image = auditedRetailImage(sku);
    assert.ok(image);
    await sharp(binary).resize(800, 800, { fit: "contain", background: "white" })
      .flatten({ background: "white" }).png({ compressionLevel: 9 }).toFile("public" + image);
  }
}
void prepare().catch(error => { console.error(error); process.exitCode = 1; });
