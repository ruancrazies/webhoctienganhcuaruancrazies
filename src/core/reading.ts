import { shuffle, type Rng } from "./questions";
import type { Cefr } from "./types";

/**
 * Bài đọc (thư viện /read): kiểu dữ liệu và luật thuần. Nội dung nằm ở content/reading (sinh bằng `npm run reading:import`),
 * TÁCH khỏi bảng `passages`: bảng đó là kho ra đề thi và chỉ dùng được đoạn đã có câu hỏi.
 */

export const READ_LEVELS = ["a1", "a2", "easy", "medium", "hard"] as const;
export type ReadLevel = (typeof READ_LEVELS)[number];

/**
 * easy / medium / hard: ba bản của OneStopEnglish (Elementary / Intermediate / Advanced). Elementary = B1 theo cách xếp của tab `reading` trên Sheet.
 * a1 / a2: bài ngắn do web tự viết cho người mới học (content/reading/own).
 */
export const READ_LEVEL_INFO: Record<ReadLevel, { label: string; cefr: Cefr }> = {
  a1: { label: "Vỡ lòng", cefr: "A1" },
  a2: { label: "Cơ bản", cefr: "A2" },
  easy: { label: "Dễ", cefr: "B1" },
  medium: { label: "Vừa", cefr: "B2" },
  hard: { label: "Khó", cefr: "C1" },
};

export const READ_TOPICS = {
  world: "Thế giới",
  society: "Đời sống",
  science: "Khoa học",
  tech: "Công nghệ",
  nature: "Môi trường",
  health: "Sức khỏe",
  money: "Kinh tế",
  culture: "Văn hóa",
  sport: "Thể thao",
} as const;
export type ReadTopic = keyof typeof READ_TOPICS;

export type VocabRef = { key: string; form: string };
/** Đoạn bắt đầu bằng "# " là tiêu đề phụ. */
export type ReadText = { words: number; paras: string[]; vocab: VocabRef[] };
/** Câu hỏi đọc hiểu: options[0] luôn là đáp án đúng, thứ tự được trộn lúc mở bài. Một bộ dùng chung cho mọi mức của bài. */
export type ReadQuestion = { q: string; options: string[]; why: string };
export type ReadArticle = { slug: string; title: string; topic: ReadTopic; levels: Partial<Record<ReadLevel, ReadText>>; questions: ReadQuestion[] };
/** own: các mức do web tự viết, không lấy nguyên từ OneStopEnglish. */
export type CatalogEntry = { slug: string; title: string; topic: ReadTopic; words: Partial<Record<ReadLevel, number>>; own?: ReadLevel[] };

export const isReadLevel = (x: unknown): x is ReadLevel => READ_LEVELS.includes(x as ReadLevel);

/** Mức hợp với cấp đang học. */
export const levelForCefr = (c: Cefr): ReadLevel => (c === "C1" || c === "C2" ? "hard" : c === "B2" ? "medium" : c === "A1" ? "a1" : c === "A2" ? "a2" : "easy");

/** Bài cho người mới học là một nhóm riêng: chọn A1/A2 thì ưu tiên nhóm này, chọn mức cao hơn thì ưu tiên bài báo. */
export const isStarter = (l: ReadLevel) => l === "a1" || l === "a2";

/** Bài không có mức được yêu cầu thì lấy mức gần nhất đang có. */
export function availableLevel(words: Partial<Record<ReadLevel, unknown>>, want: ReadLevel): ReadLevel {
  const i = READ_LEVELS.indexOf(want);
  return [...READ_LEVELS].filter((l) => words[l] !== undefined).sort((a, b) => Math.abs(READ_LEVELS.indexOf(a) - i) - Math.abs(READ_LEVELS.indexOf(b) - i))[0] ?? want;
}

/** Người học đọc khoảng 130 từ mỗi phút. */
export const readMinutes = (words: number) => Math.max(1, Math.round(words / 130));

export const isHeading = (p: string) => p.startsWith("# ");
export const paraText = (p: string) => (isHeading(p) ? p.slice(2) : p);

// ---------- từ trong bài ----------

const WORD_RE = /[A-Za-zÀ-ÖØ-öø-ÿ]+(?:[’'-][A-Za-zÀ-ÖØ-öø-ÿ]+)*/g;

export type Token = { text: string; word: boolean };
export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  let at = 0;
  for (const m of text.matchAll(WORD_RE)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index), word: false });
    out.push({ text: m[0], word: true });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at), word: false });
  return out;
}

/** Dạng chuẩn để tra: chữ thường, nháy thẳng, bỏ sở hữu cách. */
export const normalizeForm = (s: string) => s.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/'s$|'$/, "");

