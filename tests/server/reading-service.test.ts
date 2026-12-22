import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LevelStatus, Word } from "../../src/core/types";

/** Service bài đọc với repo giả (nội dung bài là tệp thật trong content/reading). */
const repo = vi.hoisted(() => ({ progressFor: vi.fn(), readMarks: vi.fn(), saveRead: vi.fn(), wordsByEn: vi.fn(), wordsByKeys: vi.fn(), recordActivity: vi.fn() }));
vi.mock("../../src/server/repo", () => repo);
const levels = vi.hoisted(() => ({ getLevelStatuses: vi.fn(), currentStudyLevel: vi.fn() }));
vi.mock("../../src/server/services/levels", () => levels);
const rate = vi.hoisted(() => ({ hitRateLimit: vi.fn() }));
vi.mock("../../src/server/ratelimit", () => rate);

import { getReadingArticle, getReadingLibrary, lookupWord, markRead } from "../../src/server/services/reading";

const ME = "11111111-1111-4111-8111-111111111111";
const SLUG = "two-mothers-two-switched-babies";
const word = (id: number, en: string, cefr = "A1"): Word => ({ id, key: `${en}:n:1`, en, pos: "n", vi: `nghĩa ${en}`, cefr, domain: "general" }) as Word;

beforeEach(() => {
  vi.clearAllMocks();
  repo.progressFor.mockResolvedValue(new Map());
  repo.readMarks.mockResolvedValue([]);
  repo.wordsByKeys.mockResolvedValue([]);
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
  it("bài không có mức dễ thì mở mức gần nhất", async () => {
    expect((await getReadingArticle(ME, "a-royal-baby-is-born", "easy"))?.level).toBe("medium");
  });
});

describe("tra từ và đánh dấu", () => {
  it("dạng gặp trong bài đứng trước dạng gốc; từ cấp chưa mở bị khóa", async () => {
    repo.wordsByEn.mockResolvedValue([word(2, "study", "A2"), word(1, "studies")]);
    const r = await lookupWord({ w: "Studies" }, ME);
    expect(r.words.map((w) => [w.en, w.locked])).toEqual([["studies", false], ["study", true]]);
  });
  it("quá nhanh → 429", async () => {
    rate.hitRateLimit.mockResolvedValue(false);
    await expect(lookupWord({ w: "a" }, ME)).rejects.toMatchObject({ status: 429 });
  });
  it("chỉ lưu bài và mức có thật", async () => {
    await expect(markRead({ slug: "a-royal-baby-is-born", level: "easy" }, ME)).rejects.toMatchObject({ status: 404 });
    expect(repo.saveRead).not.toHaveBeenCalled();
    await markRead({ slug: SLUG, level: "easy" }, ME);
    expect(repo.saveRead).toHaveBeenCalledWith(ME, SLUG, "easy");
  });
});
