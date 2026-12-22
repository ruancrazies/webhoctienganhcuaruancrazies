/**
 * Nhập bộ bài đọc OneStopEnglish (ba thư mục Ele-Txt / Int-Txt / Adv-Txt) vào content/reading.
 *
 *   npm run reading:import -- "<thư mục đã giải nén>"
 *
 * - Tiêu đề và chủ đề: content/reading/titles.psv (tên file gốc | chủ đề | tiêu đề). Bài không có trong đó thì báo lỗi.
 * - Sửa lỗi ký tự của file nguồn (chữ ghép ﬁ/ﬂ, BOM, cp1252, dấu cách thừa) nhưng không đổi câu chữ.
 * - "Từ nên biết" của mỗi bản chọn từ content/backup/words.jsonl; lúc chạy, nghĩa vẫn lấy từ DB theo key.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { READ_LEVELS, READ_LEVEL_INFO, READ_TOPICS, isHeading, lemmaCandidates, tokenize, type CatalogEntry, type ReadArticle, type ReadLevel, type ReadTopic, type VocabRef } from "../../src/core/reading";
import { CEFR_ORDER, type Cefr } from "../../src/core/types";

const OUT = path.join("content", "reading");
const FOLDERS: Record<ReadLevel, { dir: string; tag: string }> = {
  easy: { dir: "Ele-Txt", tag: "ele" },
  medium: { dir: "Int-Txt", tag: "int" },
  hard: { dir: "Adv-Txt", tag: "adv" },
};
/** File Elementary của ba bài này chứa nhầm nội dung bài khác trong bộ gốc nên bỏ. */
const WRONG_FILES = new Set(["easy|Royal Baby", "easy|WNL Arctic Ramadan", "easy|WNL The millenials"]);
const VOCAB_PER_TEXT = 10;

const root = process.argv[2];
if (!root || !existsSync(root)) {
  console.error('Cách dùng: npm run reading:import -- "<thư mục chứa Ele-Txt, Int-Txt, Adv-Txt>"');
  process.exit(1);
}

function decode(buf: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("windows-1252").decode(buf);
  }
}

