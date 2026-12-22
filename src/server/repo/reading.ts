import { createAdminClient } from "../db";
import type { ReadLevel } from "../../core/reading";
import type { Word } from "../../core/types";
import { toWord, unwrap, unwrapList, WORD_COLS, type WordRow } from "./shared";

const db = () => createAdminClient();

async function activeWordsBy(col: "key" | "en", values: string[]): Promise<Word[]> {
  if (!values.length) return [];
  return unwrapList<WordRow>(`words.by.${col}`, await db().from("words").select(WORD_COLS).in(col, values).eq("status", "active").order("freq_rank").order("id")).map(toWord);
}
export const wordsByKeys = (keys: string[]) => activeWordsBy("key", keys);
export const wordsByEn = (forms: string[]) => activeWordsBy("en", forms);

export type ReadMark = { article: string; level: ReadLevel };

export async function readMarks(userId: string, article?: string): Promise<ReadMark[]> {
  let q = db().from("reading_progress").select("article,level").eq("user_id", userId);
  if (article) q = q.eq("article", article);
  return unwrapList<ReadMark>("reading.marks", await q);
}

/** Đọc lại bài cũ thì giữ nguyên lần đọc đầu. */
export async function saveRead(userId: string, article: string, level: ReadLevel): Promise<void> {
  unwrap("reading.save", await db().from("reading_progress").upsert({ user_id: userId, article, level }, { onConflict: "user_id,article,level", ignoreDuplicates: true }));
}
