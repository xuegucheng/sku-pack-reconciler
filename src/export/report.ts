import * as X from "xlsx";
import { calculation, questions, total, type Result } from "../engine/audit";
import type { Profile } from "../engine/input";
export type Run = { rows: Result[]; q: boolean; target: string; p: Profile };
const disclaimer =
  "No stock levels or prices have been changed. All decisions remain with the buyer.";
const scope =
  "First sheet only. Pre-tax, excluding freight and duties. Only comparable rows contribute to the signed delta by currency. No FX or location allocation.";
function counts(rows: Result[]) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.status, (m.get(r.status) ?? 0) + 1);
  return [...m];
}
const refs = (r: Result) =>
  r.b
    .map(
      (l) =>
        l.sourceFile +
        " #" +
        l.row +
        " [" +
        [l.sku, l.location].filter(Boolean).join(" ") +
        "]",
    )
    .join(", ");
const title = (q: boolean, zh: boolean) =>
  q
    ? zh
      ? "供应商整箱比价"
      : "Supplier quote comparison"
    : zh
      ? "库存与价格核对"
      : "Inventory and price audit";
export function workbook({ rows, q, target, p }: Run) {
  const book = X.utils.book_new();
  function add(name: string, data: (string | number)[][]) {
    if (
      data.length > 1048576 ||
      data.some((row) => row.some((x) => String(x).length > 32767))
    )
      throw Error("Excel limit exceeded / 超出 Excel 限制，请拆分文件");
    const s = X.utils.aoa_to_sheet(data);
    s["!cols"] = data[0].map((_, i) => ({
      wch: Math.min(
        name === "Summary" ? 105 : 65,
        Math.max(
          16,
          ...data.slice(0, 100).map((row) => String(row[i] ?? "").length + 3),
        ),
      ),
    }));
    if (name !== "Summary") s["!autofilter"] = { ref: s["!ref"]! };
    X.utils.book_append_sheet(book, s, name);
  }
  add("Summary", [
    ["Report", title(q, false)],
    ["UTC", new Date().toISOString()],
    ["Rows", rows.length],
    ...counts(rows),
    q ? ["Target pcs / SKU", target] : ["Tolerance %", p.tolerance],
    ["Pre-tax delta", total(rows)],
    ["Scope", scope],
    ["Handoff", disclaimer],
    [
      "Quote policy",
      "Whole cases, MOQ in cases. Lowest price and least cash per eligible SKU.",
    ],
    ["Approved rules", "SKU", "Pack", "Old unit price"],
    ...p.rules.map((r) => ["Rule", r.sku, r.pack, r.old]),
  ]);
  const head = [
    "Status",
    "SKU",
    "Supplier",
    "Supplier file",
    "Supplier row",
    "Warehouse file",
    "Warehouse rows",
    "Candidates",
    "Currency",
    "Pieces",
    "Stock pcs",
    "Old / pc",
    "New / pc",
    "Change",
    "totalCostDelta",
    "Calculation",
    "Buyer check",
    "买家确认",
    "Cases",
    "Cash",
    "Extra pcs",
    "Lowest price",
    "Least cash",
  ];
  function line(r: Result) {
    return [
      r.status,
      r.a.sku,
      r.a.vendor,
      r.supplier ? r.a.sourceFile : "",
      r.supplier ? r.a.row : "",
      r.b[0]?.sourceFile ?? "",
      r.b.map((l) => l.row).join(", "),
      refs(r),
      r.a.currency,
      r.pieces,
      r.warehouseQty,
      r.old,
      r.unitPrice,
      r.pct,
      r.totalCostDelta,
      r.calc,
      ...questions[r.status],
      r.cases,
      r.cash,
      r.extra,
      r.lowest ? "Yes" : "",
      r.least ? "Yes" : "",
    ];
  }
  add("Exceptions_Hold", [
    head,
    ...rows.filter((r) => r.status.startsWith("HOLD")).map(line),
  ]);
  add("Matched", [
    head,
    ...rows.filter((r) => !r.status.startsWith("HOLD")).map(line),
  ]);
  add("Audit_Trail", [
    [...head, "Mapped supplier", "Mapped warehouse candidates", "Mappings"],
    ...rows.map((r) => [
      ...line(r),
      r.supplier ? JSON.stringify(r.a) : "",
      JSON.stringify(r.b),
      JSON.stringify(p.maps),
    ]),
  ]);
  return X.write(book, {
    type: "array",
    bookType: "xlsx",
    compression: true,
  }) as ArrayBuffer;
}
function safe(s: string) {
  return s.replace(/[\r\n]/g, " ").replace(/[\\*`_<>[\]#!|]/g, "\\$&");
}
export function summary({ rows, q, target, p }: Run, zh: boolean) {
  const t = (a: string, b: string) => (zh ? b : a);
  const hold = rows.filter((r) => r.status.startsWith("HOLD"));
  const lines = [
    "# " + title(q, zh),
    "",
    t(
      `Reviewed **${rows.length}** rows. **${hold.length}** require buyer confirmation.`,
      `本次审阅 **${rows.length}** 行，其中 **${hold.length}** 行需要买家确认。`,
    ),
    "",
    q
      ? t("Target pieces per SKU", "每个货号目标件数") + " " + safe(target)
      : t("Price tolerance", "价格容差") +
        " " +
        p.tolerance +
        "% · " +
        t("Pre-tax cost impact", "税前成本影响") +
        " " +
        safe(total(rows)),
    "",
    ...counts(rows).map(([k, v]) => "- `" + k + "` × " + v),
    "",
    "## " + t("Buyer review", "买家确认事项"),
    "",
  ];
  if (!hold.length) lines.push(t("No exceptions found.", "未发现待确认项。"));
  for (const r of hold)
    lines.push(
      [
        "- " +
          safe(
            r.a.sku +
              " · " +
              r.a.sourceFile +
              " #" +
              r.a.row +
              (r.supplier && r.b.length ? " ↔ " + refs(r) : ""),
          ) +
          " · `" +
          r.status +
          "`",
        safe(calculation(r, zh)),
        r.old
          ? safe(
              r.a.currency +
                " " +
                r.old +
                " → " +
                r.unitPrice +
                " (" +
                r.pct +
                ") Δ " +
                r.totalCostDelta,
            )
          : "",
        questions[r.status][+zh],
      ]
        .filter(Boolean)
        .join(" "),
    );
  if (q) {
    lines.push("", "## " + t("Whole-case options", "整箱采购方案"), "");
    for (const r of rows.filter((r) => r.status === "READY"))
      lines.push(
        "- " +
          safe(
            [
              r.a.sku,
              r.a.vendor || r.a.sourceFile,
              r.a.currency,
              r.unitPrice + "/pc",
              r.cases + t(" cases", " 箱"),
              r.pieces + t(" pcs", " 件"),
              t("cash ", "货款 ") + r.cash,
              t("extra ", "超买 ") + r.extra,
              r.lowest ? t("lowest unit price", "单价最低") : "",
              r.least ? t("least cash", "现金占用最少") : "",
            ]
              .filter(Boolean)
              .join(" · "),
          ),
      );
  }
  lines.push(
    "",
    "## " + t("Scope & Handoff", "核对范围与交付说明"),
    "",
    t(
      scope,
      "仅核对首张表，税前金额不含运费与关税。仅汇总可比记录，按币种分别计算净差额，不换汇、不分仓。",
    ),
    "",
    t(disclaimer, "库存和价格均未修改。所有决定由买家作出。"),
    "",
  );
  return lines.join("\n");
}
