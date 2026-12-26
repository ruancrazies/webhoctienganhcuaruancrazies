/**
 * Nhập bộ bài đọc OneStopEnglish (ba thư mục Ele-Txt / Int-Txt / Adv-Txt) vào content/reading.
 *
 *   npm run reading:import -- "<thư mục đã giải nén>"
 *   npm run reading:import                              (giữ bài OneStopEnglish đã nhập, chỉ dựng lại phần tự viết, câu hỏi và ví dụ)
 *
 * - Tiêu đề và chủ đề: content/reading/titles.psv (tên file gốc | chủ đề | tiêu đề). Bài không có trong đó thì báo lỗi.
 * - Sửa lỗi ký tự của file nguồn (chữ ghép ﬁ/ﬂ, BOM, cp1252, dấu cách thừa) nhưng không đổi câu chữ.
 * - content/reading/own/<slug>.txt: bản do web tự viết (bài A1/A2 và mức còn thiếu của bài có sẵn).
 * - content/reading/questions/*.txt: câu hỏi đọc hiểu; dòng "* " là đáp án đúng, "- " là đáp án sai, "= " là giải thích.
 * - examples.json: câu ví dụ cho từ vựng, trích nguyên văn từ các bài.
 * - "Từ nên biết" của mỗi bản chọn từ content/backup/words.jsonl; lúc chạy, nghĩa vẫn lấy từ DB theo key.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { READ_LEVELS, READ_LEVEL_INFO, READ_TOPICS, isHeading, isStarter, lemmaCandidates, splitSentences, tokenize, type CatalogEntry, type ReadArticle, type ReadLevel, type ReadQuestion, type ReadTopic, type VocabRef } from "../../src/core/reading";
import { CEFR_ORDER, type Cefr } from "../../src/core/types";

const OUT = path.join("content", "reading");
const FOLDERS: Partial<Record<ReadLevel, { dir: string; tag: string }>> = {
  easy: { dir: "Ele-Txt", tag: "ele" },
  medium: { dir: "Int-Txt", tag: "int" },
  hard: { dir: "Adv-Txt", tag: "adv" },
};
/** File Elementary của ba bài này chứa nhầm nội dung bài khác trong bộ gốc nên bỏ. */
const WRONG_FILES = new Set(["easy|Royal Baby", "easy|WNL Arctic Ramadan", "easy|WNL The millenials"]);
const VOCAB_PER_TEXT = 10;

const root = process.argv[2];
if (root && !existsSync(root)) {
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
    if (isStarter(level) && !/:(?:n|v|adj):/.test(w.key)) continue; // bài A1/A2: bỏ this, with, that…
    found.set(w.key, { w, form });
  }
  const byLevel = (w: W) => (isStarter(level) ? -CEFR_ORDER.indexOf(w.cefr) : 0);
  const best = [...found.values()].sort((a, b) => byLevel(a.w) - byLevel(b.w) || a.w.freq_rank - b.w.freq_rank).slice(0, VOCAB_PER_TEXT);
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

type Draft = { slug: string; title: string; topic: ReadTopic; paras: Partial<Record<ReadLevel, string[]>>; own: ReadLevel[] };
const drafts = new Map<string, Draft>();
const textFile = (slug: string) => path.join(OUT, "texts", `${slug}.json`);

for (const [source, { topic, title }] of titles) {
  const slug = slugify(title);
  if (drafts.has(slug)) throw new Error(`Trùng slug "${slug}"`);
  const d: Draft = { slug, title, topic, paras: {}, own: [] };
  if (!root) {
    const old = JSON.parse(readFileSync(textFile(slug), "utf8")) as ReadArticle;
    for (const l of READ_LEVELS) if (old.levels[l]) d.paras[l] = old.levels[l].paras;
  }
  drafts.set(slug, d);
  if (!root) continue;
  for (const level of READ_LEVELS) {
    const f = FOLDERS[level];
    if (!f || WRONG_FILES.has(`${level}|${source}`)) continue;
    // Int-Txt có thư mục con cùng tên: bản trong đó mới còn đủ dấu nháy, dấu ngoặc và gạch ngang.
    const nested = path.join(root, f.dir, f.dir);
    const from = existsSync(nested) ? nested : path.join(root, f.dir);
    const file = readdirSync(from).find((x) => x.endsWith(".txt") && x.replace(new RegExp(`\\s*-\\s*${f.tag}\\.txt$`, "i"), "").trim() === source);
    if (file) d.paras[level] = toParas(decode(readFileSync(path.join(from, file))));
  }
  if (!Object.keys(d.paras).length) throw new Error(`titles.psv có "${source}" nhưng không thấy file`);
}

