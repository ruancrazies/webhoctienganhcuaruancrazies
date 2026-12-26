"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { READ_LEVELS, READ_LEVEL_INFO, READ_TOPICS, availableLevel, readMinutes, type CatalogEntry, type ReadLevel, type ReadTopic } from "@/core/reading";
import { TopicArt } from "./TopicArt";

type Row = CatalogEntry & { done: ReadLevel[] };
type Props = { rows: Row[]; initialLevel: ReadLevel; today: Row; leads: Partial<Record<ReadLevel, string>> };
const PAGE = 24;
const TOPICS = Object.keys(READ_TOPICS) as ReadTopic[];

export function Library({ rows, initialLevel, today, leads }: Props) {
  const [level, setLevel] = useState(initialLevel);
  const [topic, setTopic] = useState<ReadTopic | "all">("all");
  const [unread, setUnread] = useState(false);
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const hits = rows.filter((r) => (topic === "all" || r.topic === topic) && (!unread || r.done.length === 0) && (!needle || r.title.toLowerCase().includes(needle)));
    // Bài có đúng mức đang chọn đứng trước, bài chỉ có mức khác xếp sau.
    return [...hits.filter((r) => r.words[level] !== undefined), ...hits.filter((r) => r.words[level] === undefined)];
  }, [rows, topic, unread, q, level]);

  /** Đổi bộ lọc thì quay về đầu danh sách. */
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setShown(PAGE);
  };
  const pickLevel = (l: ReadLevel) => {
    setLevel(l);
    setShown(PAGE);
    window.history.replaceState(null, "", `/read?level=${l}`); // quay lại từ bài đọc vẫn đúng mức đang chọn
  };
  const readCount = rows.filter((r) => r.done.length > 0).length;
  const todayLevel = availableLevel(today.words, level);

  return (
    <>
      <section className="rd-hero" data-topic={today.topic} aria-labelledby="rd-today-h">
        <div className="rd-hero-cover"><TopicArt topic={today.topic} /></div>
        <div className="rd-hero-page">
          <div className="rd-seg" role="group" aria-label="Độ khó">
            {READ_LEVELS.map((l) => (
              <button key={l} type="button" aria-pressed={level === l} onClick={() => pickLevel(l)}>
                {READ_LEVEL_INFO[l].label}<small>{READ_LEVEL_INFO[l].cefr}</small>
              </button>
            ))}
          </div>
          <p className="muted">Bài hôm nay. Cùng một câu chuyện, đổi mức để xem cách viết khác đi.</p>
          <h2 id="rd-today-h" lang="en" className="rd-en">{today.title}</h2>
          <p lang="en" className="rd-lead" aria-live="polite">{leads[todayLevel]}</p>
          <div className="row">
            <Link href={`/read/${today.slug}?level=${todayLevel}`} className="btn"><Icon name="book" />Đọc bài này</Link>
            <span className="muted">
              {readMinutes(today.words[todayLevel]!)} phút{todayLevel !== level ? `, bản ${READ_LEVEL_INFO[todayLevel].label.toLowerCase()}` : ""}
            </span>
          </div>
        </div>
      </section>

      <section className="stack rd-lib" aria-labelledby="rd-lib-h">
        <div className="spread">
          <h2 id="rd-lib-h">Kệ bài đọc</h2>
          <span className="muted">Đã đọc {readCount}/{rows.length} bài</span>
        </div>

        <div className="rd-find">
          <label htmlFor="rd-q" className="sr-only">Tìm theo tiêu đề</label>
          <Icon name="search" size={18} />
          <input id="rd-q" type="search" value={q} onChange={(e) => reset(setQ)(e.target.value)} placeholder="Tìm tiêu đề" autoComplete="off" />
          <button type="button" className="pill" aria-pressed={unread} onClick={() => reset(setUnread)(!unread)}>Chưa đọc</button>
        </div>

        <div className="rd-topics" role="group" aria-label="Chủ đề">
          <button type="button" className="rd-topic" aria-pressed={topic === "all"} onClick={() => reset(setTopic)("all")}>Tất cả</button>
          {TOPICS.map((t) => (
            <button key={t} type="button" className="rd-topic" data-topic={t} aria-pressed={topic === t} onClick={() => reset(setTopic)(t)}><TopicArt topic={t} />{READ_TOPICS[t]}</button>
          ))}
        </div>

        <p className="sr-only" role="status">{list.length} bài phù hợp</p>
        {list.length === 0 ? (
          <div className="sheet sheet-plain state">
            <div className="big" aria-hidden="true"><Icon name="search" size={36} /></div>
            <h3>Không có bài nào khớp</h3>
            <p className="muted">Thử từ khóa ngắn hơn hoặc bỏ bớt bộ lọc.</p>
            <button type="button" className="btn btn-light" onClick={() => { setQ(""); setTopic("all"); setUnread(false); setShown(PAGE); }}>Bỏ hết bộ lọc</button>
          </div>
        ) : (
          <ul className="rd-shelf">
            {list.slice(0, shown).map((r) => {
              const l = availableLevel(r.words, level);
              return (
                <li key={r.slug}>
                  <Link href={`/read/${r.slug}?level=${l}`} className="rd-book" data-topic={r.topic}>
                    <TopicArt topic={r.topic} />
                    <span className="rd-label">
                      <span lang="en" className="rd-en rd-label-title">{r.title}</span>
                      <span className="rd-label-meta">
                        <span>{READ_TOPICS[r.topic]}</span>
                        <span>{readMinutes(r.words[l]!)} phút</span>
                        {l !== level ? <span>Bản {READ_LEVEL_INFO[l].label.toLowerCase()} {READ_LEVEL_INFO[l].cefr}</span> : null}
                      </span>
                    </span>
                    {r.done.length > 0 ? <span className="chip chip-good rd-read"><Icon name="check" size={14} />Đã đọc</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {list.length > shown ? (
          <button type="button" className="btn btn-light btn-block" onClick={() => setShown(shown + PAGE)}>Xem thêm ({list.length - shown} bài)</button>
        ) : null}
      </section>
    </>
  );
}
