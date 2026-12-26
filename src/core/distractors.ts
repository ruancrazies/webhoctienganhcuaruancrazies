import { nfc } from "./text";

export type MeaningRow = { en: string; vi: string; viAlt?: string[] | null };

// Tiền tố ngữ pháp không làm đổi nghĩa: "sự vui mừng" và "vui mừng", "các tế bào" và "tế bào" là một.
const PREFIX = /^(?:sự|việc|một cách|các|những|cái|đã|đang|bị|thuộc|về)\s+(?=\S)/u;

/** Các nghĩa rời của một từ: tách `vi` + `vi_alt` theo dấu , ; / và bỏ phần chú trong ngoặc. */
export function meaningsOf(w: Pick<MeaningRow, "vi" | "viAlt">): Set<string> {
  const out = new Set<string>();
  for (const cell of [w.vi, ...(w.viAlt ?? [])]) {
    for (const part of nfc(cell).toLowerCase().replace(/\([^)]*\)/g, " ").split(/[,;/]/)) {
      const m = part.replace(/\s+/g, " ").trim().replace(PREFIX, "");
      if (m) out.add(m);
    }
  }
  return out;
}

/**
 * Chọn đáp án nhiễu cho một từ, bắt đầu từ vị trí `start` của danh sách ứng viên rồi xoay vòng.
 * Từ nào có chung bất kỳ nghĩa nào với từ đang hỏi thì bị loại, vì chọn nó cũng đúng.
 */
export function pickDistractors(word: MeaningRow, pool: MeaningRow[], start: number, count: number): { vi: string[]; en: string[] } {
  const mine = meaningsOf(word);
  const vi: string[] = [];
  const en: string[] = [];
  for (let j = 0; j < pool.length && vi.length < count; j++) {
    const row = pool[(start + j) % pool.length];
    if (row.en.toLowerCase() === word.en.toLowerCase()) continue;
    if ([...meaningsOf(row)].some((m) => mine.has(m))) continue;
    vi.push(row.vi);
    en.push(row.en);
  }
  return { vi, en };
}
