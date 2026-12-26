import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "./helpers";

let pg: PGlite;
const U = "11111111-1111-1111-1111-111111111111";
const add = (article: string, level: string) => pg.query(`insert into reading_progress (user_id, article, level) values ($1, $2, $3)`, [U, article, level]);

beforeAll(async () => {
  ({ pg } = await freshDb());
  await pg.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${U}', 'a@x.vn', '{"username":"Alice_01"}')`);
});
afterAll(() => pg.close());

describe("0022 + 0023 reading_progress", () => {
  it("mỗi (bài, mức) một dòng; chặn mức lạ và slug lạ", async () => {
    await add("two-mothers", "easy");
    await add("two-mothers", "hard");
    await add("my-robot-cleaner", "a1");
    await add("my-robot-cleaner", "a2");
    await expect(add("two-mothers", "easy")).rejects.toThrow(/duplicate/);
    await expect(add("two-mothers", "expert")).rejects.toThrow(/check/);
    await expect(add("../etc", "easy")).rejects.toThrow(/check/);
  });

  it("trình duyệt (authenticated) không đọc/ghi trực tiếp được", async () => {
    await pg.exec("set role authenticated");
    await expect(pg.query("select * from reading_progress")).rejects.toThrow(/permission denied/);
    await pg.exec("reset role");
  });

  it("xóa hồ sơ thì xóa luôn tiến độ đọc", async () => {
    await pg.query("delete from profiles where id = $1", [U]);
    expect((await pg.query("select 1 from reading_progress")).rows).toHaveLength(0);
  });
});
