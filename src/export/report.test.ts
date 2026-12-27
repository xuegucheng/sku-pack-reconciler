import { test, expect } from "vitest";
import * as X from "xlsx";
import { summary, workbook } from "./report";
import { detect, normalize, csv } from "../engine/input";
import { audit, compare } from "../engine/audit";
import * as f from "../fixtures/demo";
const read = (s: string) => normalize(csv("fiction.csv", s));
const run = {
  rows: audit(read(f.supplier), read(f.warehouse), f.rules),
  p: { maps: [detect([]), detect([])], rules: f.rules, tolerance: "0" },
  target: "100",
  q: false,
};
test("Excel round trip with candidate rows and text SKU", () => {
  const book = X.read(workbook(run));
  expect(book.SheetNames).toEqual([
    "Summary",
    "Exceptions_Hold",
    "Matched",
    "Audit_Trail",
  ]);
  expect(book.Sheets.Exceptions_Hold.G3.v).toBe("4, 5");
  expect(book.Sheets.Exceptions_Hold.O2.v).toBe("20.00");
  expect(book.Sheets.Matched.B2.v).toBe("BR-01");
  expect(book.Sheets.Audit_Trail.Y4.v).toContain("0017");
});
test("location note follows the export language and empty fields leave no gaps", () => {
  const en = summary(run, false);
  const zh = summary(run, true);
  expect(en).toContain("(all locations only)");
  expect(en).not.toMatch(/仅全部仓位合计一致| {2}/);
  expect(zh).toContain("（仅全部仓位合计一致）");
  expect(zh).not.toContain("all locations only");
});
test("handoff scope and rankings", () => {
  expect(summary(run, false)).toContain("All decisions remain with the buyer.");
  expect(summary(run, true)).toContain("USD +20.00");
  expect(
    summary({ ...run, q: true, rows: compare(read(f.quotes), "100") }, true),
  ).toContain("现金占用最少");
});
