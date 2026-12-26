import { readFileSync } from "node:fs";
import path from "node:path";
import catalogJson from "../../content/reading/catalog.json";
import examplesJson from "../../content/reading/examples.json";
import type { CatalogEntry, ReadArticle } from "../core/reading";

/** Bài đọc sinh sẵn trong content/reading (xem scripts/reading/import.ts). */
export const catalog = catalogJson as CatalogEntry[];
const bySlug = new Map(catalog.map((c) => [c.slug, c]));

export const catalogEntry = (slug: string): CatalogEntry | undefined => bySlug.get(slug);

/** Chỉ đọc file của slug có trong danh mục, nên slug lạ không thể trỏ ra ngoài thư mục. */
export function loadArticle(slug: string): ReadArticle | null {
  if (!bySlug.has(slug)) return null;
  return JSON.parse(readFileSync(path.join(process.cwd(), "content", "reading", "texts", `${slug}.json`), "utf8")) as ReadArticle;
}

export type ReadExample = { en: string; article: { slug: string; title: string } };
const examples = examplesJson as unknown as Record<string, [en: string, slug: string][]>;

/** Câu có từ này lấy nguyên văn từ các bài đọc (key của từ → câu). `except`: bỏ câu của bài đang mở. */
export function examplesFromReading(key: string, except?: string): ReadExample[] {
  if (!Object.hasOwn(examples, key)) return [];
  return examples[key].flatMap(([en, slug]) => {
    const e = slug === except ? undefined : bySlug.get(slug);
    return e ? [{ en, article: { slug, title: e.title } }] : [];
  });
}
