"use client";

import Link from "next/link";
import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type MouseEvent } from "react";
import { Icon } from "@/components/Icon";
import { isHeading, normalizeForm, paraText, tokenize, type ReadCheck, type ReadCloze, type ReadLevel, type ReadTopic } from "@/core/reading";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { STATE_LABEL, posLabel } from "@/lib/format";
import { sfx, speak } from "@/lib/sound";
import { useSpeech } from "@/lib/useSpeech";
import type { ReadLookupResponse, ReadWord } from "@/types/api";
import { TopicArt } from "../TopicArt";

type Props = {
  slug: string;
  level: ReadLevel;
  paras: string[];
  vocab: (ReadWord & { form: string })[];
  checks: ReadCheck[];
  cloze: ReadCloze[];
  alreadyDone: boolean;
  next: { title: string; topic: ReadTopic; minutes: number; href: string } | null;
};

// ---- cỡ chữ: nhớ trên máy này, mọi bài dùng chung ----
const SIZE_KEY = "eg-read-size";
const SIZES = [17, 19, 21, 24];
const DEFAULT_SIZE = 1;
const sizeListeners = new Set<() => void>();
let sizeNow: number | null = null;
function readSize(): number {
  if (sizeNow === null) {
    let v = NaN;
    try {
      v = Number(localStorage.getItem(SIZE_KEY) ?? NaN);
    } catch {
      /* trình duyệt chặn lưu trữ: dùng cỡ mặc định */
    }
    sizeNow = SIZES[v] ? v : DEFAULT_SIZE;
  }
  return sizeNow;
}
function setSize(v: number) {
  sizeNow = v;
  try {
    localStorage.setItem(SIZE_KEY, String(v));
  } catch {
    /* không nhớ được thì vẫn đổi cho lần đọc này */
  }
  sizeListeners.forEach((f) => f());
}
const onSize = (f: () => void) => {
  sizeListeners.add(f);
  return () => void sizeListeners.delete(f);
};

/** Vạch tiến độ: đáy màn hình đã đi tới đâu trong bài. Ghi thẳng vào style để cuộn không phải vẽ lại cả bài. */
function useProgress() {
  const article = useRef<HTMLElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const paint = () => {
      const r = article.current?.getBoundingClientRect();
      if (!r || !bar.current) return;
      const p = Math.min(1, Math.max(0, (window.innerHeight - r.top) / r.height));
      bar.current.style.scale = `${p} 1`;
    };
    paint();
    window.addEventListener("scroll", paint, { passive: true });
    window.addEventListener("resize", paint);
    return () => {
      window.removeEventListener("scroll", paint);
      window.removeEventListener("resize", paint);
    };
  }, []);
  return { article, bar };
}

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
        {word.example ? (
          <p className="ex rd-ex">
            <em lang="en">{word.example.en}</em>
            {word.example.vi ? <span>{word.example.vi}</span> : null}
            {word.example.article ? <span>Trong bài <Link href={`/read/${word.example.article.slug}`} lang="en">{word.example.article.title}</Link></span> : null}
          </p>
        ) : null}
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

