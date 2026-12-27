import Decimal from "decimal.js";
import type { Line, Rule } from "./input";
const D = Decimal.clone({ precision: 60 });
const number = (x: string) =>
  /^\d{1,18}(\.\d{1,12})?$/.test(x) ? new D(x) : null;
const count = (x: string) => (/^\d{1,18}$/.test(x) ? new D(x) : null);
const key = (s: string) => (/^\d+$/.test(s) ? s.replace(/^0+(?=\d)/, "") : s);
const same = (l: Line) => JSON.stringify([l.sku, l.location]);
function group(lines: Line[], id: (l: Line) => string) {
  const groups = new Map<string, Line[]>();
  for (const l of lines) {
    const k = id(l);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(l);
  }
  return groups;
}
export const questions = {
  MATCHED: ["Within tolerance", "在容差内"],
  HOLD_LEADING_ZERO_AMBIGUITY: [
    "Can you confirm the exact SKU as text, including leading zeros?",
    "请提供包含前导零的文本货号，确认唯一对应行。",
  ],
  HOLD_LOCATION_SCOPE: [
    "Which listed locations does this quantity cover? No allocation made.",
    "数量覆盖哪些仓位？尚未分仓。",
  ],
  HOLD_DUPLICATE_KEY: [
    "Which duplicate row is authoritative?",
    "重复记录应以哪一行为准？",
  ],
  HOLD_QTY_MISMATCH: ["Which piece count is correct?", "请确认正确件数。"],
  HOLD_CURRENCY_MISMATCH: [
    "Can you confirm a common currency?",
    "请确认统一币种。",
  ],
  HOLD_MISSING_PACK_RULE: [
    "Can you confirm the unit and pieces per case?",
    "请确认单位和每箱件数。",
  ],
  HOLD_UNMATCHED_SKU: [
    "Can you provide the missing counterpart?",
    "请补充另一侧对应的货号记录。",
  ],
  HOLD_PRICE_CHANGE: [
    "Do you approve this price change?",
    "是否批准此次调价？",
  ],
  HOLD_INVALID_INPUT: [
    "Can you check quantities, prices and required fields?",
    "请核实数量、价格和必填字段。",
  ],
  READY: ["Quote eligible", "报价有效"],
};
export type Status = keyof typeof questions;
function result(a: Line, b: Line[] = [], supplier = true) {
  return {
    a,
    b,
    supplier,
    status: "MATCHED" as Status,
    calc: "",
    pieces: "",
    warehouseQty: "",
    old: "",
    unitPrice: "",
    pct: "",
    totalCostDelta: "",
    cases: "",
    cash: "",
    extra: "",
    lowest: false,
    least: false,
  };
}
export type Result = ReturnType<typeof result>;
const locationNote = " (all locations only / 仅全部仓位合计一致)";
export function calculation(r: Result, zh: boolean) {
  if (!r.calc.endsWith(locationNote)) return r.calc;
  return (
    r.calc.slice(0, -locationNote.length) +
    (zh ? "（仅全部仓位合计一致）" : " (all locations only)")
  );
}
function convert(l: Line, r?: Rule) {
  const cases = /^(case[s]?|ctns?|cartons?|箱|整箱)$/i.test(l.unit);
  const factor = cases
    ? count(r?.pack || l.pack)
    : /^(pcs?|pieces?|ea|件|个)$/i.test(l.unit)
      ? new D(1)
      : null;
  const qty = count(l.qty);
  return { factor, pieces: factor?.gt(0) && qty ? qty.mul(factor) : null };
}
export function audit(
  left: Line[],
  right: Line[],
  rules: Rule[] = [],
  tolerance = "0",
) {
  const index = group(right, (l) => key(l.sku)),
    supplierKeys = group(left, (l) => key(l.sku)),
    duplicates = group(left, same),
    used = new Set<Line>(),
    lookup = new Map(rules.map((r) => [r.sku.trim(), r]));
  const out = left.map((a) => {
    const candidates = index.get(key(a.sku)) ?? [];
    const z = result(a, candidates);
    const finish = (status: Status) => {
      z.status = status;
      z.b.forEach((l) => used.add(l));
      return z;
    };
    const r = lookup.get(a.sku),
      s = convert(a, r),
      price = number(a.price);
    if (s.pieces) {
      z.pieces = s.pieces.toFixed();
      z.calc = a.qty + " × " + s.factor + " = " + z.pieces + " pcs";
      if (price) {
        z.unitPrice = price.div(s.factor!).toFixed(2);
        z.calc +=
          " · " + a.price + " ÷ " + s.factor + " = " + z.unitPrice + "/pc";
      }
    }
    if (!a.sku) return finish("HOLD_INVALID_INPUT");
    if (
      a.risk ||
      candidates.some((l) => l.risk || l.sku !== a.sku) ||
      supplierKeys.get(key(a.sku))!.some((l) => l.risk || l.sku !== a.sku)
    )
      return finish("HOLD_LEADING_ZERO_AMBIGUITY");
    if (!candidates.length) return finish("HOLD_UNMATCHED_SKU");
    const scoped = candidates.filter((l) => l.location === a.location);
    if (a.location && scoped.length) z.b = scoped;
    if (
      duplicates.get(same(a))!.length > 1 ||
      group(z.b, same).size !== z.b.length
    )
      return finish("HOLD_DUPLICATE_KEY");
    const quantities = z.b.map((l) => convert(l, r).pieces);
    if (quantities.every((x) => x !== null))
      z.warehouseQty = (quantities as Decimal[])
        .reduce((sum, v) => sum.plus(v), new D(0))
        .toFixed();
    if (!scoped.length || z.b.length > 1) {
      z.calc +=
        " · " +
        z.b
          .map((l, i) => (l.location || "?") + " " + (quantities[i] ?? "?"))
          .join(" + ") +
        " = " +
        (z.warehouseQty || "?") +
        " pcs";
      if (z.b.length > 1 && z.pieces && z.pieces === z.warehouseQty)
        z.calc += locationNote;
      return finish("HOLD_LOCATION_SCOPE");
    }
    const w = z.b[0];
    if (!count(a.qty) || !count(w.qty)) return finish("HOLD_INVALID_INPUT");
    if (!s.pieces || !z.warehouseQty) return finish("HOLD_MISSING_PACK_RULE");
    if (!a.currency || a.currency !== w.currency)
      return finish("HOLD_CURRENCY_MISMATCH");
    if (z.pieces !== z.warehouseQty) return finish("HOLD_QTY_MISMATCH");
    const old = number(r?.old || w.old || a.old);
    if (
      !price ||
      !old ||
      (!r?.old && w.old && a.old && !old.eq(number(a.old) ?? -1))
    )
      return finish("HOLD_INVALID_INPUT");
    z.old = old.toFixed(2);
    const base = old.mul(s.factor!),
      diff = price.minus(base);
    z.pct = base.isZero()
      ? "N/A"
      : diff.times(100).div(base).toDecimalPlaces(4).toString() + "%";
    z.totalCostDelta = diff.times(a.qty).toFixed(2);
    z.calc +=
      " · (" +
      a.price +
      " − " +
      old +
      " × " +
      s.factor +
      ") × " +
      a.qty +
      " = " +
      z.totalCostDelta;
    return finish(
      diff.abs().times(100).gt(base.times(tolerance))
        ? "HOLD_PRICE_CHANGE"
        : "MATCHED",
    );
  });
  for (const w of right)
    if (!used.has(w))
      out.push({
        ...result(w, [w], false),
        status: w.risk ? "HOLD_LEADING_ZERO_AMBIGUITY" : "HOLD_UNMATCHED_SKU",
      });
  return out;
}
export function compare(lines: Line[], target: string, rules: Rule[] = []) {
  const n = count(target),
    groups = group(lines, (l) => key(l.sku));
  const out: Result[] = [];
  for (const list of groups.values()) {
    const dup = group(list, (l) => l.vendor || l.sourceFile);
    const ambiguous = list.some((l) => l.risk || l.sku !== list[0].sku);
    const currency = list.some(
      (l) => !l.currency || l.currency !== list[0].currency,
    );
    const valid: { z: Result; price: Decimal; pack: Decimal; cash: Decimal }[] =
      [];
    for (const a of list) {
      const z = result(a);
      out.push(z);
      const pack = count(
          a.pack || rules.find((r) => r.sku.trim() === a.sku)?.pack || "",
        ),
        price = number(a.price),
        moq = count(a.moq);
      if (ambiguous) z.status = "HOLD_LEADING_ZERO_AMBIGUITY";
      else if (currency) z.status = "HOLD_CURRENCY_MISMATCH";
      else if (dup.get(a.vendor || a.sourceFile)!.length > 1)
        z.status = "HOLD_DUPLICATE_KEY";
      else if (
        !pack?.gt(0) ||
        (a.unit && !/^(cases?|箱|cartons?|ctns?)$/i.test(a.unit))
      )
        z.status = "HOLD_MISSING_PACK_RULE";
      else if (!n?.gt(0) || !price || !moq || !a.sku)
        z.status = "HOLD_INVALID_INPUT";
      else {
        const cases = D.max(n.div(pack).ceil(), moq),
          pcs = cases.mul(pack),
          cash = cases.mul(price);
        Object.assign(z, {
          status: "READY",
          cases: cases.toFixed(),
          pieces: pcs.toFixed(),
          extra: pcs.minus(n).toFixed(),
          cash: cash.toFixed(2),
          unitPrice: price.div(pack).toFixed(4),
          calc:
            price +
            " ÷ " +
            pack +
            " /pc · max(⌈" +
            n +
            " ÷ " +
            pack +
            "⌉, " +
            moq +
            ") = " +
            cases +
            " × " +
            price +
            " = " +
            cash.toFixed(2),
        });
        valid.push({ z, price, pack, cash });
      }
    }
    for (const v of valid) {
      v.z.lowest = valid.every((x) =>
        v.price.mul(x.pack).lte(x.price.mul(v.pack)),
      );
      v.z.least = valid.every((x) => v.cash.lte(x.cash));
    }
  }
  return out;
}
export function total(rows: Result[]) {
  const sums = new Map<string, Decimal>();
  for (const r of rows)
    if (r.totalCostDelta)
      sums.set(
        r.a.currency,
        (sums.get(r.a.currency) ?? new D(0)).plus(r.totalCostDelta),
      );
  return (
    Array.from(
      sums,
      ([k, v]) => k + " " + (v.gt(0) ? "+" : "") + v.toFixed(2),
    ).join(" / ") || "—"
  );
}