/** Tệp tự viết: vài dòng "title:" / "topic:" (chỉ cần khi là bài mới), rồi mỗi mức mở đầu bằng "== <mức>", mỗi dòng một đoạn. */
const ownDir = path.join(OUT, "own");
for (const f of readdirSync(ownDir).filter((x) => x.endsWith(".txt"))) {
  const slug = f.slice(0, -4);
  const [head, ...parts] = readFileSync(path.join(ownDir, f), "utf8").replace(/\r/g, "").split(/^== /m);
  const meta = Object.fromEntries(head.trim().split("\n").filter(Boolean).map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
  if (!drafts.has(slug)) {
    if (!meta.title || !(meta.topic in READ_TOPICS) || slugify(meta.title) !== slug) throw new Error(`own/${f}: sai title hoặc topic`);
    drafts.set(slug, { slug, title: meta.title, topic: meta.topic as ReadTopic, paras: {}, own: [] });
  }
  const d = drafts.get(slug)!;
  for (const part of parts) {
    const [level, ...lines] = part.trim().split("\n");
    if (!READ_LEVELS.includes(level as ReadLevel)) throw new Error(`own/${f}: mức lạ "${level}"`);
    d.paras[level as ReadLevel] = lines.map((l) => l.trim()).filter(Boolean);
    d.own.push(level as ReadLevel);
  }
}

const questions = new Map<string, ReadQuestion[]>();
const qDir = path.join(OUT, "questions");
for (const f of readdirSync(qDir).filter((x) => x.endsWith(".txt"))) {
  let list: ReadQuestion[] = [];
  readFileSync(path.join(qDir, f), "utf8").split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const [mark, body] = [line[0], line.slice(1).trim()];
    const cur = list[list.length - 1];
    const bad = (why: string) => new Error(`questions/${f}:${i + 1}: ${why}`);
    if (mark === "@") {
      if (!drafts.has(body)) throw bad(`không có bài "${body}"`);
      if (questions.has(body)) throw bad(`bài "${body}" đã có câu hỏi`);
      questions.set(body, (list = []));
    } else if (mark === "?") list.push({ q: body, options: [], why: "" });
    else if (!cur) throw bad("thiếu câu hỏi phía trên");
    else if (mark === "*" && cur.options.length === 0) cur.options.push(body);
    else if (mark === "-" && cur.options.length > 0) cur.options.push(body);
    else if (mark === "=") cur.why = body;
    else throw bad("dòng không đúng mẫu");
  });
}

rmSync(path.join(OUT, "texts"), { recursive: true, force: true });
mkdirSync(path.join(OUT, "texts"), { recursive: true });
const catalog: CatalogEntry[] = [];
const articles: ReadArticle[] = [];
for (const { slug, title, topic, paras: byLevel, own } of drafts.values()) {
  const a: ReadArticle = { slug, title, topic, levels: {}, questions: questions.get(slug) ?? [] };
  for (const level of READ_LEVELS) {
    const paras = byLevel[level];
    if (paras) a.levels[level] = { words: paras.join(" ").split(/\s+/).length, paras, vocab: pickVocab(paras, level) };
  }
  writeFileSync(textFile(slug), JSON.stringify(a, null, 1) + "\n");
  articles.push(a);
  catalog.push({ slug, title, topic, words: Object.fromEntries(Object.entries(a.levels).map(([l, t]) => [l, t.words])), ...(own.length ? { own } : {}) });
}
catalog.sort((a, b) => a.title.localeCompare(b.title, "en"));
writeFileSync(path.join(OUT, "catalog.json"), "[\n" + catalog.map((c) => JSON.stringify(c)).join(",\n") + "\n]\n");

// ---------- câu ví dụ cho từ vựng ----------
const EXAMPLES_PER_KEY = 2;
type Cand = { en: string; slug: string; score: number };
const cands = new Map<string, Cand[]>();
const seen = new Map<string, W[] | undefined>();
const entriesOf = (form: string) => {
  if (!seen.has(form)) {
    const hit = lemmaCandidates(form).find((x) => dict.has(x));
    seen.set(form, hit ? dict.get(hit) : undefined);
  }
  return seen.get(form);
};
for (const a of articles) {
  for (const level of READ_LEVELS) {
    for (const s of (a.levels[level]?.paras ?? []).filter((p) => !isHeading(p)).flatMap(splitSentences)) {
      const words = tokenize(s).filter((t) => t.word).map((t) => t.text);
      // Chỉ lấy câu đứng một mình vẫn hiểu được: đủ câu, không có lời trích dở dang.
      if (words.length < 6 || words.length > 18 || !/^\p{Lu}.*[.!?]$/u.test(s) || /[“”"‘():;]/.test(s) || /(?:^|\s)’|’(?:\s|$)/.test(s)) continue;
      const vague = /^(?:But|And|So|Or|He|She|They|It|This|That|These|Those|His|Her|Their|Its|However|Then)\b/.test(s);
      const score = READ_LEVELS.indexOf(level) * 2 + Math.abs(words.length - 11) / 3 + (vague ? 4 : 0);
      for (const form of new Set(words)) {
        if (!/^[a-z]{2,}$/.test(form)) continue;
        const entries = entriesOf(form);
        // Từ có nhiều mục (nhiều loại từ hoặc nhiều nghĩa) thì không biết câu này ứng với mục nào: bỏ.
        if (!entries || entries.length !== 1 || /^\p{Lu}/u.test(entries[0].vi)) continue;
        const key = entries[0].key;
        const list = cands.get(key);
        if (list) list.push({ en: s, slug: a.slug, score });
        else cands.set(key, [{ en: s, slug: a.slug, score }]);
      }
    }
  }
}
const lines: string[] = [];
for (const key of [...cands.keys()].sort()) {
  const picked: Cand[] = [];
  for (const c of cands.get(key)!.sort((a, b) => a.score - b.score)) {
    if (picked.length === EXAMPLES_PER_KEY) break;
    if (!picked.some((p) => p.slug === c.slug)) picked.push(c); // mỗi câu một bài khác nhau
  }
  lines.push(`${JSON.stringify(key)}:${JSON.stringify(picked.map((c) => [c.en, c.slug]))}`);
}
writeFileSync(path.join(OUT, "examples.json"), "{\n" + lines.join(",\n") + "\n}\n");

const none = catalog.filter((c) => !questions.has(c.slug)).length;
console.log(`${catalog.length} bài, ${catalog.reduce((n, c) => n + Object.keys(c.words).length, 0)} bản, ví dụ cho ${lines.length} từ.${none ? ` Còn ${none} bài chưa có câu hỏi.` : ""}`);
