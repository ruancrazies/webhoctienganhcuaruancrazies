"use client";

import type { ClientPassage, RevealedPassage } from "@/core/types";
import { Icon } from "@/components/Icon";
import { useSpeech } from "@/lib/useSpeech";

const SKILL_LABEL = { reading: "Bài đọc", listening: "Bài nghe" } as const;

function Listening({ passage }: { passage: ClientPassage }) {
  const { playing, play, stop } = useSpeech([passage.speech ?? ""], { dialogue: true });
  return (
    <div className="stack" style={{ gap: 10 }}>
      {passage.audioUrl ? (
        <audio controls preload="none" src={passage.audioUrl} style={{ width: "100%" }} />
      ) : (
        <div className="row">
          <button type="button" className="btn" onClick={() => play(0.9)} disabled={playing}><Icon name="volume" className="ic" />Nghe</button>
          <button type="button" className="btn btn-light" onClick={() => play(0.7)} disabled={playing}><Icon name="turtle" className="ic" />Nghe chậm</button>
          {playing ? <button type="button" className="btn btn-light" onClick={stop}><Icon name="stop" className="ic" />Dừng</button> : null}
        </div>
      )}
      <p className="muted small">Bạn nghe lại được nhiều lần. Lời thoại sẽ hiện sau khi nộp bài.</p>
    </div>
  );
}

/** Đoạn văn (bài đọc) hoặc trình phát (bài nghe) hiển thị phía trên các câu hỏi của nó. */
export function PassagePanel({ passage }: { passage: ClientPassage }) {
  return (
    <section className="sheet passage" aria-label={`${SKILL_LABEL[passage.skill]}: ${passage.title}`}>
      <p className="q-kind">{SKILL_LABEL[passage.skill]}</p>
      <h3 className="passage-title">{passage.title}</h3>
      {passage.skill === "reading" ? <p className="passage-text">{passage.text}</p> : <Listening passage={passage} />}
    </section>
  );
}

/** Sau khi nộp: xem lại đoạn văn / lời thoại đầy đủ. */
export function PassageReveal({ passages }: { passages: RevealedPassage[] }) {
  if (passages.length === 0) return null;
  return (
    <section className="stack" aria-labelledby="ps-h">
      <h2 id="ps-h">Bài đọc và bài nghe trong đề</h2>
      {passages.map((p) => (
        <details key={p.id} className="sheet sheet-plain passage-reveal">
          <summary><b>{SKILL_LABEL[p.skill]}</b>: {p.title}</summary>
          <p className="passage-text">{p.body}</p>
        </details>
      ))}
    </section>
  );
}
