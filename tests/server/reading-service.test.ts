import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LevelStatus, Word } from "../../src/core/types";

/** Service bài đọc với repo giả (nội dung bài là tệp thật trong content/reading). */
const repo = vi.hoisted(() => ({ progressFor: vi.fn(), readMarks: vi.fn(), saveRead: vi.fn(), wordsByEn: vi.fn(), wordsByKeys: vi.fn(), recordActivity: vi.fn(), sentencesFor: vi.fn() }));
vi.mock("../../src/server/repo", () => repo);
const levels = vi.hoisted(() => ({ getLevelStatuses: vi.fn(), currentStudyLevel: vi.fn() }));
vi.mock("../../src/server/services/levels", () => levels);
const rate = vi.hoisted(() => ({ hitRateLimit: vi.fn() }));
vi.mock("../../src/server/ratelimit", () => rate);

import examples from "../../content/reading/examples.json";
import { getReadingArticle, getReadingLibrary, lookupWord, markRead } from "../../src/server/services/reading";

const ME = "11111111-1111-4111-8111-111111111111";
const SLUG = "two-mothers-two-switched-babies";
const EXAMPLE_KEY = Object.keys(examples)[0];
const word = (id: number, en: string, cefr = "A1"): Word => ({ id, key: `${en}:n:1`, en, pos: "n", vi: `nghĩa ${en}`, cefr, domain: "general" }) as Word;

beforeEach(() => {
  vi.clearAllMocks();
  repo.progressFor.mockResolvedValue(new Map());
  repo.readMarks.mockResolvedValue([]);
  repo.wordsByKeys.mockResolvedValue([]);
  repo.sentencesFor.mockResolvedValue({});
  rate.hitRateLimit.mockResolvedValue(true);
  levels.currentStudyLevel.mockResolvedValue("B2");
  levels.getLevelStatuses.mockResolvedValue([{ cefr: "A1", unlocked: true }, { cefr: "A2", unlocked: false }] as LevelStatus[]);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("thư viện", () => {
  it("mức mặc định theo cấp đang học; bài hôm nay là bài chưa đọc và cố định trong ngày", async () => {
    const now = new Date("2026-12-22T05:00:00Z");
    const a = await getReadingLibrary(ME, undefined, { now });
    expect(a.level).toBe("medium");
    repo.readMarks.mockResolvedValue([{ article: a.today.slug, level: "easy" }]);
    const b = await getReadingLibrary(ME, "hard", { now });
    expect(b.level).toBe("hard");
    expect(b.today.slug).not.toBe(a.today.slug);
    expect(b.rows.find((r) => r.slug === a.today.slug)?.done).toEqual(["easy"]);
    expect(b.leads.easy).toBeTruthy();
  });

  it("đọc một bài khác không làm đổi bài hôm nay", async () => {
    const now = new Date("2026-12-22T05:00:00Z");
    const a = await getReadingLibrary(ME, "easy", { now });
    repo.readMarks.mockResolvedValue(a.rows.filter((r) => r.slug !== a.today.slug).slice(0, 5).map((r) => ({ article: r.slug, level: "easy" })));
    expect((await getReadingLibrary(ME, "easy", { now })).today.slug).toBe(a.today.slug);
  });

  it("người học A1/A2 được gợi ý bài cho người mới, mức cao hơn thì bài báo", async () => {
    levels.currentStudyLevel.mockResolvedValue("A1");
    const a = await getReadingLibrary(ME);
    expect([a.level, a.today.words.a1 !== undefined]).toEqual(["a1", true]);
    expect((await getReadingLibrary(ME, "hard")).today.words.hard).toBeDefined();
  });

  it("chưa áp migration (đọc dấu lỗi) thì vẫn mở được thư viện và bài", async () => {
    repo.readMarks.mockRejectedValue(new Error("relation does not exist"));
    expect((await getReadingLibrary(ME)).rows.length).toBeGreaterThan(100);
    expect((await getReadingArticle(ME, SLUG))?.done).toEqual([]);
  });
});

describe("bài đọc", () => {
  it("slug lạ hoặc có ý trỏ ra ngoài → null", async () => {
    expect(await getReadingArticle(ME, "../catalog")).toBeNull();
  });
  it("bài không có mức được hỏi thì mở mức gần nhất, kèm câu hỏi đọc hiểu", async () => {
    const a = await getReadingArticle(ME, SLUG, "a1");
    expect(a?.level).toBe("easy");
    expect(a?.checks.length).toBeGreaterThanOrEqual(3);
    expect((await getReadingArticle(ME, "my-robot-cleaner", "hard"))?.level).toBe("a2");
  });
  it("đang đọc bài A1 thì bài kế tiếp cũng là bài cho người mới", async () => {
    expect((await getReadingArticle(ME, "my-robot-cleaner", "a1"))?.next?.words.a1).toBeDefined();
  });
});

describe("tra từ và đánh dấu", () => {
  it("dạng gặp trong bài đứng trước dạng gốc; từ cấp chưa mở bị khóa", async () => {
    repo.wordsByEn.mockResolvedValue([word(2, "study", "A2"), word(1, "studies")]);
    const r = await lookupWord({ w: "Studies" }, ME);
    expect(r.words.map((w) => [w.en, w.locked])).toEqual([["studies", false], ["study", true]]);
  });
  it("câu ví dụ: ưu tiên câu trong DB, không có thì lấy từ bài đọc khác bài đang mở", async () => {
    const w = { ...word(1, "book"), key: EXAMPLE_KEY };
    repo.wordsByEn.mockResolvedValue([w]);
    const from = (await lookupWord({ w: "book" }, ME)).words[0].example;
    expect(from?.article).toBeDefined();
    const other = (await lookupWord({ w: "book", in: from!.article!.slug }, ME)).words[0].example;
    expect(other?.article?.slug).not.toBe(from!.article!.slug);
    repo.sentencesFor.mockResolvedValue({ 1: [{ en: "A book.", vi: "Một cuốn sách." }] });
    expect((await lookupWord({ w: "book" }, ME)).words[0].example).toEqual({ en: "A book.", vi: "Một cuốn sách." });
  });
  it("quá nhanh → 429", async () => {
    rate.hitRateLimit.mockResolvedValue(false);
    await expect(lookupWord({ w: "a" }, ME)).rejects.toMatchObject({ status: 429 });
  });
  it("chỉ lưu bài và mức có thật", async () => {
    await expect(markRead({ slug: SLUG, level: "a1" }, ME)).rejects.toMatchObject({ status: 404 });
    expect(repo.saveRead).not.toHaveBeenCalled();
    await markRead({ slug: SLUG, level: "easy" }, ME);
    expect(repo.saveRead).toHaveBeenCalledWith(ME, SLUG, "easy");
  });
});