function toParas(raw: string): string[] {
  const text = raw
    .replace(/^\uFEFF/, "")
    .replace(/([ﬁﬂ]) (?=[a-z])/g, "$1")
    .replace(/ﬁ/g, "fi")
    .replace(/ﬂ/g, "fl")
    .replace(/\s+([’'](?:s|re|ve|ll|t|d|m)\b)/g, "$1")
    .replace(/\bri fle\b/g, "rifle")
    .replace(/offi ce/g, "office")
    .replace(/bird- watcher/g, "bird-watcher")
    .replace(/hopethe/g, "hope the")
    .replace(/Asiaas/g, "Asia as")
    .replace(/said’yes’/g, "said ‘yes’");
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const p = line.replace(/\s+/g, " ").trim();
    if (!p || /^(?:Introduction|Intermediate|Elementary|Advanced)$/.test(p) || /^US shutdown: Christine Lagarde/.test(p)) continue;
    // dòng bắt đầu bằng chữ thường là phần bị ngắt của đoạn trước
    if (/^\p{Ll}/u.test(p) && out.length && !isHeading(out[out.length - 1])) out[out.length - 1] += ` ${p}`;
    else if (/^\d+\.? \S/.test(p) && p.length < 60 && !/[.!”]$/.test(p)) out.push(`# ${p}`);
    else out.push(p);
  }
  return out;
}

type W = { key: string; en: string; vi: string; cefr: Cefr; freq_rank: number; status: string };
const dict = new Map<string, W[]>();
for (const line of readFileSync(path.join("content", "backup", "words.jsonl"), "utf8").split("\n")) {
  if (!line) continue;
  const w = JSON.parse(line) as W;
  if (w.status === "active") dict.set(w.en, [...(dict.get(w.en) ?? []), w]);
}

/** Từ hợp cấp của bản (cấp đó và cấp kế trên); chỉ nhận từ có đúng một mục trong từ điển để không gán nhầm nghĩa. */
function pickVocab(paras: string[], level: ReadLevel): VocabRef[] {
  const base = CEFR_ORDER.indexOf(READ_LEVEL_INFO[level].cefr);
  const tokens = paras.filter((p) => !isHeading(p)).flatMap((p) => tokenize(p).filter((t) => t.word).map((t) => t.text));
  const capital = new Set(tokens.filter((t) => /^\p{Lu}/u.test(t)).map((t) => t.toLowerCase()));
  const found = new Map<string, { w: W; form: string }>();
  for (const form of new Set(tokens)) {
    if (!/^[a-z]{4,}$/.test(form) || capital.has(form)) continue;
    // Dạng gặp trong bài có sẵn mục riêng thì dùng mục đó (master không phải mast); không có mới đoán dạng gốc.
    const hit = lemmaCandidates(form).find((x) => dict.has(x));
    const entries = hit && dict.get(hit);
    if (!entries || entries.length !== 1 || /^\p{Lu}/u.test(entries[0].vi)) continue;
    const w = entries[0];
    const i = CEFR_ORDER.indexOf(w.cefr);
    if (i < base || i > base + 1 || found.has(w.key)) continue;
    // "found", "thinks" có mục riêng ở B1 nhưng gốc là từ dễ: bỏ.
    if (lemmaCandidates(form).some((x) => dict.get(x)?.some((e) => CEFR_ORDER.indexOf(e.cefr) < base))) continue;
    found.set(w.key, { w, form });
  }
  const best = [...found.values()].sort((a, b) => a.w.freq_rank - b.w.freq_rank).slice(0, VOCAB_PER_TEXT);
  const order = new Map(tokens.map((t, i) => [t, i] as const).reverse());
  return best.sort((a, b) => order.get(a.form)! - order.get(b.form)!).map(({ w, form }) => ({ key: w.key, form }));
}

const slugify = (s: string) => s.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const titles = new Map(
  readFileSync(path.join(OUT, "titles.psv"), "utf8").trim().split(/\r?\n/).slice(1).map((l) => {
    const [source, topic, title] = l.split("|");
    if (!(topic in READ_TOPICS)) throw new Error(`Chủ đề lạ "${topic}" ở "${source}"`);
    return [source, { topic: topic as ReadTopic, title }] as const;
  }),
);

const texts = new Map<string, Partial<Record<ReadLevel, string[]>>>();
for (const level of READ_LEVELS) {
  const { dir, tag } = FOLDERS[level];
  // Int-Txt có thư mục con cùng tên: bản trong đó mới còn đủ dấu nháy, dấu ngoặc và gạch ngang.
  const nested = path.join(root, dir, dir);
  const from = existsSync(nested) ? nested : path.join(root, dir);
  for (const f of readdirSync(from).filter((x) => x.endsWith(".txt"))) {
    const source = f.replace(new RegExp(`\\s*-\\s*${tag}\\.txt$`, "i"), "").trim();
    if (WRONG_FILES.has(`${level}|${source}`)) continue;
    if (!titles.has(source)) throw new Error(`Thiếu tiêu đề cho "${source}" trong titles.psv`);
    texts.set(source, { ...texts.get(source), [level]: toParas(decode(readFileSync(path.join(from, f)))) });
  }
}

rmSync(path.join(OUT, "texts"), { recursive: true, force: true });
mkdirSync(path.join(OUT, "texts"), { recursive: true });
const catalog: CatalogEntry[] = [];
for (const [source, { topic, title }] of titles) {
  const byLevel = texts.get(source);
  if (!byLevel) throw new Error(`titles.psv có "${source}" nhưng không thấy file`);
  const a: ReadArticle = { slug: slugify(title), title, topic, levels: {} };
  if (catalog.some((c) => c.slug === a.slug)) throw new Error(`Trùng slug "${a.slug}"`);
  for (const level of READ_LEVELS) {
    const paras = byLevel[level];
    if (paras) a.levels[level] = { words: paras.join(" ").split(/\s+/).length, paras, vocab: pickVocab(paras, level) };
  }
  writeFileSync(path.join(OUT, "texts", `${a.slug}.json`), JSON.stringify(a, null, 1) + "\n");
  catalog.push({ slug: a.slug, title, topic, words: Object.fromEntries(Object.entries(a.levels).map(([l, t]) => [l, t.words])) });
}
catalog.sort((a, b) => a.title.localeCompare(b.title, "en"));
writeFileSync(path.join(OUT, "catalog.json"), "[\n" + catalog.map((c) => JSON.stringify(c)).join(",\n") + "\n]\n");
console.log(`${catalog.length} bài, ${catalog.reduce((n, c) => n + Object.keys(c.words).length, 0)} bản.`);
