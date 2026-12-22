"use client";

import { useEffect, useRef, useState } from "react";

/** Tách lời thoại thành các đoạn ngắn: Chrome tự dừng giọng đọc nếu một lần đọc quá dài. */
const chunks = (text: string) => text.split(/\n+/).flatMap((line) => line.match(/[^.!?]+[.!?]*\s*/g) ?? [line]).map((s) => s.trim()).filter(Boolean);

/** Đọc to nhiều khối chữ nối tiếp nhau bằng giọng của trình duyệt. `at` = khối đang đọc, null khi im lặng. */
export function useSpeech(blocks: readonly string[]) {
  const [at, setAt] = useState<number | null>(null);
  const run = useRef(0); // đổi số này để hủy chuỗi đang đọc

  const stop = () => {
    run.current += 1;
    setAt(null);
    try {
      speechSynthesis.cancel();
    } catch {
      /* bỏ qua */
    }
  };

  const play = (rate: number, from = 0) => {
    if (typeof speechSynthesis === "undefined") return;
    stop();
    const mine = run.current;
    const parts = blocks.flatMap((b, block) => (block < from ? [] : chunks(b).map((text) => ({ text, block }))));
    const voices = speechSynthesis.getVoices();
    const voice = voices.find((v) => v.lang.toLowerCase().startsWith("en-us")) ?? voices.find((v) => v.lang.toLowerCase().startsWith("en"));
    const next = (i: number) => {
      if (run.current !== mine) return;
      if (i >= parts.length) {
        setAt(null);
        return;
      }
      setAt(parts[i].block);
      const u = new SpeechSynthesisUtterance(parts[i].text);
      u.lang = "en-US";
      u.rate = rate;
      if (voice) u.voice = voice;
      u.onend = () => next(i + 1);
      u.onerror = () => {
        if (run.current === mine) setAt(null);
      };
      speechSynthesis.speak(u);
    };
    next(0);
  };

  useEffect(() => stop, []); // chỉ dọn (hủy giọng đọc) khi rời bài
  return { at, playing: at !== null, play, stop };
}
