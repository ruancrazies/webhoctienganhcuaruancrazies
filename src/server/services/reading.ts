import { READ_LEVELS, buildChecks, buildCloze, isStarter, isHeading, isReadLevel, lemmaCandidates, levelForCefr, availableLevel, normalizeForm, type CatalogEntry, type ReadCheck, type ReadCloze, type ReadLevel, type ReadText } from "../../core/reading";
import { learnState } from "../../core/srs";
import { dayNo } from "../../core/streak";
import type { Word } from "../../core/types";
import type { ReadDoneRequest, ReadLookupQuery, ReadLookupResponse, ReadWord } from "../../types/api";
import { ServiceError } from "../errors";
import { HOUR, MINUTE, READ_DONE_PER_HOUR, READ_LOOKUP_PER_MINUTE } from "../limits";
import { hitRateLimit } from "../ratelimit";
import { catalog, catalogEntry, examplesFromReading, loadArticle } from "../readingLibrary";
import { progressFor, readMarks, saveRead, sentencesFor, wordsByEn, wordsByKeys, type ReadMark } from "../repo";
import { logActivity } from "./activity";
import { nowOf, type Ctx } from "./ctx";
import { currentStudyLevel, getLevelStatuses } from "./levels";

const MAX_SENSES = 4;

/** Dấu "đã đọc" là phần phụ: DB lỗi (vd chưa áp migration 0022) thì vẫn đọc bài được, chỉ không hiện dấu. */
async function marksSafe(userId: string, article?: string): Promise<ReadMark[]> {
  try {
    return await readMarks(userId, article);
  } catch (e) {
    console.error("[reading] không đọc được bài đã đọc:", e);
    return [];
  }
}

export type LibraryRow = CatalogEntry & { done: ReadLevel[] };
/** leads: đoạn mở đầu của bài hôm nay ở từng mức, để so sánh ngay trên trang thư viện. */
export type ReadingLibrary = { rows: LibraryRow[]; level: ReadLevel; today: LibraryRow; leads: Partial<Record<ReadLevel, string>> };

/** Danh sách bài, mức mặc định theo cấp đang học, và bài gợi ý của ngày (ưu tiên bài chưa đọc). */
export async function getReadingLibrary(userId: string, wantLevel?: string, ctx: Ctx = {}): Promise<ReadingLibrary> {
  const [marks, cefr] = await Promise.all([marksSafe(userId), isReadLevel(wantLevel) ? null : currentStudyLevel(userId)]);
  const done = new Map<string, ReadLevel[]>();
  for (const m of marks) done.set(m.article, [...(done.get(m.article) ?? []), m.level]);
  const rows = catalog.map((c) => ({ ...c, done: done.get(c.slug) ?? [] }));
  // Bước nhảy nguyên tố để hai ngày liền nhau không ra hai bài cạnh nhau trong bảng chữ cái.
  // Bài đã đọc thì lấy bài chưa đọc kế tiếp, nên đọc xong một bài KHÁC không làm đổi bài hôm nay.
  const level = isReadLevel(wantLevel) ? wantLevel : levelForCefr(cefr!);
  const pool = rows.filter((r) => READ_LEVELS.some((l) => isStarter(l) === isStarter(level) && r.words[l] !== undefined));
  const start = (dayNo(nowOf(ctx)) * 73) % pool.length;
  const today = [...pool.slice(start), ...pool.slice(0, start)].find((r) => r.done.length === 0) ?? pool[start];
  const texts = loadArticle(today.slug)?.levels ?? {};
  const leads: ReadingLibrary["leads"] = {};
  for (const l of READ_LEVELS) leads[l] = texts[l]?.paras.find((p) => !isHeading(p));
  return { rows, level, today, leads };
}

async function toReadWords(userId: string, words: Word[]): Promise<ReadWord[]> {
  if (!words.length) return [];
  const [progress, statuses] = await Promise.all([progressFor(userId, words.map((w) => w.id)), getLevelStatuses(userId)]);
  const unlocked = new Set(statuses.filter((s) => s.unlocked).map((s) => s.cefr));
  return words.map((w) => ({
    wordId: w.id, en: w.en, pos: w.pos, vi: w.vi, viAlt: w.viAlt ?? [], ipa: w.ipa, cefr: w.cefr,
    state: learnState(progress.get(w.id)), locked: !unlocked.has(w.cefr),
  }));
}

