"use client";

import Link from "next/link";
import { memo, useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { Icon } from "@/components/Icon";
import { isHeading, normalizeForm, paraText, tokenize, type ReadCloze, type ReadLevel } from "@/core/reading";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { STATE_LABEL, posLabel } from "@/lib/format";
import { sfx, speak } from "@/lib/sound";
import { useSpeech } from "@/lib/useSpeech";
import type { ReadLookupResponse, ReadWord } from "@/types/api";

type Props = {
  slug: string;
  level: ReadLevel;
  paras: string[];
  vocab: (ReadWord & { form: string })[];
  cloze: ReadCloze[];
  alreadyDone: boolean;
  next: { title: string; href: string } | null;
};

/** Một đoạn: mỗi từ là một <span data-w>. Bấm được xử lý ở vùng bao ngoài; người dùng bàn phím tra bằng ô "Tra từ". */
const Para = memo(function Para({ text, marked, vocab }: { text: string; marked: ReadonlySet<string>; vocab: ReadonlySet<string> }) {
  return tokenize(text).map((t, i) => {
    if (!t.word) return t.text;
    const w = normalizeForm(t.text);
    return <span key={i} data-w={w} className={marked.has(w) ? "rd-w is-marked" : vocab.has(w) ? "rd-w is-vocab" : "rd-w"}>{t.text}</span>;
  });
});

/** Nghĩa của một từ kèm nút "Đã học" (dùng chung lịch ôn với trang Học từ). */
function Sense({ word, onLearned }: { word: ReadWord; onLearned: (id: number) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const mark = async () => {
    setBusy(true);
    setErr(null);
    try {
      await apiPost("/api/learn/mark", { wordIds: [word.wordId] });
      sfx("tap");
      onLearned(word.wordId);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rd-sense">
      <div>
        <p><b lang="en">{word.en}</b> <span className="muted small">{posLabel(word.pos)}, {word.cefr}</span></p>
        <p className="rd-vi">{word.vi}</p>
        {word.viAlt.length > 0 ? <p className="muted small">Nghĩa khác: {word.viAlt.join("; ")}</p> : null}
        {err ? <p className="error" role="alert">{err}</p> : null}
      </div>
      {word.state === "learned" || word.state === "mastered" ? (
        <span className="chip chip-good">{STATE_LABEL[word.state]}</span>
      ) : word.locked ? (
        <span className="muted small rd-locked"><Icon name="lock" size={14} />Cấp {word.cefr} chưa mở</span>
      ) : (
        <button type="button" className="btn btn-light btn-sm" disabled={busy} onClick={() => void mark()} aria-label={`Đánh dấu đã học từ ${word.en}`}>Đã học</button>
      )}
    </div>
  );
}

type Lookup = { form: string; words: ReadWord[] | null; error?: string };

export function Reader({ slug, level, paras, vocab, cloze: initialCloze, alreadyDone, next }: Props) {
  const texts = useMemo(() => paras.map(paraText), [paras]);
  const speech = useSpeech(texts);
  const [cloze] = useState(initialCloze); // đề được bốc ở server mỗi lần tải: giữ nguyên bộ đầu tiên
  const [learned, setLearned] = useState<ReadonlySet<number>>(() => new Set());
  const [marked, setMarked] = useState<ReadonlySet<string>>(() => new Set());
  const [look, setLook] = useState<Lookup | null>(null);
  const [typed, setTyped] = useState("");
  const cache = useRef(new Map<string, ReadWord[]>());
  const reqId = useRef(0);

  const vocabForms = useMemo(() => new Set(vocab.map((v) => normalizeForm(v.form))), [vocab]);
  const fresh = <T extends ReadWord>(w: T): T => (learned.has(w.wordId) ? { ...w, state: "learned" } : w);
  const onLearned = (id: number) => setLearned((s) => new Set(s).add(id));

  const open = async (form: string) => {
    if (!form) return;
    const id = ++reqId.current;
    setMarked((s) => (s.has(form) ? s : new Set(s).add(form)));
    const hit = cache.current.get(form);
    setLook({ form, words: hit ?? null });
    if (hit) return;
    try {
      const r = await apiGet<ReadLookupResponse>(`/api/read/word?w=${encodeURIComponent(form)}`);
      cache.current.set(form, r.words);
      if (id === reqId.current) setLook({ form, words: r.words });
    } catch (e) {
      if (id === reqId.current) setLook({ form, words: null, error: errorMessage(e) });
    }
  };
  const close = () => {
    reqId.current++;
    setLook(null);
  };

  useEffect(() => {
    if (!look) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [look]);

  const onTextClick = (e: MouseEvent) => {
    if (window.getSelection()?.toString()) return; // đang bôi đen để chép, không phải tra từ
    const w = (e.target as HTMLElement).closest<HTMLElement>("[data-w]")?.dataset.w;
    if (w) void open(w);
  };
  const onLookupSubmit = (e: FormEvent) => {
    e.preventDefault();
    void open(normalizeForm(typed));
  };

  const numbers = useMemo(() => {
    let n = 0;
    return paras.map((p) => (isHeading(p) ? 0 : ++n));
  }, [paras]);

  return (
    <>
      <div className="rd-tools">
        <div className="row">
          {speech.playing ? (
            <button type="button" className="btn btn-light" onClick={speech.stop}><Icon name="stop" />Dừng đọc</button>
          ) : (
            <>
              <button type="button" className="btn btn-light" onClick={() => speech.play(0.9)}><Icon name="volume" />Nghe cả bài</button>
              <button type="button" className="btn btn-light" onClick={() => speech.play(0.7)}><Icon name="turtle" />Nghe chậm</button>
            </>
          )}
        </div>
        <form className="rd-lookup" onSubmit={onLookupSubmit}>
          <label htmlFor="rd-lookup" className="sr-only">Tra từ tiếng Anh</label>
          <input id="rd-lookup" lang="en" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={40} placeholder="Tra từ" autoComplete="off" autoCapitalize="none" spellCheck={false} />
          <button type="submit" className="icon-btn" aria-label="Tra nghĩa"><Icon name="search" size={18} /></button>
        </form>
      </div>

      {vocab.length > 0 ? (
        <details className="sheet sheet-plain rd-vocab">
          <summary>{vocab.length} từ nên biết trước khi đọc</summary>
          <div className="rd-senses">
            {vocab.map((v) => <Sense key={v.wordId} word={fresh(v)} onLearned={onLearned} />)}
          </div>
        </details>
      ) : null}

      <article className="sheet rd-text" lang="en" onClick={onTextClick}>
        {paras.map((p, i) =>
          isHeading(p) ? (
            <h2 key={i}><Para text={texts[i]} marked={marked} vocab={vocabForms} /></h2>
          ) : (
            <div key={i} className="rd-para" data-speaking={speech.at === i || undefined}>
              <button type="button" className="rd-n" lang="vi" aria-label={`Nghe từ đoạn ${numbers[i]}`} title="Nghe từ đoạn này" onClick={() => speech.play(0.9, i)}>{numbers[i]}</button>
              <p><Para text={texts[i]} marked={marked} vocab={vocabForms} /></p>
            </div>
          ),
        )}
      </article>

      <Finish slug={slug} level={level} cloze={cloze} alreadyDone={alreadyDone} next={next} />

      <div role="status" className={look ? "rd-dock" : "sr-only"}>
        {look ? (
          <>
            <div className="rd-dock-head">
              <b lang="en" className="rd-dock-word">{look.form}</b>
              {look.words?.[0]?.ipa ? <span className="wc-ipa">/{look.words[0].ipa.replace(/^\/|\/$/g, "")}/</span> : null}
              <button type="button" className="icon-btn" onClick={() => speak(look.form, { force: true })} aria-label={`Nghe phát âm ${look.form}`}><Icon name="volume" size={18} /></button>
              <button type="button" className="icon-btn" onClick={close} aria-label="Đóng nghĩa của từ"><Icon name="x" size={18} /></button>
            </div>
            {look.error ? (
              <p className="error">{look.error} <button type="button" className="linkbtn" onClick={() => void open(look.form)}>Thử lại</button></p>
            ) : look.words === null ? (
              <p className="muted">Đang tra…</p>
            ) : look.words.length === 0 ? (
              <p className="muted">Từ này chưa có trong kho từ. Có thể là tên riêng.</p>
            ) : (
              <div className="rd-senses">{look.words.map((w) => <Sense key={w.wordId} word={fresh(w)} onLearned={onLearned} />)}</div>
            )}
          </>
        ) : null}
      </div>
    </>
  );
}

/** Cuối bài: vài câu điền từ lấy từ chính bài, rồi đánh dấu đã đọc và sang bài kế tiếp. Không tính XP. */
function Finish({ slug, level, cloze, alreadyDone, next }: Pick<Props, "slug" | "level" | "cloze" | "alreadyDone" | "next">) {
  const [picked, setPicked] = useState<Record<number, string>>({});
  const [graded, setGraded] = useState(false);
  const [saved, setSaved] = useState(alreadyDone);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const hasQuiz = cloze.length >= 3;
  const right = cloze.filter((c, i) => picked[i] === c.answer).length;
  const left = cloze.length - Object.keys(picked).length;

  const save = async () => {
    setSaving(true);
    setErr(null);
    try {
      await apiPost("/api/read/done", { slug, level });
      setSaved(true);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };
  const grade = () => {
    setGraded(true);
    sfx(right === cloze.length ? "done" : "tap");
    if (!saved) void save();
  };

  return (
    <section className="stack rd-finish" aria-labelledby="rd-fin-h">
      <h2 id="rd-fin-h">{hasQuiz ? "Điền từ còn thiếu" : "Đọc xong rồi?"}</h2>
      {hasQuiz ? (
        <>
          <p className="muted">{cloze.length} câu lấy từ bài vừa đọc.</p>
          <ol className="rd-quiz">
            {cloze.map((c, i) => {
              const ok = picked[i] === c.answer;
              return (
                <li key={i} className={graded ? `rv${ok ? " right" : ""}` : "rv rd-open"}>
                  <p lang="en">{c.before}<span className="blank">{graded ? <b className="ok">{c.answer}</b> : picked[i] ?? <span className="sr-only">chỗ trống</span>}</span>{c.after}</p>
                  {graded ? (
                    <p className="small">{ok ? <span className="ok">Đúng</span> : picked[i] ? <>Bạn chọn <span className="no" lang="en">{picked[i]}</span></> : "Bạn chưa chọn"}</p>
                  ) : (
                    <div className="scope" role="group" aria-label={`Lựa chọn cho câu ${i + 1}`} lang="en">
                      {c.options.map((o) => (
                        <button key={o} type="button" className="pill" aria-pressed={picked[i] === o} onClick={() => setPicked((p) => ({ ...p, [i]: o }))}>{o}</button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      ) : null}

      <div role="status" className="stack">
        {graded ? <p className="rd-score">Đúng {right}/{cloze.length} câu</p> : null}
        {saved && (graded || !hasQuiz || alreadyDone) ? <p className="gate gate-ok">Bài này đã được đánh dấu đã đọc.</p> : null}
      </div>
      {err ? <p className="err" role="alert">Chưa lưu được bài đã đọc: {err}</p> : null}
      <div className="row">
        {hasQuiz && !graded ? (
          <button type="button" className="btn" disabled={left > 0} onClick={grade}>{left > 0 ? `Còn ${left} câu chưa chọn` : "Chấm bài"}</button>
        ) : null}
        {!saved && (!hasQuiz || !graded || err) ? (
          <button type="button" className={hasQuiz && !graded ? "btn btn-light" : "btn"} disabled={saving} onClick={() => void save()}>{saving ? "Đang lưu…" : "Đánh dấu đã đọc"}</button>
        ) : null}
        {saved && next ? <Link href={next.href} className={graded || !hasQuiz ? "btn" : "btn btn-light"}>Bài tiếp: <span lang="en">{next.title}</span></Link> : null}
      </div>
    </section>
  );
}