const IRREGULAR: Record<string, string> = {
  was: "be", were: "be", been: "be", is: "be", are: "be", am: "be", had: "have", has: "have", did: "do", done: "do", does: "do",
  went: "go", gone: "go", said: "say", made: "make", took: "take", taken: "take", came: "come", saw: "see", seen: "see", knew: "know", known: "know",
  got: "get", gave: "give", given: "give", found: "find", thought: "think", told: "tell", became: "become", left: "leave", felt: "feel", kept: "keep",
  held: "hold", brought: "bring", began: "begin", begun: "begin", wrote: "write", written: "write", stood: "stand", heard: "hear", meant: "mean",
  met: "meet", ran: "run", paid: "pay", sat: "sit", spoke: "speak", spoken: "speak", led: "lead", grew: "grow", grown: "grow", lost: "lose",
  fell: "fall", fallen: "fall", sent: "send", built: "build", understood: "understand", drew: "draw", drawn: "draw", broke: "break", broken: "break",
  spent: "spend", rose: "rise", risen: "rise", drove: "drive", driven: "drive", bought: "buy", wore: "wear", worn: "wear", chose: "choose", chosen: "choose",
  sold: "sell", taught: "teach", caught: "catch", fought: "fight", flew: "fly", flown: "fly", ate: "eat", eaten: "eat", slept: "sleep", won: "win",
  sought: "seek", threw: "throw", thrown: "throw", hid: "hide", hidden: "hide", stole: "steal", stolen: "steal", swam: "swim", sank: "sink", shot: "shoot",
  men: "man", women: "woman", children: "child", people: "person", mice: "mouse", feet: "foot", teeth: "tooth", lives: "life", wolves: "wolf", wives: "wife",
  better: "good", best: "good", worse: "bad", worst: "bad",
};

/** Các dạng có thể có trong từ điển, dạng gặp trong bài đứng trước rồi tới dạng gốc đoán theo luật đuôi. */
export function lemmaCandidates(raw: string): string[] {
  const w = normalizeForm(raw);
  if (!w) return [];
  const out = [w];
  const add = (...xs: string[]) => out.push(...xs.filter((x) => x.length > 1));
  if (Object.hasOwn(IRREGULAR, w)) add(IRREGULAR[w]);
  const undouble = (s: string) => (/([b-df-hj-np-tv-z])\1$/.test(s) ? [s.slice(0, -1)] : []);
  if (w.length > 3) {
    if (w.endsWith("ies") && w.length > 4) add(w.slice(0, -3) + "y");
    if (/(?:s|x|z|ch|sh|o)es$/.test(w)) add(w.slice(0, -2));
    if (w.endsWith("s") && !w.endsWith("ss")) add(w.slice(0, -1));
    if (w.endsWith("ied") && w.length > 4) add(w.slice(0, -3) + "y");
    if (w.endsWith("ed")) add(w.slice(0, -1));
    for (const suf of ["ed", "ing", "er", "est"]) {
      if (!w.endsWith(suf) || w.length - suf.length < 3) continue;
      const stem = w.slice(0, -suf.length);
      add(stem + "e", stem, ...undouble(stem)); // "+e" trước: pleased → please, không phải pleas
      if ((suf === "er" || suf === "est") && stem.endsWith("i")) add(stem.slice(0, -1) + "y");
    }
  }
  return [...new Set(out)];
}

// ---------- câu điền từ cuối bài ----------

export type ReadCloze = { before: string; after: string; answer: string; options: string[] };
export const CLOZE_COUNT = 5;

export const splitSentences = (p: string) => p.match(/[^.!?]+(?:[.!?]+["”’)]*(?=\s|$)|[.!?](?=\S)|$)+/g)?.map((s) => s.trim()) ?? [p];
const suffixOf = (w: string) => /(?:ing|ed|ly|s)$/.exec(w)?.[0] ?? "";
const posOf = (key: string) => key.split(":")[1];
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Tối đa 5 câu lấy nguyên văn từ bài, mỗi câu khuyết một từ trong "Từ nên biết".
 * Đáp án nhiễu là các từ khác của bài, ưu tiên cùng loại từ và cùng đuôi để không đoán được chỉ nhờ hình thức.
 */
export function buildCloze(text: Pick<ReadText, "paras" | "vocab">, rng: Rng): ReadCloze[] {
  const sentences = text.paras.filter((p) => !isHeading(p)).flatMap(splitSentences);
  const used = new Set<string>();
  const out: ReadCloze[] = [];
  for (const v of shuffle(text.vocab, rng)) {
    if (out.length === CLOZE_COUNT) break;
    const re = new RegExp(`(?<![\\p{L}’'-])${escapeRe(v.form)}(?![\\p{L}’'-])`, "u");
    const s = sentences.find((x) => !used.has(x) && re.test(x) && x.split(/\s+/).length >= 6 && x.length <= 260);
    const m = s && re.exec(s);
    if (!s || !m) continue;
    const score = (o: VocabRef) => (posOf(o.key) === posOf(v.key) ? 2 : 0) + (suffixOf(o.form) === suffixOf(v.form) ? 1 : 0);
    const wrong = shuffle(text.vocab.filter((o) => o.form !== v.form && o.key !== v.key && !re.test(o.form)), rng)
      .sort((a, b) => score(b) - score(a))
      .slice(0, 3)
      .map((o) => o.form);
    if (wrong.length < 3) continue;
    used.add(s);
    out.push({ before: s.slice(0, m.index), after: s.slice(m.index + v.form.length), answer: v.form, options: shuffle([v.form, ...wrong], rng) });
  }
  return out;
}

// ---------- câu hỏi đọc hiểu ----------

export type ReadCheck = { q: string; options: string[]; answer: string; why: string };
export const buildChecks = (questions: ReadQuestion[], rng: Rng): ReadCheck[] =>
  questions.map(({ q, options, why }) => ({ q, options: shuffle(options, rng), answer: options[0], why }));
