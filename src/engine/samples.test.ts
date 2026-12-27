import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { read, normalize } from "./input";
import { audit, compare } from "./audit";
test.each(["csv", "xlsx"])("published samples %s", (ext) => {
  function load(name: string) {
    const path = "samples/" + name + "." + ext;
    return normalize(read(path, new Uint8Array(readFileSync(path)).buffer));
  }
  const a = audit(load("supplier"), load("warehouse"));
  expect(a.map((r) => r.status)).toEqual([
    "MATCHED",
    "HOLD_PRICE_CHANGE",
    "HOLD_LEADING_ZERO_AMBIGUITY",
    "HOLD_LOCATION_SCOPE",
  ]);
  expect(
    audit(load("supplier-zh"), load("warehouse-zh")).filter((r) =>
      r.status.startsWith("HOLD"),
    ),
  ).toHaveLength(5);
  expect(compare(load("quotes"), "100")[1].cash).toBe("540.00");
});
