export type SpokenLine = { speaker: number; text: string };

const LABEL = /^\s*([A-Z][A-Za-z]{0,15})\s*:\s+(?=\S)/;

/**
 * Tách lời thoại thành từng lượt nói để đọc to: bỏ nhãn "A:" / "Rosa:" ở đầu dòng và đánh số người nói từ 0.
 * Chỉ coi là hội thoại khi có từ hai nhãn khác nhau; còn lại giữ nguyên văn bản, một người đọc.
 */
export function spokenLines(text: string): SpokenLine[] {
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const names = [...new Set(lines.flatMap((l) => LABEL.exec(l)?.[1] ?? []))];
  if (names.length < 2) return lines.map((l) => ({ speaker: 0, text: l }));
  let speaker = 0;
  return lines.map((l) => {
    const name = LABEL.exec(l)?.[1];
    if (name) speaker = names.indexOf(name); // dòng không có nhãn: người vừa nói nói tiếp
    return { speaker, text: l.replace(LABEL, "") };
  });
}