export type ArticleView = {
  entry: CatalogEntry;
  level: ReadLevel;
  paras: string[];
  vocab: (ReadWord & { form: string })[];
  checks: ReadCheck[];
  cloze: ReadCloze[];
  done: ReadLevel[];
  next: CatalogEntry | null;
};

/** null = không có bài này. Mức không có thì trả mức gần nhất. */
export async function getReadingArticle(userId: string, slug: string, wantLevel?: string): Promise<ArticleView | null> {
  const entry = catalogEntry(slug);
  const article = entry && loadArticle(slug);
  if (!entry || !article) return null;
  const level = availableLevel(entry.words, isReadLevel(wantLevel) ? wantLevel : levelForCefr(await currentStudyLevel(userId)));
  const text = article.levels[level] as ReadText;

  const [marks, words] = await Promise.all([marksSafe(userId), wordsByKeys(text.vocab.map((v) => v.key))]);
  const cards = await toReadWords(userId, words);
  const cardOf = new Map(words.map((w, i) => [w.key, cards[i]]));
  const vocab = text.vocab.flatMap((v) => {
    const c = cardOf.get(v.key);
    return c ? [{ ...c, form: v.form }] : [];
  });

  // Gợi ý bài sau: cùng chủ đề và chưa đọc, đi tiếp theo thứ tự danh mục rồi quay vòng.
  const read = new Set(marks.map((m) => m.article));
  const at = catalog.indexOf(entry);
  const after = [...catalog.slice(at + 1), ...catalog.slice(0, at)];
  const unread = after.filter((c) => !read.has(c.slug));
  const fits = unread.filter((c) => isStarter(availableLevel(c.words, level)) === isStarter(level)); // đang ở A1/A2 thì không đẩy sang bài báo B1
  const next = fits.find((c) => c.topic === entry.topic) ?? fits[0] ?? unread[0] ?? null;

  return { entry, level, paras: text.paras, vocab, checks: buildChecks(article.questions, Math.random), cloze: buildCloze(text, Math.random), done: marks.filter((m) => m.article === slug).map((m) => m.level), next };
}

/** Tra một từ bấm trong bài: đúng dạng gặp trước, rồi tới dạng gốc (studies → study). Không thấy thì trả danh sách rỗng. */
export async function lookupWord(q: ReadLookupQuery, userId: string): Promise<ReadLookupResponse> {
  if (!(await hitRateLimit(`read-lookup:${userId}`, MINUTE, READ_LOOKUP_PER_MINUTE))) {
    throw new ServiceError(429, "RATE_LIMITED", "Bạn tra từ quá nhanh, chờ một chút nhé");
  }
  const forms = lemmaCandidates(q.w);
  const rank = new Map(forms.map((f, i) => [f, i]));
  const words = (await wordsByEn(forms)).sort((a, b) => rank.get(a.en)! - rank.get(b.en)!).slice(0, MAX_SENSES);
  const [cards, sentences] = await Promise.all([toReadWords(userId, words), sentencesFor(words.map((w) => w.id), 1)]);
  return {
    form: normalizeForm(q.w),
    words: cards.map((c, i) => {
      const s = sentences[c.wordId]?.[0];
      return { ...c, example: s ? { en: s.en, vi: s.vi } : examplesFromReading(words[i].key, q.in)[0] };
    }),
  };
}

export async function markRead(req: ReadDoneRequest, userId: string): Promise<{ ok: true }> {
  if (catalogEntry(req.slug)?.words[req.level] === undefined) throw new ServiceError(404, "ARTICLE_NOT_FOUND", "Không tìm thấy bài đọc");
  if (!(await hitRateLimit(`read-done:${userId}`, HOUR, READ_DONE_PER_HOUR))) {
    throw new ServiceError(429, "RATE_LIMITED", "Bạn thao tác quá nhiều, hãy nghỉ một chút");
  }
  await saveRead(userId, req.slug, req.level);
  await logActivity(userId, "read/done", { article: req.slug, level: req.level });
  return { ok: true };
}
