import assert from "node:assert/strict";
import { test } from "node:test";
import { retailAvailabilityPoints } from "../src/lib/retailAvailability.server";
import branches from "../src/data/retail-branch-inventory.json";

test("publica únicamente las bodegas con stock del SKU exacto", () => {
  assert.deepEqual(retailAvailabilityPoints(" bs-gscg-cl ", true), ["Inversiones Eliezer", "Plaza Carolina", "Portal de Viera"]);
  assert.deepEqual(retailAvailabilityPoints("GHOLP014", true), ["Plaza Carolina", "Portal de Viera"]);
  assert.deepEqual(retailAvailabilityPoints("BS-GRHABK", true), ["Plaza Carolina"]);
  assert.deepEqual(retailAvailabilityPoints("BS-GSCG-CL", false), []);
  assert.deepEqual(retailAvailabilityPoints("SKU-NO-CONFIRMADO", true), []);
});

test("cada SKU de sucursal importado tiene al menos un origen reconocido y no repetido", () => {
  for (const row of branches.records) {
    assert.ok(row.points.length > 0 && row.points.every(point => point === "carolina" || point === "viera"), row.sku);
    assert.equal(row.points.length, new Set(row.points).size, row.sku);
    assert.ok(retailAvailabilityPoints(row.sku, true).length >= row.points.length, row.sku);
  }
});
