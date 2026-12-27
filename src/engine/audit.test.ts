import { test, expect } from "vitest";
import * as X from "xlsx";
import { audit, compare, total } from "./audit";
import { csv, normalize, read, profile, detect } from "./input";
import * as f from "../fixtures/demo";
const rows = (s: string) => normalize(csv("demo.csv", s));
const left = rows(f.supplier),
  right = rows(f.warehouse);
const a = audit(left, right, f.rules);
test("BR-01 exact conversion", () => {
  expect(a[0]).toMatchObject({
    status: "MATCHED",
    a: { row: 2 },
    b: [{ row: 2 }],
    pieces: "120",
    unitPrice: "5.00",
  });
});
test("BL-10 pre-tax delta", () => {
  expect(a[1]).toMatchObject({
    status: "HOLD_PRICE_CHANGE",
    a: { row: 3 },
    b: [{ row: 3 }],
    pieces: "50",
    unitPrice: "5.40",
    old: "5.00",
    pct: "8%",
    totalCostDelta: "20.00",
  });
  expect(total(a)).toBe("USD +20.00");
  expect(audit(left, right, f.rules, "8")[1].status).toBe("MATCHED");
});
test("ambiguous even with exact hit", () => {
  expect(a[2]).toMatchObject({
    status: "HOLD_LEADING_ZERO_AMBIGUITY",
    a: { row: 4 },
    b: [{ row: 4 }, { row: 5, sku: "0017" }],
  });
  expect(audit([left[2]], [right[3]])[0].status).toBe(a[2].status);
});
test("East + West only", () => {
  expect(a[3]).toMatchObject({
    status: "HOLD_LOCATION_SCOPE",
    a: { row: 5, location: "" },
    b: [{ row: 6 }, { row: 7 }],
    warehouseQty: "24",
  });
  expect(a[3].calc).toContain("all locations only");
});
test("cheapest vs least cash", () =>
  expect(compare(rows(f.quotes), "100")).toMatchObject([
    {
      lowest: true,
      least: false,
      cases: "10",
      pieces: "120",
      cash: "600.00",
      extra: "20",
      unitPrice: "5.0000",
    },
    {
      least: true,
      lowest: false,
      cases: "5",
      pieces: "100",
      cash: "540.00",
      extra: "0",
      unitPrice: "5.4000",
    },
  ]));
test("Chinese headers and exceptions", () =>
  expect(audit(rows(f.dirty), rows(f.stock)).map((x) => x.status)).toEqual(
    [
      "DUPLICATE_KEY",
      "DUPLICATE_KEY",
      "MISSING_PACK_RULE",
      "QTY_MISMATCH",
      "CURRENCY_MISMATCH",
    ].map((s) => "HOLD_" + s),
  ));
test.each(["xls", "xlsx"] as const)("numeric risk %s", (bookType) => {
  const b = X.utils.book_new(),
    s = X.utils.aoa_to_sheet([["SKU"], [], [17], ["0017"]]);
  s.A3.z = "0000";
  X.utils.book_append_sheet(b, s, "Sheet");
  const l = normalize(
    read("a." + bookType, X.write(b, { type: "array", bookType })),
  );
  expect(l).toMatchObject([
    { sku: "0017", row: 3, risk: true },
    { sku: "0017", risk: false },
  ]);
});
test("GBK, blank row and leading zeros", () =>
  expect(
    normalize(
      read(
        "s.csv",
        new Uint8Array([187, 245, 186, 197, 44, 81, 10, 10, 48, 49, 44, 50])
          .buffer,
      ),
    )[0],
  ).toMatchObject({ sku: "01", row: 3 }));
test("profile and duplicate rules", () => {
  const maps = [detect([]), detect([])];
  expect(() =>
    profile({ maps, rules: [...f.rules, ...f.rules], tolerance: "0" }),
  ).toThrow();
});
test("no mixed currencies or invalid targets", () => {
  const l = rows(f.quotes);
  expect(compare(l, "0")[0].status).toBe("HOLD_INVALID_INPUT");
  l[0].currency = "CNY";
  expect(compare(l, "100").every((x) => !x.lowest && !x.least)).toBe(true);
});
