import { describe, expect, it } from "vitest";
import { meaningsOf, pickDistractors } from "../../src/core/distractors";

const w = (en: string, vi: string, viAlt: string[] = []) => ({ en, vi, viAlt });

describe("meaningsOf", () => {
  it("tách nghĩa, bỏ chú thích và tiền tố ngữ pháp", () => {
    expect([...meaningsOf(w("joy", "sự vui mừng, niềm vui (lớn)", ["hân hoan"]))]).toEqual(["vui mừng", "niềm vui", "hân hoan"]);
    expect([...meaningsOf(w("thing", "sự"))]).toEqual(["sự"]);
  });
});

describe("pickDistractors", () => {
  const glad = w("glad", "vui mừng", ["hài lòng"]);

  it("loại từ có chung nghĩa ở vi hoặc vi_alt, cho cả vi lẫn en", () => {
    const pool = [w("happy", "vui, vui mừng"), w("content", "mãn nguyện", ["hài lòng"]), w("tall", "cao"), w("red", "đỏ")];
    expect(pickDistractors(glad, pool, 0, 5)).toEqual({ vi: ["cao", "đỏ"], en: ["tall", "red"] });
  });

  it("loại chính từ đó dù mang nghĩa khác, và không lấy quá số cần", () => {
    const pool = [w("Glad", "một nghĩa khác"), w("tall", "cao"), w("red", "đỏ"), w("old", "già")];
    expect(pickDistractors(glad, pool, 2, 2)).toEqual({ vi: ["đỏ", "già"], en: ["red", "old"] });
  });

  it("không giữ nghĩa chỉ giống một phần chữ là trùng", () => {
    expect(pickDistractors(w("white", "trắng"), [w("empty", "trắng tay")], 0, 5).en).toEqual(["empty"]);
  });
});
