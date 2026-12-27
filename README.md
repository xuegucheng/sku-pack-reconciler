# SKU Pack Reconciler

[Open the bilingual demo](https://xuegucheng.github.io/sku-pack-reconciler/) · [Fictional samples](samples/) · [MIT](LICENSE)

A CSV diff compares cells. This tool maps multilingual Excel and CSV columns, converts cases to pieces, checks price changes, compares whole-case MOQ spending and produces a buyer report with ambiguous rows on **HOLD**.

## Try it in a minute

The inventory demo opens with four fictional supplier rows. The matching warehouse sheet has six rows. The signed pre-tax impact is **+USD 20.00** across comparable lines.

| SKU | Supplier → warehouse rows | Evidence | Decision |
| --- | --- | --- | --- |
| BR-01 | 2 → 2 | 10 cases × 12 = 120 pcs. USD 60 ÷ 12 = 5.00/pc | MATCHED |
| BL-10 | 3 → 3 | 50 pcs at 5.40 vs 5.00. +8%, +20.00 | HOLD_PRICE_CHANGE |
| 17 | 4 → 4, 5 | Both 17 and 0017 exist. Neither is selected. | HOLD_LEADING_ZERO_AMBIGUITY |
| GN-03 | 5 → 6, 7 | East 18 + West 6 = 24 only across both locations | HOLD_LOCATION_SCOPE |

Switch to **Supplier MOQ Comparison**. For 100 pieces, Supplier A charges 5.00/pc but requires 10 cases of 12. The buyer pays 600 and stores 20 extra. Supplier B charges 5.40/pc and supplies exactly 100 for 540. **B saves 60 in cash today.**

## Run locally

Use Node.js 24 and npm. Installation requires network access to npm and the SheetJS distribution. The built application needs neither Node.js nor a connection.

```sh
npm ci
npm test
npm run build
```

Double-click **dist/index.html** or copy that single file to an offline computer. All JavaScript and CSS are embedded. The production page blocks network connections through a Content Security Policy. For development use `npm run dev` with Vite live reload. Use `npm run preview` to inspect the production build over localhost.

## Workflow and data contract

1. **Load files.** Drop a supplier and warehouse pair from [samples](samples/) or load quotes in the second tab. Each sample comes in CSV and XLSX. Use the pair ending in `-zh` to test duplicate keys, missing packs, quantity differences and currency conflicts. The first real file clears that tab's fictional inputs and rules. Clear or reload before a new job.
2. **Map columns.** Check each file's dropdowns. The first sheet and row 1 headers are used. CSV decoding tries UTF-8 then GBK. Verify Chinese characters. Blank lines retain their positions. Use text for identifiers. Outer whitespace is trimmed for matching, case is significant. Numeric Excel identifiers are held even when a display format shows zeros. A CSV cannot reveal digits already lost upstream.
3. **Review.** Filter HOLD, matched or all. Each decision shows its source and the first blocking reason. Correct issues in an authorized copy and rerun. A warehouse-only row also appears on HOLD. The total row count includes those rows. A candidate list never means an allocation.
4. **Export.** Filters do not limit exports. The workbook includes Summary, Exceptions_Hold, Matched (eligible offers in quote mode) and Audit_Trail. Copy or download English and Chinese Markdown. Clipboard access depends on browser permissions. Save mapping_profile.json for reuse after loading files with the same column order. Positions are zero-based, with -1 for unmapped. Profiles include rules and tolerance. Check them before relying on a result.

### Inventory contract

- Map SKU, quantity, unit, currency and location on both sides. The supplier needs price per listed unit. Supply Old Unit Price per piece on either side or in the rules. A warehouse Price column can be manually mapped to Old Unit Price if it represents that reference.
- Quantities are nonnegative integers. Use pcs, pieces, ea, 件 or 个, and cases, cartons, ctn or 箱. Case rows require a positive Pack Size. Approved SKU rules take priority over row packs and old prices. The built-in demo uses rules. The downloadable supplier sample includes its packs.
- Exact SKU and location define the inventory key. A missing location on one side triggers review. Two blank locations represent the same unspecified scope only for a unique key. Duplicate keys are held. Different or missing currencies block price comparisons.
- Enter plain decimals without currency symbols. Decimal arithmetic compares absolute percentage change to tolerance (default 0%, equality allowed). A change from zero is held with percentage unavailable. Delta uses the original quoted unit price minus old piece price × pack, multiplied by quoted quantity. Round each line to cents before summing separately by currency. Taxes, duties, freight and noncomparable rows are excluded.

### Quote contract

Map Supplier, SKU, Pack Size, Price per case, MOQ in cases and Currency. Use multiple rows in one file or two files. File name identifies the vendor when Supplier is absent. A SKU rule can supply a missing pack. Each SKU gets the same positive integer target. Required cases equal the greater of MOQ and target divided by pack rounded up. Rankings use unrounded costs among eligible offers per SKU. Mixed currencies suspend comparison.

## What this tool does NOT do

- No cloud processing, uploads, analytics, database or persistent browser storage. The hosted demo requires an initial page request. Use the standalone file for a fully disconnected session.
- No store write-back, stock moves, purchase orders, automatic zero padding or inferred warehouse allocation.
- No PDF OCR, currency conversion or spreadsheet formula recalculation. Use static exports. Large files are limited by browser memory and Excel cell limits.

Reports include filenames and source values, including unmapped columns in the audit trail. Review before sharing. Downloads and copied text remain under your control after the tab closes. Never commit operational spreadsheets.

## Development and GitHub Pages

React, TypeScript, Vite and Tailwind power the workbench. The UI-independent engine uses SheetJS, Papa Parse and decimal.js. See [engine](src/engine/), [exports](src/export/), [components](src/components/) and [fixtures](src/fixtures/). Run `node scripts/samples.mjs` to regenerate the fictional files. Vitest covers both engines and workbook round trips.

Set **Settings → Pages → Build and deployment → Source → GitHub Actions**. Push to main or run **Test and deploy Pages** manually. The [workflow](.github/workflows/deploy-pages.yml) runs tests and builds before deploying dist. Relative Vite paths support repository subdirectories. Only the static build is deployed.

## 简中速览

打开演示即可看到 1 行匹配、3 行待确认，税前可比差额为 +20 美元。切到报价页，采购 100 件时，B 的单件价更高，但本次少付 60 美元，也没有多买库存。

断网使用时，构建后直接双击 `dist/index.html`。库存模式拖入同名语言的供应商表和仓库表，确认列映射、包装规则及价格容差，再查看 HOLD 并导出报告。报价模式按箱填写价格和起订量。首张表第 1 行为表头，货号请存为文本。前导零、跨仓归属或包装规则不明确时等待人工确认。工具不会修改原表。审计轨迹包含原始数据，交付前请检查。
