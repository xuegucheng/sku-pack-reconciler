import * as demo from "../src/fixtures/demo.ts";
import { writeFileSync } from "node:fs";
import X from "xlsx";
import Papa from "papaparse";
for (const [name, text] of Object.entries({
  supplier: demo.supplier
    .split("\n")
    .map((l, i) => l + "," + (["Pack Size", "12", "10"][i] ?? ""))
    .join("\n"),
  warehouse: demo.warehouse,
  quotes: demo.quotes,
  "supplier-zh": demo.dirty,
  "warehouse-zh": demo.stock,
})) {
  const base = "samples/" + name;
  writeFileSync(base + ".csv", "\ufeff" + text + "\n");
  const book = X.utils.book_new();
  X.utils.book_append_sheet(
    book,
    X.utils.aoa_to_sheet(Papa.parse(text).data),
    "Demo",
  );
  writeFileSync(
    base + ".xlsx",
    X.write(book, { type: "buffer", bookType: "xlsx" }),
  );
}
