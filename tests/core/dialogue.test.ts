import { describe, expect, it } from "vitest";
import { spokenLines } from "../../src/core/dialogue";

describe("spokenLines", () => {
  it("bỏ nhãn người nói và đánh số từng người", () => {
    expect(spokenLines("A: Hello.\nB: Hi. How are you?\nA: Fine.")).toEqual([
      { speaker: 0, text: "Hello." },
      { speaker: 1, text: "Hi. How are you?" },
      { speaker: 0, text: "Fine." },
    ]);
  });

  it("dòng không có nhãn thuộc về người vừa nói", () => {
    expect(spokenLines("Anna: One.\nBen: Two.\nThree.")[2]).toEqual({ speaker: 1, text: "Three." });
  });

  it("độc thoại giữ nguyên, kể cả khi có dấu hai chấm hoặc chỉ một nhãn", () => {
    const text = "Note: the train leaves at 9:15.\nPlease wait.";
    expect(spokenLines(text)).toEqual([
      { speaker: 0, text: "Note: the train leaves at 9:15." },
      { speaker: 0, text: "Please wait." },
    ]);
  });
});
