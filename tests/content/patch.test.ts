import { describe, expect, it } from "vitest";
import { applyPatch, parseRaw, toCsv } from "../../scripts/content/lib/patch";

const make = () =>
  new Map([
    ["A1", parseRaw('key,en,vi,cefr,,\ncat:n:1,cat,mèo,A1,,\nthorax:n:1,thorax,"ngực, lồng ngực",A1,,\n')],
    ["C1", parseRaw("key,cefr,en,vi\nzeal:n:1,C1,zeal,nhiệt huyết\n")],
    ["sentences", parseRaw("key,en,words\ns:1,A cat.,cat:n:1\n")],
  ]);
const levels = ["A1", "C1"];

describe("applyPatch", () => {
  it("chuyển dòng sang tab cấp mới theo đúng tên cột và giữ key", () => {
    const tabs = make();
    const r = applyPatch(tabs, [{ tab: "A1", key: "thorax:n:1", cot: "cefr", cu: "A1", moi: "C1" }], [], levels);
    expect(r).toMatchObject({ edited: 1, moved: 1, conflicts: [] });
    expect(toCsv(tabs.get("A1")!)).toBe("key,en,vi,cefr\ncat:n:1,cat,mèo,A1\n");
    expect(toCsv(tabs.get("C1")!)).toContain('thorax:n:1,C1,thorax,"ngực, lồng ngực"');
  });

  it("không đè ô đã khác giá trị cũ, và chạy lại lần hai không đổi gì", () => {
    const tabs = make();
    const edits = [
      { tab: "A1", key: "cat:n:1", cot: "vi", cu: "chó", moi: "con mèo" },
      { tab: "sentences", key: "s:1", cot: "en", cu: "A cat.", moi: "One cat." },
    ];
    expect(applyPatch(tabs, edits, [], levels)).toMatchObject({ edited: 1, already: 0 });
    expect(tabs.get("A1")!.rows[0][2]).toBe("mèo");
    const again = applyPatch(tabs, edits, [], levels);
    expect(again).toMatchObject({ edited: 0, already: 1 });
    expect(again.conflicts).toHaveLength(1);
  });

  it("bỏ đúng dòng, dòng đã vắng thì chỉ đếm, không cho sửa key", () => {
    const tabs = make();
    const r = applyPatch(
      tabs,
      [{ tab: "C1", key: "zeal:n:1", cot: "key", cu: "zeal:n:1", moi: "x:n:1" }],
      [{ tab: "A1", key: "cat:n:1" }, { tab: "A1", key: "dog:n:1" }],
      levels,
    );
    expect(r).toMatchObject({ dropped: 1, absent: 1 });
    expect(r.conflicts).toHaveLength(1);
    expect(tabs.get("sentences")!.rows).toHaveLength(1);
  });
});
