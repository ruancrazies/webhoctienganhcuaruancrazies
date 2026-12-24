import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { parse } from "csv-parse/sync";
import { loadSheetConfig } from "../../content/schema/config";
import { loadEnv } from "./lib/env";
import { applyPatch, parseRaw, toCsv, type PatchDrop, type PatchEdit, type RawTab } from "./lib/patch";
import { csvUrl, fetchText, tabSources } from "./lib/sheet";

/**
 * npm run content:patch -- --patch <thư mục có sua.csv, bo.csv> [--from-dir <CSV>] --out-dir <thư mục>
 * Áp bản vá lên BẢN SAO các tab và ghi ra CSV. Không ghi vào Google Sheet hay DB.
 */
async function main() {
  loadEnv();
  const { values: v } = parseArgs({
    options: { patch: { type: "string" }, "from-dir": { type: "string" }, "out-dir": { type: "string" } },
  });
  if (!v.patch || !v["out-dir"]) throw new Error("Cần --patch <thư mục bản vá> và --out-dir <thư mục ghi CSV>.");
  const read = <T>(f: string) => {
    const file = path.join(v.patch!, f);
    return existsSync(file) ? (parse(readFileSync(file, "utf8"), { columns: true, bom: true }) as T[]) : [];
  };
  const edits = read<PatchEdit>("sua.csv");
  const drops = read<PatchDrop>("bo.csv");
  if (edits.length + drops.length === 0) throw new Error(`Không có sua.csv hoặc bo.csv trong ${v.patch}.`);

  const cfg = loadSheetConfig();
  const tabs = new Map<string, RawTab>();
  for (const src of tabSources(cfg)) {
    if (v["from-dir"]) {
      const file = path.join(v["from-dir"], `${src.name}.csv`);
      if (existsSync(file)) tabs.set(src.name, parseRaw(readFileSync(file, "utf8")));
    } else tabs.set(src.name, parseRaw(await fetchText(csvUrl(cfg.sheetId, src), src.name)));
  }

  const r = applyPatch(tabs, edits, drops, cfg.wordTabs.map((t) => t.name));
  mkdirSync(v["out-dir"], { recursive: true });
  for (const [name, tab] of tabs) writeFileSync(path.join(v["out-dir"], `${name}.csv`), toCsv(tab));

  console.log(`Sửa ${r.edited} ô (${r.already} ô đã đúng sẵn) · bỏ ${r.dropped} dòng (${r.absent} dòng đã vắng) · chuyển tab ${r.moved} dòng`);
  if (r.conflicts.length) {
    console.log(`⚠ ${r.conflicts.length} ô không sửa vì Sheet đã khác lúc lập bản vá:`);
    for (const c of r.conflicts.slice(0, 50)) console.log(`   ${c}`);
  }
  console.log(`Đã ghi ${tabs.size} tab vào ${v["out-dir"]}. Google Sheet và DB không đổi.`);
}

main().catch((e) => {
  console.error(`\n✖ ${(e as Error).message}`);
  process.exit(1);
});
