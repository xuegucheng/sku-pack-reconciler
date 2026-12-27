import { useEffect, useState } from "react";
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
  const [notice, setNotice] = useState<{ id: string; error?: string } | null>(
    null,
  );
  useEffect(() => {
    if (!notice || notice.error) return;
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  const t = (a: string, b: string) => (zh ? b : a);
  function feedback(id: string) {
    if (notice?.id !== id) return null;
    const success = id.startsWith("copy")
      ? t("Copied ✓", "已复制 ✓")
      : id === "import"
        ? t("Imported ✓", "已导入 ✓")
        : t("Saved ✓", "已保存 ✓");
    return (
      <span className="self-center text-xs font-semibold" role="status">
        {notice.error || success}
      </span>
    );
  }
  async function act(id: string, fn: () => unknown) {
    try {
      await fn();
      setNotice({ id });
    } catch (e) {
      setNotice({
        id,
        error: id.startsWith("copy")
          ? t(
              "Copy failed. Check clipboard permissions.",
              "复制失败，请检查剪贴板权限。",
            )
          : id === "import"
            ? t(
                "Import failed. Check the profile.",
                "导入失败，请检查规则文件。",
              )
            : t(
                "Save failed. Check the report and profile.",
                "保存失败，请检查报告和规则。",
              ),
      });
    }
  }
  const off = disabled || !run.rows.length;
  return (
    <>
      <div className="flex flex-wrap gap-2 my-3">
        <div className="flex gap-1">
          <button
            disabled={off}
            className="primary"
            onClick={() =>
              act("excel", () =>
                save("reconciliation_report.xlsx", workbook(run)),
              )
            }
          >
            ↓ Excel
          </button>
          {feedback("excel")}
        </div>
        {["en", "zh"].map((lang, i) => (
          <div className="flex gap-1 flex-wrap" key={lang}>
            <div className="flex gap-1">
              <button
                disabled={off}
                onClick={() =>
                  act(lang, () =>
                    save("client_summary_" + lang + ".md", summary(run, !!i)),
                  )
                }
              >
                ↓ {i ? "中文" : "EN"} .md
              </button>
              {feedback(lang)}
            </div>
            <div className="flex gap-1">
              <button
                disabled={off}
                onClick={() =>
                  act("copy-" + lang, () =>
                    navigator.clipboard.writeText(summary(run, !!i)),
                  )
                }
              >
                {t("Copy", "复制")} {i ? "中文" : "EN"}
              </button>
              {feedback("copy-" + lang)}
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-2 flex-wrap items-center">
        <div className="flex gap-1">
          <button
            disabled={disabled}
            onClick={() =>
              act("profile", () =>
                save(
                  "mapping_profile.json",
                  JSON.stringify(profile(run.p), null, 2),
                ),
              )
            }
          >
            ↓ {t("Save profile", "保存规则")}
          </button>
          {feedback("profile")}
        </div>
        <label className="btn">
          ↑ {t("Import profile", "导入规则")}
          <input
            type="file"
            accept=".json"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f)
                act("import", async () =>
                  update(profile(JSON.parse(await f.text()))),
                );
              e.target.value = "";
            }}
          />
        </label>
        {feedback("import")}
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
