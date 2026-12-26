import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { READ_LEVELS, READ_TOPICS, availableLevel, buildChecks, buildCloze, isHeading, lemmaCandidates, levelForCefr, normalizeForm, tokenize, type CatalogEntry, type ReadArticle } from "../../src/core/reading";
import { seeded } from "./helpers";

const DIR = path.join(__dirname, "..", "..", "content", "reading");
const catalog = JSON.parse(readFileSync(path.join(DIR, "catalog.json"), "utf8")) as CatalogEntry[];
const article = (slug: string) => JSON.parse(readFileSync(path.join(DIR, "texts", `${slug}.json`), "utf8")) as ReadArticle;

describe("tra từ trong bài", () => {
  it("chuẩn hóa nháy cong, sở hữu cách, chữ hoa", () => {
    expect(normalizeForm("World’s")).toBe("world");
    expect(normalizeForm("Didn’t")).toBe("didn't");
  });

  it.each([
    ["studies", "study"], ["pleased", "please"], ["stopped", "stop"], ["making", "make"], ["went", "go"],
    ["happier", "happy"], ["boxes", "box"], ["died", "die"], ["children", "child"],
  ])("%s có dạng gốc %s, dạng gặp trong bài luôn đứng đầu", (form, base) => {
    const c = lemmaCandidates(form);
    expect(c[0]).toBe(form);
    expect(c).toContain(base);
  });

  it("tokenize ghép lại đúng nguyên văn, giữ từ có gạch nối và nháy", () => {
    const s = "The ‘well-known’ driver didn’t stop at 9.15am, café-goers say.";
    expect(tokenize(s).map((t) => t.text).join("")).toBe(s);
    expect(tokenize(s).filter((t) => t.word).map((t) => t.text)).toEqual(["The", "well-known", "driver", "didn’t", "stop", "at", "am", "café-goers", "say"]);
  });
});

describe("mức độ", () => {
  it("cấp đang học → mức mặc định", () => {
    expect([levelForCefr("A1"), levelForCefr("A2"), levelForCefr("B1"), levelForCefr("B2"), levelForCefr("C1")]).toEqual(["a1", "a2", "easy", "medium", "hard"]);
  });
  it("thiếu mức thì lấy mức gần nhất", () => {
    expect(availableLevel({ medium: 1, hard: 1 }, "easy")).toBe("medium");
    expect(availableLevel({ easy: 1, medium: 1, hard: 1 }, "hard")).toBe("hard");
  });
});

describe("nội dung content/reading", () => {
  it("danh mục khớp với tệp, slug duy nhất, chủ đề hợp lệ", () => {
    expect(new Set(catalog.map((c) => c.slug)).size).toBe(catalog.length);
    expect(readdirSync(path.join(DIR, "texts")).length).toBe(catalog.length);
    for (const c of catalog) {
      expect(existsSync(path.join(DIR, "texts", `${c.slug}.json`)), c.slug).toBe(true);
      expect(c.topic in READ_TOPICS, c.slug).toBe(true);
      expect(Object.keys(c.words).length, c.slug).toBeGreaterThanOrEqual(2);
    }
  });

  it("bài nào cũng có câu hỏi: 4 lựa chọn khác nhau, có giải thích, trộn xong vẫn đúng đáp án", () => {
    for (const c of catalog) {
      const qs = article(c.slug).questions;
      expect(qs.length, c.slug).toBeGreaterThanOrEqual(3);
      buildChecks(qs, seeded(3)).forEach((k, i) => {
        expect(new Set(k.options).size, `${c.slug}: ${k.q}`).toBe(4);
        expect(k.answer).toBe(qs[i].options[0]);
        expect(k.options).toContain(k.answer);
        expect(k.why.length, c.slug).toBeGreaterThan(10);
      });
    }
  });

  it("không còn ký tự hỏng; mọi câu điền từ dựng được đều có đúng một đáp án và ghép lại nguyên văn", () => {
    let quizzes = 0;
    for (const c of catalog) {
      const a = article(c.slug);
      for (const l of READ_LEVELS) {
        const t = a.levels[l];
        if (!t) continue;
        const all = t.paras.join("\n");
        expect(/[\uFFFD\uFEFFﬁﬂ]/.test(all), `${c.slug} ${l}`).toBe(false);
        const body = t.paras.filter((p) => !isHeading(p)).join("\n");
        const qs = buildCloze(t, seeded(7));
        if (qs.length >= 3) quizzes++;
        for (const q of qs) {
          expect(new Set(q.options).size).toBe(4);
          expect(q.options.filter((o) => o === q.answer)).toHaveLength(1);
          expect(body).toContain(q.before + q.answer + q.after);
        }
      }
    }
    expect(quizzes).toBeGreaterThan(500);
  }, 30_000);
});
