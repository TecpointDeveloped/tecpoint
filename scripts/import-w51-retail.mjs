import { readFile, writeFile } from "node:fs/promises";
import ExcelJS from "exceljs";

const [file] = process.argv.slice(2);
if (!file) throw new Error("Indique el archivo ITEMS ELIEZER W51.xlsx");
const prior = JSON.parse(await readFile("src/data/current-catalog-w50.json", "utf8"));
const previous = new Map(prior.records.map(item => [item.sku.trim().toUpperCase(), item]));
const workbook = new ExcelJS.Workbook();
await workbook.xlsx.readFile(file);
const sheet = workbook.worksheets[0];
const headers = ["Marca", "Categoria", "Sub Categoria", "UPC", "SKU", "Descripcion", "Existencia", "Precio Bronce", "Precio Detalle", "URL"];
if (!sheet || !headers.every((name, i) => sheet.getRow(1).getCell(i + 1).text.trim() === name)) throw new Error("Encabezados W51 inesperados");
const clean = value => value.trim().replace(/\s+/g, " ");
const normalize = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const slug = value => normalize(value).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const rows = [];
const seen = new Set();
let internal = 0;

sheet.eachRow((row, sourceRow) => {
  if (sourceRow === 1) return;
  const read = index => clean(row.getCell(index).text);
  const sku = read(5).toUpperCase();
  if (!sku) return;
  if (seen.has(sku)) throw new Error(`SKU repetido: ${sku}`);
  seen.add(sku);
  const number = (index, optional = false) => {
    const value = row.getCell(index).value;
    if (value == null && optional) return null;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || (index === 7 && !Number.isInteger(value)))
      throw new Error(`Cantidad o precio inválido: ${sku}, fila ${sourceRow}, columna ${index}`);
    return value;
  };
  const old = previous.get(sku);
  const category = read(2) || old?.category || "";
  if (sku.startsWith("EM-") || /^(empaque|merchandising)\b/.test(normalize(category))) {
    internal++;
    return;
  }
  const stock = number(7);
  const detailPrice = number(9, true);
  const description = read(6) || old?.description || sku;
  rows.push({
    sourceRow, sku, description, brand: read(1) || old?.brand || "",
    category, subcategory: read(3) || old?.subcategory || "", upc: read(4) || old?.upc || "",
    slug: old?.slug || slug(`${description}-${sku}`), stock,
    // An empty cell is not a new price. Existing retail prices remain in effect.
    detailPrice: detailPrice ?? old?.detailPrice ?? 0,
  });
});
if (seen.size < 1000 || rows.length < 700) throw new Error("Inventario W51 incompleto");
const missing = prior.records.filter(item => !seen.has(item.sku.trim().toUpperCase())).length;
console.log(JSON.stringify({
  sheet: sheet.name, rows: seen.size, retailCandidates: rows.length, internal, absentInW51: missing,
  newSku: rows.filter(item => !previous.has(item.sku)).length,
  inStockWithPrice: rows.filter(item => item.stock > 0 && item.detailPrice > 0).length,
  pricesChanged: rows.filter(item => previous.has(item.sku) && previous.get(item.sku).detailPrice !== item.detailPrice).length,
}));
await writeFile("src/data/retail-inventory-w51.json", JSON.stringify({ source: "ITEMS ELIEZER W51.xlsx", records: rows }, null, 2) + "\n");
