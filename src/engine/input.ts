import Papa from "papaparse";
import * as X from "xlsx";
const aliases = {
  sku: "sku|货号|编码|产品编码|条码|barcode|商品编码|itemcode",
  qty: "qty|quantity|数量|箱数|库存|库存数量",
  unit: "unit|单位",
  pack: "packsize|每箱件数|装箱数|件数/箱",
  price: "price|unitprice|单价|箱价|报价|caseprice",
  old: "oldunitprice|oldprice|原单价|旧单价",
  moq: "moq|起订量|最小起订量",
  location: "location|warehouse|仓库|库位|仓位",
  currency: "currency|币种|货币",
  vendor: "supplier|vendor|供应商",
};
export type Field = keyof typeof aliases;
export const fields = Object.keys(aliases) as Field[];
export type Mapping = Record<Field, number>;
export type Rule = { sku: string; pack: string; old: string };
export type Profile = { maps: Mapping[]; rules: Rule[]; tolerance: string };
export function profile(p: Profile) {
  if (
    !p ||
    !Array.isArray(p.maps) ||
    p.maps.length !== 2 ||
    !p.maps.every((m) =>
      fields.every((f) => Number.isInteger(m[f]) && m[f] >= -1 && m[f] < 16384),
    ) ||
    typeof p.tolerance !== "string" ||
    !/^\d+(\.\d+)?$/.test(p.tolerance) ||
    !Array.isArray(p.rules) ||
    !p.rules.every(
      (r) =>
        [r.sku, r.pack, r.old].every((x) => typeof x === "string") &&
        r.sku.trim() &&
        (!r.pack || /^[1-9]\d*$/.test(r.pack)) &&
        (!r.old || /^\d+(\.\d+)?$/.test(r.old)),
    ) ||
    new Set(p.rules.map((r) => r.sku.trim())).size !== p.rules.length
  )
    throw Error("Invalid profile / 请检查映射、容差和唯一 SKU 规则");
  return p;
}
type Raw = {
  row: number;
  cells: string[];
  numeric: number[];
  values?: Record<number, string>;
};
export type Table = {
  sourceFile: string;
  headers: string[];
  rows: Raw[];
  encoding: string;
};
export function detect(headers: string[]): Mapping {
  return Object.fromEntries(
    fields.map((f) => {
      const hits = headers.flatMap((h, i) =>
        aliases[f].split("|").includes(h.toLowerCase().replace(/[ _-]/g, ""))
          ? [i]
          : [],
      );
      return [f, hits.length === 1 ? hits[0] : -1];
    }),
  ) as Mapping;
}
function table(sourceFile: string, encoding: string, lines: Raw[]): Table {
  const head = lines.shift();
  const rows = lines.filter((l) => l.cells.some((x) => x.trim()));
  if (
    !head ||
    head.row !== 1 ||
    !rows.length ||
    !head.cells.some((x) => x.trim())
  )
    throw Error("Expected headers in row 1 and data / 请检查表头和数据");
  return { sourceFile, encoding, headers: head.cells, rows };
}
export function csv(name: string, data: string, encoding = "UTF-8") {
  const parsed = Papa.parse<string[]>(data, { dynamicTyping: false });
  const error = parsed.errors.find((e) => e.code !== "UndetectableDelimiter");
  if (error) throw Error(error.message);
  let row = 1;
  return table(
    name,
    encoding,
    parsed.data.map((cells) => {
      const start = row;
      row += 1 + (cells.join("").match(/\r\n|\r|\n/g)?.length ?? 0);
      return { cells, row: start, numeric: [] };
    }),
  );
}
export function read(name: string, b: ArrayBuffer) {
  if (/\.csv$/i.test(name)) {
    let s: string;
    try {
      s = new TextDecoder("utf-8", { fatal: true }).decode(b);
    } catch {
      return csv(
        name,
        new TextDecoder("gbk", { fatal: true }).decode(b),
        "GBK",
      );
    }
    return csv(name, s);
  }
  if (!/\.xlsx?$/i.test(name)) throw Error("CSV / XLS / XLSX only");
  const book = X.read(b, { type: "array", sheets: 0, cellText: true });
  const sheet = book.Sheets[book.SheetNames[0]];
  const lines = new Map<number, Raw>();
  for (const key of Object.keys(sheet)) {
    if (key.startsWith("!")) continue;
    const { r, c } = X.utils.decode_cell(key),
      cell = sheet[key];
    if (!lines.has(r)) lines.set(r, { row: r + 1, cells: [], numeric: [] });
    const l = lines.get(r)!;
    l.cells[c] = cell.w ?? String(cell.v ?? "");
    if (cell.t === "n") (l.values ??= {})[c] = String(cell.v);
    if (cell.t !== "s" || cell.f) l.numeric.push(c);
  }
  return table(
    name,
    book.SheetNames[0],
    Array.from(lines.values()).sort((a, b) => a.row - b.row),
  );
}
export function normalize(t: Table, m = detect(t.headers)) {
  return t.rows.map((l) => ({
    ...(Object.fromEntries(
      fields.map((f) => {
        const col = m[f];
        const value = ["qty", "price", "old", "moq", "pack"].includes(f)
          ? l.values?.[col]
          : undefined;
        return [f, (value ?? l.cells[col] ?? "").trim()];
      }),
    ) as Record<Field, string>),
    sourceFile: t.sourceFile,
    row: l.row,
    risk:
      l.numeric.includes(m.sku) ||
      /^\d+(\.\d+)?e[+-]?\d+$/i.test(l.cells[m.sku] ?? ""),
    raw: l.cells,
    header: t.headers,
  }));
}
export type Line = ReturnType<typeof normalize>[number];
