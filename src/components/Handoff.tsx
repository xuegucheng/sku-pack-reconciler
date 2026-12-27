import { useState } from "react";
import { summary, workbook, type Run } from "../export/report";
import { profile, type Profile } from "../engine/input";
function save(name: string, value: string | ArrayBuffer) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([value], { type: "application/octet-stream" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export default function Handoff({
  run,
  zh,
  update,
  disabled,
}: {
  run: Run;
  zh: boolean;
  update: (p: Profile) => void;
  disabled: boolean;
}) {
  const [msg, M] = useState("");
  const t = (a: string, b: string) => (zh ? b : a);
  async function act(fn: () => unknown) {
    try {
      await fn();
      M(t("Done", "完成"));
    } catch (e) {
      M(String(e));
    }
  }
  const off = disabled || !run.rows.length;
  return (
    <>
      <div className="flex flex-wrap gap-2 my-3">
        <button
          disabled={off}
          className="primary"
          onClick={() =>
            act(() => save("reconciliation_report.xlsx", workbook(run)))
          }
        >
          ↓ Excel
        </button>
        {["en", "zh"].map((lang, i) => (
          <div className="flex gap-1" key={lang}>
            <button
              disabled={off}
              onClick={() =>
                act(() =>
                  save("client_summary_" + lang + ".md", summary(run, !!i)),
                )
              }
            >
              ↓ {i ? "中文" : "EN"} .md
            </button>
            <button
              disabled={off}
              onClick={() =>
                act(() => navigator.clipboard.writeText(summary(run, !!i)))
              }
            >
              {t("Copy", "复制")} {i ? "中文" : "EN"}
            </button>
          </div>
        ))}
      </div>
      <div className="flex gap-2 flex-wrap items-center">
        <button
          disabled={disabled}
          onClick={() =>
            act(() =>
              save(
                "mapping_profile.json",
                JSON.stringify(profile(run.p), null, 2),
              ),
            )
          }
        >
          ↓ {t("Save profile", "保存规则")}
        </button>
        <label className="btn">
          ↑ {t("Import profile", "导入规则")}
          <input
            type="file"
            accept=".json"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f)
                act(async () => update(profile(JSON.parse(await f.text()))));
              e.target.value = "";
            }}
          />
        </label>
        <small role="status">{msg}</small>
      </div>
      <p>
        {t(
          "Import profiles after loading files. Verify column positions before use.",
          "请先加载文件再导入规则，并检查列顺序。",
        )}
      </p>
    </>
  );
}
