import { readFile, writeFile } from "node:fs/promises";
import ExcelJS from "exceljs";

const file = process.argv[2];
if (!file) throw new Error("Indique el archivo ITEMS ELIEZER W50.xlsx");
const prior = JSON.parse(await readFile("src/data/current-catalog-w40.json", "utf8"));
const priorBySku = new Map(prior.records.map(item => [item.sku.trim().toUpperCase(), item]));
const workbook = new ExcelJS.Workbook();
await workbook.xlsx.readFile(file);
const sheet = workbook.worksheets[0];
const headers = ["Marca", "Categoria", "Sub Categoria", "UPC", "SKU", "Descripcion", "Existencia", "Precio Bronce", "Precio Detalle", "URL"];
if (!sheet || !headers.every((name, i) => sheet.getRow(1).getCell(i + 1).text.trim() === name)) throw new Error("Encabezados W50 inesperados");
const records = [];
const seen = new Set();
const clean = value => value.trim().replace(/\s+/g, " ");
const slugify = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
sheet.eachRow((row, sourceRow) => {
  if (sourceRow === 1) return;
  const read = index => clean(row.getCell(index).text);
  const sku = read(5).toUpperCase();
  if (!sku) return;
  if (seen.has(sku)) throw new Error(`SKU repetido: ${sku}`);
  seen.add(sku);
  const number = (index, allowBlank = false) => {
    const value = row.getCell(index).value;
    if (value == null && allowBlank) return 0;
    if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`Dato numérico inválido en fila ${sourceRow}, columna ${index}`);
    return Math.max(0, value);
  };
  const previous = priorBySku.get(sku);
  const description = read(6) || previous?.description || sku;
  records.push({
    ...previous, sourceRow, sku, brand: read(1), category: read(2),
    subcategory: read(3), upc: read(4), description,
    slug: previous?.slug || slugify(`${description}-${sku}`),
    stock: number(7), bronzePrice: number(8, true),
    detailPrice: number(9, true), sourceUrl: read(10),
  });
});
if (records.length < 1000) throw new Error("Inventario inesperadamente pequeño");
const unmatched = prior.records.filter(item => !seen.has(item.sku.trim().toUpperCase()));
console.log(JSON.stringify({
  source: records.length, priced: records.filter(item => item.detailPrice > 0).length,
  wholesaleInStock: records.filter(item => item.stock > 0 && item.bronzePrice > 0).length,
  newSku: records.filter(item => !priorBySku.has(item.sku)).length,
  absent: unmatched.length,
}));
await writeFile("src/data/current-catalog-w50.json", JSON.stringify({
  source: "ITEMS ELIEZER W50.xlsx", generatedAt: new Date().toISOString(),
  records: [...records, ...unmatched.map(item => ({ ...item, stock: 0 }))],
}, null, 2) + "\n");
