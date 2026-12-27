import Handoff from "./Handoff";
import { useState, useMemo, useRef } from "react";
import {
  fields,
  detect,
  csv,
  read,
  normalize,
  profile,
  type Table,
  type Profile,
} from "../engine/input";
import {
  audit,
  calculation,
  compare,
  questions,
  total,
  type Result,
} from "../engine/audit";
import * as demo from "../fixtures/demo";
const blank = (): Profile => ({
  maps: [detect([]), detect([])],
  rules: [],
  tolerance: "0",
});
function initial(q: boolean) {
  const tables = q
    ? [csv("quotes.csv", demo.quotes)]
    : [
        csv("supplier.csv", demo.supplier),
        csv("warehouse.csv", demo.warehouse),
      ];
  const p = blank();
  tables.forEach((t, i) => (p.maps[i] = detect(t.headers)));
  if (!q) p.rules = demo.rules;
  return { tables, p };
}
const names = [
  "SKU",
  "Qty",
  "Unit",
  "Pack size",
  "Price",
  "Old unit price",
  "MOQ",
  "Location",
  "Currency",
  "Supplier",
];
const cn = [
  "货号",
  "数量",
  "单位",
  "装箱数",
  "单价",
  "原单价",
  "起订箱数",
  "仓位",
  "币种",
  "供应商",
];
export default function App() {
  const [zh, Z] = useState(false),
    [q, Q] = useState(false);
  const t = (en: string, cn: string) => (zh ? cn : en);
  return (
    <>
      <header>
        <div className="wrap flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3 text-lg font-bold">
            <svg
              width="34"
              height="34"
              viewBox="0 0 32 32"
              fill="none"
              stroke="#69e2c0"
              strokeWidth="2"
            >
              <path d="M16 2 29 9v14l-13 7L3 23V9Z M3 9l13 7 13-7M16 16v14M10 5l13 7v6" />
            </svg>
            SKU Pack Reconciler
          </div>
          <span className="privacy">
            ●　
            {t(
              "100% Local Offline — Your spreadsheets never leave this browser",
              "100% 本地离线 — 你的表格始终留在此浏览器中",
            )}
          </span>
          <button onClick={() => Z(!zh)}>
            {zh ? "EN / 中文 ✓" : "EN ✓ / 中文"}
          </button>
        </div>
      </header>
      <main className="wrap">
        <nav>
          {["Inventory & Price Audit", "Supplier MOQ Comparison"].map(
            (v, i) => (
              <button key={i} aria-pressed={q === !!i} onClick={() => Q(!!i)}>
                {t(v, ["库存与价格核对", "供应商 MOQ 比价"][i])}
              </button>
            ),
          )}
        </nav>
        {[false, true].map((mode) => (
          <div key={+mode} hidden={q !== mode}>
            <Workspace q={mode} zh={zh} t={t} />
          </div>
        ))}
      </main>
    </>
  );
}
function Workspace({
  q,
  zh,
  t,
}: {
  q: boolean;
  zh: boolean;
  t: (a: string, b: string) => string;
}) {
  const [start] = useState(() => initial(q));
  const [tables, T] = useState<(Table | undefined)[]>(start.tables),
    [p, P] = useState(start.p),
    [sample, S] = useState(true),
    [target, N] = useState("100"),
    [filter, F] = useState(0),
    [error, E] = useState(""),
    [busy, B] = useState(false);
  const version = useRef(0);
  function reset(load: boolean) {
    version.current++;
    B(false);
    const x = initial(q);
    T(load ? x.tables : []);
    P(load ? x.p : blank());
    N("100");
    S(load);
    F(0);
    E("");
  }
  async function load(file: File, i: number) {
    const id = ++version.current;
    B(true);
    E("");
    try {
      const data = read(file.name, await file.arrayBuffer());
      if (version.current !== id) return;
      const next = sample ? [] : [...tables],
        pr = sample ? blank() : structuredClone(p);
      next[i] = data;
      pr.maps[i] = detect(data.headers);
      T(next);
      P(pr);
      S(false);
      F(0);
    } catch (e) {
      if (id === version.current) E(String(e));
    } finally {
      if (id === version.current) B(false);
    }
  }
  const { rows, warning } = useMemo(() => {
    let rows: Result[] = [],
      warning = "";
    try {
      profile(p);
      const lists = tables.map((d, i) => (d ? normalize(d, p.maps[i]) : []));
      if (q) rows = compare(lists.flat(), target, p.rules);
      else if (lists[0]?.length && lists[1]?.length)
        rows = audit(lists[0], lists[1], p.rules, p.tolerance);
    } catch (e) {
      warning = String(e);
    }
    return { rows, warning };
  }, [tables, p, target, q]);
  const holds = rows.filter((r) => r.status.startsWith("HOLD")),
    ok = rows.length - holds.length;
  const shown =
    filter === 0
      ? rows
      : filter === 1
        ? holds
        : rows.filter((r) => !r.status.startsWith("HOLD"));
  const pass = q ? t("Eligible", "有效报价") : t("Matched", "已匹配");
  const change = (fn: (x: Profile) => void) => {
    const next = structuredClone(p);
    fn(next);
    P(next);
  };
  return (
    <>
      <section className="flex justify-between items-center gap-3 flex-wrap my-5">
        <div>
          <h1>
            {q
              ? t("Compare purchase costs", "采购成本比价")
              : t("Reconciliation desk", "库存核对工作台")}
          </h1>
          <p>
            {sample
              ? t(
                  "Fictional demo · Loading a file clears both demo inputs and rules.",
                  "虚构演示 · 导入文件会清除两侧演示数据及规则。",
                )
              : t(
                  "Local session · Refresh to clear all data.",
                  "本地会话 · 刷新清空全部数据。",
                )}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => reset(false)}>{t("Clear", "清空")}</button>
          <button className="primary" onClick={() => reset(true)}>
            ↻　{t("Load fictional demo", "加载虚构演示")}
          </button>
        </div>
      </section>
      <div className="grid lg:grid-cols-[290px_minmax(0,1fr)] gap-5 items-start">
        <aside className="grid gap-4">
          <article>
            <h2>
              <b>1</b>
              {t("Load Files", "加载文件")}
            </h2>
            {[0, 1].map((i) => (
              <label
                className="drop"
                key={i}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!busy && e.dataTransfer.files[0])
                    load(e.dataTransfer.files[0], i);
                }}
              >
                <span>
                  ↑　
                  {q
                    ? t("Quote file", "报价文件") +
                      " " +
                      (i + 1) +
                      (i ? t(" (optional)", "（可选）") : "")
                    : i
                      ? t("Warehouse", "仓库表")
                      : t("Supplier", "供应商表")}
                </span>
                <strong>
                  {tables[i]?.sourceFile ||
                    t("Drop or browse", "拖入或选择文件")}
                </strong>
                {tables[i] && (
                  <small>
                    {tables[i]?.rows.length} {t("rows", "行")} ·{" "}
                    {tables[i]?.encoding}
                  </small>
                )}
                <input
                  disabled={busy}
                  className="sr-only"
                  type="file"
                  accept=".csv,.xls,.xlsx"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) load(f, i);
                    e.target.value = "";
                  }}
                />
              </label>
            ))}
            <p>
              {t(
                "First sheet · XLSX, XLS, CSV (UTF-8 → GBK fallback). Check headers after import.",
                "首张表 · XLSX、XLS、CSV（UTF-8 失败后尝试 GBK），请核对表头。",
              )}
            </p>
          </article>
          <article>
            <h2>
              <b>2</b>
              {t("Map Columns & Pack Rules", "映射列与包装规则")}
            </h2>
            <label className="flex items-center justify-between my-3">
              {q
                ? t("Target pieces / SKU", "每个 SKU 目标件数")
                : t("Price tolerance (%)", "价格容差 (%)")}
              <input
                className="w-20"
                value={q ? target : p.tolerance}
                onChange={(e) =>
                  q ? N(e.target.value) : P({ ...p, tolerance: e.target.value })
                }
              />
            </label>
            <p>
              {q
                ? t(
                    "Price and MOQ in cases. Use a supplier column for multiple offers.",
                    "价格与起订量均按箱，多份报价请填供应商列。",
                  )
                : t(
                    "Price per listed unit · Old price per piece.",
                    "报价按行内单位，原价按件。",
                  )}
            </p>
            {tables.map(
              (d, i) =>
                d && (
                  <details key={i}>
                    <summary>
                      {i + 1} · {d.sourceFile}
                    </summary>
                    {fields.map((f, j) => (
                      <label
                        key={f}
                        className="flex justify-between my-2 items-center"
                      >
                        {(zh ? cn : names)[j]}
                        <select
                          className="w-32"
                          value={p.maps[i][f]}
                          onChange={(e) =>
                            change(
                              (x) => (x.maps[i][f] = Number(e.target.value)),
                            )
                          }
                        >
                          <option value={-1}>—</option>
                          {d.headers.map((h, k) => (
                            <option key={k} value={k}>
                              {k + 1} · {h}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </details>
                ),
            )}
            <details>
              <summary>
                {t("SKU rules", "货号规则")} ({p.rules.length})
              </summary>
              <p>
                {q
                  ? t("Pack fallback only", "仅补充缺失装箱数")
                  : t("Approved overrides", "已批准的覆盖值")}
              </p>
              <div className="grid grid-cols-[2fr_1fr_1fr_22px] gap-1">
                SKU <span>{t("Pack", "包装")}</span>
                <span>{t("Old", "原价")}</span>
                <span />
                {p.rules.map((r, i) => (
                  <div className="contents" key={i}>
                    {(["sku", "pack", "old"] as const).map((f) => (
                      <input
                        aria-label={f}
                        key={f}
                        disabled={q && f === "old"}
                        value={r[f]}
                        onChange={(e) =>
                          change((x) => (x.rules[i][f] = e.target.value))
                        }
                      />
                    ))}
                    <button
                      className="!p-0"
                      onClick={() => change((x) => x.rules.splice(i, 1))}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <button
                className="mt-2"
                onClick={() =>
                  change((x) => x.rules.push({ sku: "", pack: "", old: "" }))
                }
              >
                + SKU
              </button>
            </details>
          </article>
        </aside>
        <div className="grid gap-4 min-w-0">
          {(error || warning || busy) && (
            <article role="alert">
              {busy ? t("Reading…", "读取中…") : error || warning}
            </article>
          )}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            {[
              t("Total rows", "总行数"),
              pass,
              t("On hold", "待确认"),
              q
                ? t("Lowest cash offers", "最低货款报价数")
                : t("Pre-tax impact", "税前成本影响"),
            ].map((label, i) => (
              <article className={"metric m" + i} key={i}>
                {label}
                <strong>
                  {
                    [
                      rows.length,
                      ok,
                      holds.length,
                      q ? rows.filter((r) => r.least).length : total(rows),
                    ][i]
                  }
                </strong>
              </article>
            ))}
          </div>
          <article className="!p-0 overflow-hidden">
            <div className="flex flex-wrap justify-between items-center gap-2 p-4">
              <h2>
                <b>3</b>
                {q
                  ? t("Compare Offers & Exceptions", "对比报价与异常")
                  : t("Review Exceptions", "审阅异常")}
              </h2>
              <div className="flex gap-1">
                {[t("All", "全部"), "HOLD", pass].map((v, i) => (
                  <button
                    key={i}
                    aria-pressed={filter === i}
                    onClick={() => F(i)}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
            {q && (
              <p className="px-4 pb-3">
                {t(
                  "Compare per SKU. The lowest unit price may require more cash due to MOQ and overbuy.",
                  "按货号比价。受起订量和超买影响，单件最低价可能需要更多现金。",
                )}
              </p>
            )}
            <div className="overflow-auto max-h-[610px]">
              <table>
                <thead>
                  <tr>
                    {[
                      t("SKU / Source", "货号 / 来源"),
                      q
                        ? t("Order / Extra", "采购 / 超买")
                        : t("Warehouse", "仓库"),
                      t("Calculation", "计算过程"),
                      t("Decision / Buyer check", "状态 / 买家确认"),
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r, i) => (
                    <tr key={i}>
                      <td>
                        <strong>{r.a.sku || "—"}</strong> {r.a.vendor}
                        <small>
                          {r.a.sourceFile} #{r.a.row}
                          {r.a.location && " · " + r.a.location}
                        </small>
                      </td>
                      <td>
                        {q
                          ? r.cases && (
                              <>
                                {r.cases} {t("cases", "箱")} · {r.pieces}{" "}
                                {t("pcs", "件")}
                                <small>
                                  +{r.extra} {t("extra", "超买")}
                                </small>
                              </>
                            )
                          : r.b.map((l) => (
                              <small key={l.row}>
                                {l.sourceFile} #{l.row} · {l.sku} {l.location}{" "}
                                {l.qty} {l.unit}
                              </small>
                            ))}
                      </td>
                      <td>
                        {r.a.currency} {calculation(r, zh) || "—"}
                        <small>
                          {q
                            ? r.cash && r.unitPrice + " /pc · " + r.cash
                            : r.old &&
                              r.old +
                                " → " +
                                r.unitPrice +
                                " (" +
                                r.pct +
                                ") · Δ " +
                                r.totalCostDelta}
                        </small>
                      </td>
                      <td>
                        <em
                          className={r.status.startsWith("HOLD") ? "hold" : ""}
                        >
                          {r.status}
                        </em>
                        {r.lowest && (
                          <small>◆ {t("Lowest unit price", "单价最低")}</small>
                        )}
                        {r.least && (
                          <small>◆ {t("Least cash", "现金占用最少")}</small>
                        )}
                        <small>{questions[r.status][+zh]}</small>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!shown.length && (
              <p className="p-6">
                {t(
                  "No rows to show. Check files and filters.",
                  "暂无记录，请检查文件与筛选条件。",
                )}
              </p>
            )}
          </article>
          <article>
            <h2>
              <b>4</b>
              {t("Export Client Handoff", "导出客户交付物")}
            </h2>
            <p>
              {t(
                "All rows · No source edits · Buyer approval required",
                "全部记录 · 不修改源数据 · 决策由买家确认",
              )}
            </p>
            <Handoff
              run={{ rows, p, q, target }}
              zh={zh}
              update={P}
              disabled={busy || !!error || !!warning}
            />
          </article>
        </div>
      </div>
    </>
  );
}
