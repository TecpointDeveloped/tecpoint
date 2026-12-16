import branches from "@/data/retail-branch-inventory.json";
import eliezer from "@/data/retail-inventory-w51.json";

const branchLabels: Readonly<Record<string, string>> = {
  carolina: "Plaza Carolina",
  viera: "Portal de Viera",
};
const stockedAtEliezer = new Set(eliezer.records.filter(row => row.stock > 0).map(row => row.sku.trim().toUpperCase()));
const regionalPoints = new Map(branches.records.filter(row => row.stock > 0).map(row => [row.sku, row.points]));

/** Display confirmed inventory points only; no per-point quantities reach the browser. */
export function retailAvailabilityPoints(sku: string, available: boolean): string[] {
  if (!available) return [];
  const key = sku.trim().toUpperCase();
  return [
    ...(stockedAtEliezer.has(key) ? ["Inversiones Eliezer"] : []),
    ...[...new Set(regionalPoints.get(key))].flatMap(point => branchLabels[point] ? [branchLabels[point]] : []),
  ];
}
