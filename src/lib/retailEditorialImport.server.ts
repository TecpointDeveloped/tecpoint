import ExcelJS from "exceljs";
import { Readable } from "node:stream";
import { retailSkuKey, type RetailEditorial } from "@/lib/retailEditorial";

const columns = {
  nombre: "name", marca: "brand", modelo: "model", descripcion: "description",
  "descripcion corta": "shortDescription", categorias: "categories", subcategoria: "subcategory",
  tags: "tags", alias: "aliases", compatibilidad: "compatibility",
  "seo titulo": "seoTitle", "seo descripcion": "seoDescription",
} as const;
const lists = new Set(["categories", "tags", "aliases"]);
const norm = (s: string) => s.replace(/^\uFEFF/, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
type ImportRow = { sku: string; patch: Partial<RetailEditorial>; error?: string };

export async function readRetailEditorialImport(body: { file?: string; filename?: string }): Promise<ImportRow[]> {
  const filename = typeof body?.filename === "string" ? body.filename.toLowerCase() : "";
  if (!/\.(?:xlsx|csv)$/.test(filename) || typeof body.file !== "string" || body.file.length > 1_800_000)
    throw new Error("Seleccione un archivo Excel .xlsx o CSV de hasta 1,3 MB.");
  const bytes = Buffer.from(body.file, "base64");
  const workbook = new ExcelJS.Workbook();
  if (filename.endsWith(".xlsx")) {
    await workbook.xlsx.load(bytes as unknown as Parameters<typeof workbook.xlsx.load>[0]).catch(() => {
      throw new Error("No se pudo abrir el Excel.");
    });
  } else {
    await workbook.csv.read(Readable.from([bytes]), { map: value => value }).catch(() => {
      throw new Error("No se pudo abrir el CSV. Use comas como separador.");
    });
  }
  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.actualRowCount < 2 || sheet.actualRowCount > 151)
    throw new Error("Use entre 1 y 150 productos por lote, más la fila de encabezados.");
  const header = sheet.getRow(1);
  const headers = new Map<string, number>();
  header.eachCell((cell, column) => {
    const key = norm(cell.text);
    if (key && headers.has(key)) throw new Error("El archivo tiene encabezados repetidos.");
    if (key) headers.set(key, column);
  });
  const skuColumn = headers.get("sku");
  const fields = Object.entries(columns).flatMap(([label, key]) => headers.has(label) ? [{ column: headers.get(label)!, key }] : []);
  if (!skuColumn || !fields.length) throw new Error("El archivo requiere SKU y al menos una columna comercial de la plantilla exportada.");
  const rows: ImportRow[] = [];
  const counts = new Map<string, number>();
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const sku = retailSkuKey(row.getCell(skuColumn).text);
    if (!sku) { rows.push({ sku: `Fila ${rowNumber}`, patch: {}, error: "Falta SKU." }); return; }
    counts.set(sku, (counts.get(sku) || 0) + 1);
    const formula = [skuColumn, ...fields.map(field => field.column)].some(column => row.getCell(column).type === ExcelJS.ValueType.Formula);
    if (formula) { rows.push({ sku, patch: {}, error: "Reemplace las fórmulas por valores." }); return; }
    const patch = Object.fromEntries(fields.flatMap(({ column, key }) => {
      const value = row.getCell(column).text.trim();
      return value ? [[key, lists.has(key) ? value.split("|").map(item => item.trim()).filter(Boolean) : value]] : [];
    })) as Partial<RetailEditorial>;
    rows.push({ sku, patch });
  });
  return rows.map(row => (counts.get(row.sku) || 0) > 1 ? { ...row, error: "SKU duplicado en el archivo. No se aplicó ninguna de sus filas." } : row);
}
