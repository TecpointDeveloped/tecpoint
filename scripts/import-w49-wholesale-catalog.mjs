import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import ExcelJS from "exceljs";

const root = process.cwd();
const sourcePath = process.argv[2];
if (!sourcePath) {
  throw new Error("Uso: npm run catalog:w49:wholesale -- <archivo.xlsx>");
}
const previousPath = path.join(root, "src/data/current-catalog-w40.json");
const catalogPath = path.join(root, "src/data/current-wholesale-catalog-w49.json");
const reportPath = path.join(root, "output/catalog-w49-review/import-summary.json");
const previous = JSON.parse(await readFile(previousPath, "utf8"));

const workbook = new ExcelJS.Workbook();
await workbook.xlsx.readFile(path.resolve(sourcePath));
const worksheet = workbook.worksheets[0];
if (!worksheet) throw new Error("El archivo W49 no contiene hojas.");
const headers = worksheet.getRow(1).values.slice(1).map((value) => String(value ?? "").trim());
const sourceRows = [];
worksheet.eachRow((row, rowNumber) => {
  if (rowNumber === 1) return;
  const record = { sourceRow: rowNumber };
  headers.forEach((header, index) => {
    record[header] = row.getCell(index + 1).value;
  });
  sourceRows.push(record);
});

const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const number = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const previousBySku = new Map(
  previous.records.map((record) => [clean(record.sku).toUpperCase(), record]),
);

const records = sourceRows
  .map((row) => ({
    sourceRow: number(row.sourceRow),
    sku: clean(row.SKU).toUpperCase(),
    stock: Math.max(0, number(row.Existencia)),
    bronzePrice: Math.max(0, number(row["Precio Bronce"])),
    detailPrice: Math.max(0, number(row["Precio Detalle"])),
  }))
  .filter((record) => record.sku);

const counts = new Map();
records.forEach((record) => counts.set(record.sku, (counts.get(record.sku) || 0) + 1));
const duplicateSkus = [...counts]
  .filter(([, count]) => count > 1)
  .map(([sku, count]) => ({ sku, count }));
if (duplicateSkus.length) {
  throw new Error(`W49 contiene SKU duplicados: ${duplicateSkus.map((item) => item.sku).join(", ")}`);
}

const currentBySku = new Map(records.map((record) => [record.sku, record]));
const changes = records.flatMap((record) => {
  const prior = previousBySku.get(record.sku);
  if (!prior) return [{ sku: record.sku, change: "new" }];
  const fields = [];
  if (number(prior.stock) !== record.stock) fields.push("stock");
  if (number(prior.bronzePrice) !== record.bronzePrice) fields.push("bronzePrice");
  if (number(prior.detailPrice) !== record.detailPrice) fields.push("detailPrice");
  return fields.length ? [{ sku: record.sku, change: fields.join(",") }] : [];
});

const generatedAt = new Date().toISOString();
const summary = {
  source: path.basename(sourcePath),
  generatedAt,
  sourceRows: sourceRows.length,
  validSkus: records.length,
  inStock: records.filter((record) => record.stock > 0).length,
  visibleWholesale: records.filter((record) => record.stock > 0 && record.bronzePrice > 0).length,
  outOfStock: records.filter((record) => record.stock <= 0).length,
  missingWholesalePrice: records.filter((record) => record.bronzePrice <= 0).length,
  missingDetailPrice: records.filter((record) => record.detailPrice <= 0).length,
  matchedPrevious: records.filter((record) => previousBySku.has(record.sku)).length,
  newSkus: records.filter((record) => !previousBySku.has(record.sku)).length,
  absentFromW49: previous.records.filter((record) => !currentBySku.has(clean(record.sku).toUpperCase())).length,
  changedSkus: changes.length,
  duplicateSkus,
};

await mkdir(path.dirname(catalogPath), { recursive: true });
await mkdir(path.dirname(reportPath), { recursive: true });
await writeFile(catalogPath, `${JSON.stringify({ source: summary.source, generatedAt, records }, null, 2)}\n`, "utf8");
await writeFile(reportPath, `${JSON.stringify({ ...summary, changes }, null, 2)}\n`, "utf8");
console.log(JSON.stringify(summary, null, 2));
