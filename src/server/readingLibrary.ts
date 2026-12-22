import { readFileSync } from "node:fs";
import path from "node:path";
import catalogJson from "../../content/reading/catalog.json";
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
