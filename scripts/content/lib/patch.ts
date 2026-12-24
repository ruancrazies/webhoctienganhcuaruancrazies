import { parse } from "csv-parse/sync";

/** Một ô cần sửa: `cu` là giá trị phải đang có trên Sheet, lệch thì không sửa mà báo lại. */
export type PatchEdit = { tab: string; key: string; cot: string; cu: string; moi: string };
export type PatchDrop = { tab: string; key: string };
export type RawTab = { header: string[]; rows: string[][] };
export type PatchReport = {
  edited: number;
  already: number;
  dropped: number;
  /** Dòng cần bỏ nhưng không còn trên Sheet. */
  absent: number;
  moved: number;
  conflicts: string[];
};

const norm = (s: string | undefined) => (s ?? "").normalize("NFC").trim();

export function parseRaw(text: string): RawTab {
  const [header = [], ...rows] = parse(text, { bom: true, relax_column_count: true, relax_quotes: true }) as string[][];
  return { header: header.map(norm), rows };
}

export function toCsv({ header, rows }: RawTab): string {
  const cell = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  // Bỏ các cột không có tiêu đề ở cuối bảng (Google xuất kèm cột trống).
  const width = header.reduce((w, h, i) => (h ? i + 1 : w), 0);
  const line = (r: string[]) => Array.from({ length: width }, (_, i) => cell(r[i] ?? "")).join(",");
  return [header, ...rows].map(line).join("\n") + "\n";
}

/**
 * Áp bản vá lên bản sao các tab (sửa tại chỗ). `key` không bao giờ đổi.
 * Dòng có `cefr` mới khác tab đang đứng thì được chuyển sang tab của cấp đó.
 */
export function applyPatch(tabs: Map<string, RawTab>, edits: PatchEdit[], drops: PatchDrop[], wordTabs: string[]): PatchReport {
  const rep: PatchReport = { edited: 0, already: 0, dropped: 0, absent: 0, moved: 0, conflicts: [] };
  const words = new Set(wordTabs);

  // Key của từ là duy nhất trên mọi tab cấp độ, nên tra chung để vá được cả dòng đã chuyển tab.
  const where = new Map<string, { tab: RawTab; row: string[] }>();
  const id = (tab: string, key: string) => `${words.has(tab) ? "word" : tab}\u0000${key}`;
  for (const [name, tab] of tabs) {
    const k = tab.header.indexOf("key");
    if (k >= 0) for (const row of tab.rows) where.set(id(name, norm(row[k])), { tab, row });
  }

  for (const e of edits) {
    const at = where.get(id(e.tab, e.key));
    const c = at ? at.tab.header.indexOf(e.cot) : -1;
    if (!at || c < 0 || e.cot === "key") {
      rep.conflicts.push(`${e.tab} ${e.key}: không tìm thấy dòng hoặc cột "${e.cot}"`);
      continue;
    }
    const now = norm(at.row[c]);
    if (now === norm(e.moi)) rep.already++;
    else if (now === norm(e.cu)) {
      while (at.row.length <= c) at.row.push("");
      at.row[c] = e.moi;
      rep.edited++;
    } else rep.conflicts.push(`${e.tab} ${e.key}.${e.cot}: đang là "${now}", bản vá chờ "${e.cu}"`);
  }

  const gone = new Set<string[]>();
  for (const d of drops) {
    const at = where.get(id(d.tab, d.key));
    if (at) gone.add(at.row);
    else rep.absent++;
  }
  rep.dropped = gone.size;
  for (const tab of tabs.values()) tab.rows = tab.rows.filter((r) => !gone.has(r));

  for (const name of wordTabs) {
    const from = tabs.get(name);
    const c = from?.header.indexOf("cefr") ?? -1;
    if (!from || c < 0) continue;
    from.rows = from.rows.filter((row) => {
      const to = norm(row[c]);
      const dest = to !== name && words.has(to) ? tabs.get(to) : undefined;
      if (!dest) return true;
      dest.rows.push(dest.header.map((h) => (h ? (row[from.header.indexOf(h)] ?? "") : "")));
      rep.moved++;
      return false;
    });
  }
  return rep;
}
