import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const [carolina, viera, destination, report] = process.argv.slice(2);
assert(carolina && viera && destination, "Uso: CAROLINA.json VIERA.json SALIDA.json");
const read = async path => JSON.parse(await readFile(path, "utf8"));
const current = new Map();
const validated = (await read("src/data/validated-web-catalog.json")).records;
for (const file of ["current-catalog-w50", "retail-inventory-w51"]) {
  for (const r of (await read(`src/data/${file}.json`)).records) current.set(r.sku.trim().toUpperCase(), r);
}
const tidy = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const branches = new Map();
const branchStats = [];
for (const [file, name, key] of [[carolina, "Plaza Carolina", "carolina"], [viera, "Portal de Viera", "viera"]]) {
  const { rows, issues } = await read(file);
  assert.equal(issues.length, 0, `Extracción incompleta: ${name}`);
  assert(rows.length >= 800, `Reporte incompleto: ${name}`);
  const unique = new Map();
  for (const item of rows) {
    assert(Number.isSafeInteger(item.stock) && item.stock >= 0 && Number.isFinite(item.price) && item.price >= 0);
    const {page: _page, ...row} = item;
    const prior = unique.get(row.sku);
    assert(!prior || JSON.stringify(prior) === JSON.stringify(row), `Duplicado con datos distintos: ${name} / ${row.sku}`);
    unique.set(row.sku, row);
  }
  branchStats.push({ name, rows: rows.length, unique: unique.size, units: [...unique.values()].reduce((n,r)=>n+r.stock,0) });
  for (const [sku,row] of unique) {
    if (!row.stock) continue;
    branches.set(sku, [...(branches.get(sku) ?? []), { ...row, point: key }]);
  }
}
const brandRules = [
  [/^BS-/, /\bxbase\b/, "XBase"], [/^GHO/, /\bghostek\b/, "Ghostek"], [/^DK-/, /\bdeken\b/, "Deken"],
  [/^KR/, /\bkrieg\b/, "Krieg"], [/^HO-/, /\bhoco\b/, "Hoco"], [/^XO-/, /\bxo\b/, "XO"],
  [/^HG-/, /\bhypergear\b/, "HyperGear"], [/^HG-/, /\bnaztech\b/, "Naztech"],
  [/^AS-/, /^(?:apple\b|apple pencil\b)/, "Apple"], [/^AS-/, /^samsung\b/, "Samsung"],
  [/^EL-/, /\bappacs\b/, "Appacs"], [/^LD-/, /\blangsdom\b/, "Langsdom"],
  [/^FN-/, /\bfoneng\b/, "Foneng"], [/^RS-/, /\brock\s*space\b/, "Rock Space"],
  [/^PP-/, /\bpower\s*peak\b/, "PowerPeak"], [/^USG[-\d]/, /\busg\b/, "USG"],
  [/^CO-/, /^coast\b/, "Coast"], [/^(?:MCC-)?LAU-/, /^laut\b/, "Laut"],
  [/^CEL-/, /\bbmobile\b/, "BMobile"], [/^CEL-/, /\bhonor\b/, "Honor"],
  [/^CEL-/, /\binfinix\b/, "Infinix"], [/^CEL-/, /\blogic\b/, "Logic"],
  [/^CEL-/, /\brealme\b/, "Realme"],
];
const accepted = [], held = [];
let preservePrice = 0;
for (const [sku, rows] of [...branches].sort(([a],[b])=>a.localeCompare(b,"en"))) {
  const existing = current.get(sku);
  const desc = rows[0].description;
  const brand = existing?.brand || validated[sku]?.brand || brandRules.find(([code, label])=>code.test(sku) && label.test(tidy(desc)))?.[2];
  const stock = rows.reduce((n,r)=>n+r.stock,0);
  const upcs = new Set([existing?.upc, ...rows.map(r=>r.upc)].map(v=>String(v??"").replace(/^0+/,"")).filter(Boolean));
  const prices = [...new Set(rows.map(r=>r.price).filter(p=>p>0))];
  const reason = /^EM-/i.test(sku) || /^(empaque|merchandising)\b/.test(tidy(existing?.category||""))
    || /\b(?:exhibidor|material pop|bolsa de empaque)\b/.test(tidy(desc)) ? "No vendible"
    : /^RE-/.test(sku) ? "Recarga o SIM: requiere flujo aparte"
    : !brand || /^(generico|varios)$/i.test(tidy(brand)) ? "Marca sin verificar"
    : upcs.size > 1 ? "UPC contradictorio"
    : !existing?.detailPrice && prices.length !== 1 ? "Precio detalle sin confirmar"
    : !existing && new Set(rows.map(r=>tidy(r.description.replace(/\s+/g," ")).trim())).size > 1 ? "Descripciones distintas" : "";
  if(reason) { held.push({sku,stock,reason,description:desc}); continue; }
  if(existing?.detailPrice && prices.some(price=>price!==existing.detailPrice)) preservePrice++;
  const points = rows.map(row=>row.point);
  accepted.push(existing?.detailPrice ? {sku,stock,points} : {
    sku, stock, points, detailPrice: prices[0], description: desc, brand, upc: rows.find(r=>r.upc)?.upc || "",
    slug: validated[sku]?.slug || tidy(`${desc}-${sku}`).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""),
  });
}
await writeFile(destination, JSON.stringify({ snapshot:"2026-12-16", locations:branchStats.map(r=>r.name), records:accepted }, null, 2)+"\n");
if(report) await writeFile(report,JSON.stringify({branchStats,held},null,2)+"\n");
console.log(JSON.stringify({branchStats, accepted:accepted.length, acceptedUnits:accepted.reduce((n,r)=>n+r.stock,0), newSku:accepted.filter(r=>!current.has(r.sku)).length, preservePrice, held:held.length, heldByReason:Object.fromEntries([...new Set(held.map(r=>r.reason))].map(k=>[k,held.filter(r=>r.reason===k).length])), examples:held.slice(0,8)},null,2));