export function Reader({ slug, level, paras, vocab, checks: initialChecks, cloze: initialCloze, alreadyDone, next }: Props) {
  const texts = useMemo(() => paras.map(paraText), [paras]);
  const speech = useSpeech(texts);
  const size = useSyncExternalStore(onSize, readSize, () => DEFAULT_SIZE);
  const { article, bar } = useProgress();
  const [checks] = useState(initialChecks); // đề được trộn ở server mỗi lần tải: giữ nguyên bộ đầu tiên
  const [cloze] = useState(initialCloze);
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
      const r = await apiGet<ReadLookupResponse>(`/api/read/word?w=${encodeURIComponent(form)}&in=${slug}`);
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

  /** Lời ghi bên lề: mỗi từ nên biết nằm cạnh đoạn đầu tiên có nó. */
  const notes = useMemo(() => {
    const out: (typeof vocab)[] = paras.map(() => []);
    const forms = texts.map((t, i) => (isHeading(paras[i]) ? null : new Set(tokenize(t).filter((x) => x.word).map((x) => normalizeForm(x.text)))));
    for (const v of vocab) {
      const i = forms.findIndex((f) => f?.has(normalizeForm(v.form)));
      if (i >= 0) out[i].push(v);
    }
    return out;
  }, [paras, texts, vocab]);

  return (
    <>
      <div className="rd-tools">
        {speech.playing ? (
          <button type="button" className="rd-tool is-on" onClick={speech.stop}><Icon name="stop" /><span>Dừng đọc</span></button>
        ) : (
          <>
            <button type="button" className="rd-tool" onClick={() => speech.play(0.9)}><Icon name="volume" /><span>Nghe cả bài</span></button>
            <button type="button" className="rd-tool" onClick={() => speech.play(0.7)}><Icon name="turtle" /><span>Nghe chậm</span></button>
          </>
        )}
        <div className="rd-size" role="group" aria-label="Cỡ chữ">
          <button type="button" className="rd-tool" disabled={size === 0} onClick={() => setSize(size - 1)} aria-label="Chữ nhỏ hơn">A</button>
          <button type="button" className="rd-tool" disabled={size === SIZES.length - 1} onClick={() => setSize(size + 1)} aria-label="Chữ to hơn">A</button>
        </div>
        <form className="rd-lookup" onSubmit={onLookupSubmit}>
          <label htmlFor="rd-lookup" className="sr-only">Tra từ tiếng Anh</label>
          <input id="rd-lookup" lang="en" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={40} placeholder="Tra từ" autoComplete="off" autoCapitalize="none" spellCheck={false} />
          <button type="submit" className="rd-tool" aria-label="Tra nghĩa"><Icon name="search" size={18} /></button>
        </form>
        <span className="rd-bar" aria-hidden="true"><span ref={bar} /></span>
      </div>

      {vocab.length > 0 ? (
        <details className="sheet sheet-plain rd-vocab">
          <summary>{vocab.length} từ nên biết trước khi đọc</summary>
          <div className="rd-senses">
            {vocab.map((v) => <Sense key={v.wordId} word={fresh(v)} onLearned={onLearned} />)}
          </div>
        </details>
      ) : null}

      <article ref={article} className="sheet rd-text" lang="en" onClick={onTextClick} style={{ fontSize: SIZES[size] }}>
        {paras.map((p, i) =>
          isHeading(p) ? (
            <h2 key={i}><Para text={texts[i]} marked={marked} vocab={vocabForms} /></h2>
          ) : (
            <div key={i} className="rd-para" data-speaking={speech.at === i || undefined}>
              <button type="button" className="rd-n" lang="vi" aria-label={`Nghe từ đoạn ${numbers[i]}`} title="Nghe từ đoạn này" onClick={() => speech.play(0.9, i)}>{numbers[i]}</button>
              <p><Para text={texts[i]} marked={marked} vocab={vocabForms} /></p>
              {notes[i].length > 0 ? (
                <div className="rd-notes" lang="vi" role="group" aria-label={`Từ nên biết ở đoạn ${numbers[i]}`}>
                  {notes[i].map((v) => (
                    <button key={v.wordId} type="button" onClick={() => void open(normalizeForm(v.form))}><b lang="en">{v.form}</b> {v.vi}</button>
                  ))}
                </div>
              ) : null}
            </div>
          ),
        )}
      </article>

      <Finish slug={slug} level={level} checks={checks} cloze={cloze} alreadyDone={alreadyDone} next={next} />

      <div role="status" className={look ? "rd-dock" : "sr-only"}>
        {look ? (
          <>
            <div className="rd-dock-head">
              <b lang="en" className="rd-en rd-dock-word">{look.form}</b>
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

/** Các nút chọn đáp án của một câu; chấm xong thì thay bằng kết quả. */
function Choices({ n, options, picked, onPick }: { n: number; options: string[]; picked?: string; onPick: (o: string) => void }) {
  return (
    <div className="scope" role="group" aria-label={`Lựa chọn cho câu ${n}`} lang="en">
      {options.map((o) => (
        <button key={o} type="button" className="pill" aria-pressed={picked === o} onClick={() => onPick(o)}>{o}</button>
      ))}
    </div>
  );
}

/** Cuối bài: câu hỏi đọc hiểu, vài câu điền từ lấy từ chính bài, rồi đánh dấu đã đọc và sang bài kế tiếp. Không tính XP. */
function Finish({ slug, level, checks, cloze: allCloze, alreadyDone, next }: Pick<Props, "slug" | "level" | "checks" | "cloze" | "alreadyDone" | "next">) {
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [graded, setGraded] = useState(false);
  const [saved, setSaved] = useState(alreadyDone);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const cloze = allCloze.length >= 3 ? allCloze : [];
  const answers: Record<string, string> = Object.fromEntries([...checks.map((c, i) => [`q${i}`, c.answer]), ...cloze.map((c, i) => [`c${i}`, c.answer])]);
  const total = Object.keys(answers).length;
  const hasQuiz = total > 0;
  const right = Object.keys(answers).filter((k) => picked[k] === answers[k]).length;
  const left = total - Object.keys(picked).length;
  const pick = (k: string) => (o: string) => setPicked((p) => ({ ...p, [k]: o }));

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
    sfx(right === total ? "done" : "tap");
    if (!saved) void save();
  };

  const rowClass = (k: string) => (graded ? `rv${picked[k] === answers[k] ? " right" : ""}` : "rv rd-open");
  const verdict = (k: string) =>
    picked[k] === answers[k] ? <span className="ok">Đúng</span> : <>Bạn chọn <span className="no" lang="en">{picked[k]}</span></>;

  return (
    <section className="stack rd-finish" aria-label="Bài tập cuối bài">
      {checks.length > 0 ? (
        <>
          <h2>Bạn hiểu bài tới đâu?</h2>
          <ol className="rd-quiz">
            {checks.map((c, i) => {
              const k = `q${i}`;
              return (
                <li key={k} className={rowClass(k)}>
                  <p lang="en" className="rd-en rd-q">{c.q}</p>
                  {graded ? (
                    <>
                      <p lang="en"><b className="ok">{c.answer}</b></p>
                      <p className="small">{verdict(k)}</p>
                      <p>{c.why}</p>
                    </>
                  ) : (
                    <Choices n={i + 1} options={c.options} picked={picked[k]} onPick={pick(k)} />
                  )}
                </li>
              );
            })}
          </ol>
        </>
      ) : null}
      {cloze.length > 0 ? (
        <>
          <h2>Điền từ còn thiếu</h2>
          <p className="muted">{cloze.length} câu lấy từ bài vừa đọc.</p>
          <ol className="rd-quiz">
            {cloze.map((c, i) => {
              const k = `c${i}`;
              return (
                <li key={k} className={rowClass(k)}>
                  <p lang="en" className="rd-en">{c.before}<span className="blank">{graded ? <b className="ok">{c.answer}</b> : picked[k] ?? <span className="sr-only">chỗ trống</span>}</span>{c.after}</p>
                  {graded ? <p className="small">{verdict(k)}</p> : <Choices n={checks.length + i + 1} options={c.options} picked={picked[k]} onPick={pick(k)} />}
                </li>
              );
            })}
          </ol>
        </>
      ) : null}

      <div role="status" className="stack">
        {graded ? <p className="rd-score">Đúng {right}/{total} câu</p> : null}
        {saved ? <p className="gate gate-ok">Bài này đã được đánh dấu đã đọc.</p> : null}
      </div>
      {err ? <p className="err" role="alert">Chưa lưu được bài đã đọc: {err}</p> : null}
      <div className="row">
        {hasQuiz && !graded ? (
          <button type="button" className="btn" disabled={left > 0} onClick={grade}>{left > 0 ? `Còn ${left} câu chưa chọn` : "Chấm bài"}</button>
        ) : null}
        {!saved && (!hasQuiz || !graded || err) ? (
          <button type="button" className={hasQuiz && !graded ? "btn btn-light" : "btn"} disabled={saving} onClick={() => void save()}>{saving ? "Đang lưu…" : "Đánh dấu đã đọc"}</button>
        ) : null}
      </div>
      {next ? (
        <Link href={next.href} className="rd-next" data-topic={next.topic}>
          <TopicArt topic={next.topic} />
          <span className="rd-label">
            <span className="rd-label-meta">Đọc tiếp, {next.minutes} phút</span>
            <span lang="en" className="rd-en rd-label-title">{next.title}</span>
          </span>
        </Link>
      ) : null}
    </section>
  );
}
