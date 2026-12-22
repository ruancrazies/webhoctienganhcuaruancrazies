import type { ReactNode } from "react";
import type { ReadTopic } from "@/core/reading";

/** Hình vẽ bìa vở của từng chủ đề. Màu lấy từ --tp (đặt bởi [data-topic]); class "f" là mảng tô, còn lại chỉ có nét. */
const ART: Record<ReadTopic, ReactNode> = {
  world: <><circle className="f" cx="60" cy="38" r="25" /><path d="M35 38h50M60 13c-15 14-15 36 0 50M60 13c15 14 15 36 0 50M39 25h42M39 51h42" /><path d="M12 24c9-10 20-13 30-11" strokeDasharray="2 5" /><path className="f" d="m8 31 3-9 6 6z" /></>,
  society: <><path className="f" d="M20 64V36l15-13 15 13v28z" /><path d="M50 64V17h24v47M31 64V50h9v14M57 26h3M65 26h3M57 36h3M65 36h3M57 46h3M65 46h3" /><path className="f" d="M74 64V42l13-10 13 10v22z" /><path d="M83 47h8v8h-8zM10 64h100" /></>,
  science: <><circle className="f" cx="60" cy="38" r="17" /><path d="M44 45c-13 7-21 12-19 15 4 5 25-3 46-16s34-26 31-30c-2-3-12 0-25 7" /><path d="M24 15v8M20 19h8M97 50v8M93 54h8" /><circle cx="42" cy="12" r="1.5" /><circle cx="84" cy="65" r="1.5" /></>,
  tech: <><path d="M60 19v-7" /><circle className="f" cx="60" cy="9" r="3.5" /><rect className="f" x="36" y="19" width="48" height="35" rx="8" /><path d="M29 31v11M91 31v11M52 46h16M44 54v10M76 54v10M36 64h48" /><circle cx="50" cy="34" r="4" /><circle cx="70" cy="34" r="4" /></>,
  nature: <><circle className="f" cx="88" cy="20" r="9" /><path className="f" d="m12 64 29-43 17 25 10-13 27 31z" /><path d="m32 34 6 4 4-4 7 1M8 64h104M101 64V48M101 48c-7-3-7-13 0-17 7 4 7 14 0 17z" /></>,
  health: <><path className="f" d="M60 65C39 51 31 42 31 30c0-9 6-15 14-15 7 0 12 4 15 10 3-6 8-10 15-10 8 0 14 6 14 15 0 12-8 21-29 35z" /><path d="M10 38h33l6-11 9 22 7-16 4 5h41" /></>,
  money: <><path className="f" d="M22 50v9c0 4 7 6 16 6s16-2 16-6v-9" /><ellipse className="f" cx="38" cy="50" rx="16" ry="6" /><path className="f" d="M64 32v27c0 4 7 6 16 6s16-2 16-6V32" /><ellipse className="f" cx="80" cy="32" rx="16" ry="6" /><path d="M64 41c0 4 7 6 16 6s16-2 16-6M64 50c0 4 7 6 16 6s16-2 16-6M20 34l13-12 9 6 16-16M49 11h10v10" /></>,
  culture: <><path className="f" d="M22 16c12 5 24 5 36 0 2 24-3 38-18 46-15-8-20-22-18-46z" /><path d="M30 29c3-3 6-3 8 0M44 29c2-3 5-3 8 0M31 42c5 7 13 7 18 0M80 57V23l22-6v34" /><circle className="f" cx="74" cy="58" r="6" /><circle className="f" cx="96" cy="52" r="6" /></>,
  sport: <><circle className="f" cx="32" cy="48" r="16" /><circle className="f" cx="88" cy="48" r="16" /><path d="M32 48 46 24h29l13 24M46 24l13 24H32M59 48l16-24-3-9h9M40 20h11M54 48h10" /></>,
};

export function TopicArt({ topic }: { topic: ReadTopic }) {
  return (
    <svg className="rd-art" viewBox="0 0 120 72" fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {ART[topic]}
    </svg>
  );
}
