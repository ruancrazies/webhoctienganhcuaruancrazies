"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { READ_LEVELS, READ_LEVEL_INFO, READ_TOPICS, availableLevel, readMinutes, type CatalogEntry, type ReadLevel, type ReadTopic } from "@/core/reading";

type Row = CatalogEntry & { done: ReadLevel[] };
const PAGE = 24;
const TOPICS = Object.keys(READ_TOPICS) as ReadTopic[];

export function Library({ rows, initialLevel }: { rows: Row[]; initialLevel: ReadLevel }) {
  const [level, setLevel] = useState(initialLevel);
  const [topic, setTopic] = useState<ReadTopic | "all">("all");
  const [unread, setUnread] = useState(false);
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => (topic === "all" || r.topic === topic) && (!unread || r.done.length === 0) && (!needle || r.title.toLowerCase().includes(needle)));
  }, [rows, topic, unread, q]);

  /** Đổi bộ lọc thì quay về đầu danh sách. */
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setShown(PAGE);
  };
  const pickLevel = (l: ReadLevel) => {
    setLevel(l);
    window.history.replaceState(null, "", `/read?level=${l}`); // quay lại từ bài đọc vẫn đúng mức đang chọn
  };
  const readCount = rows.filter((r) => r.done.length > 0).length;

  return (
    <section className="stack" aria-labelledby="rd-lib-h">
      <div className="spread">
        <h2 id="rd-lib-h">Tất cả bài đọc</h2>
        <span className="muted small">Đã đọc {readCount}/{rows.length}</span>
      </div>

      <div className="rd-filters">
        <div className="scope" role="group" aria-label="Độ khó">
          {READ_LEVELS.map((l) => (
            <button key={l} type="button" className="pill" aria-pressed={level === l} onClick={() => pickLevel(l)}>
              {READ_LEVEL_INFO[l].label}<small>{READ_LEVEL_INFO[l].cefr}</small>
            </button>
          ))}
        </div>
        <div className="field">
          <label htmlFor="rd-q">Tìm theo tiêu đề</label>
          <input id="rd-q" type="search" value={q} onChange={(e) => reset(setQ)(e.target.value)} placeholder="Ví dụ: space, sleep" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="rd-topic">Chủ đề</label>
          <select id="rd-topic" value={topic} onChange={(e) => reset(setTopic)(e.target.value as ReadTopic | "all")}>
            <option value="all">Tất cả</option>
            {TOPICS.map((t) => <option key={t} value={t}>{READ_TOPICS[t]}</option>)}
          </select>
        </div>
        <button type="button" className="pill rd-unread" aria-pressed={unread} onClick={() => reset(setUnread)(!unread)}>Chưa đọc</button>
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
        <ul className="sheet sheet-plain rd-list">
          {list.slice(0, shown).map((r) => {
            const l = availableLevel(r.words, level);
            return (
              <li key={r.slug}>
                <Link href={`/read/${r.slug}?level=${l}`} className="rd-row">
                  <span className="rd-row-body">
                    <span className="rd-row-title">{r.title}</span>
                    <span className="lv-meta">
                      <span>{READ_TOPICS[r.topic]}</span>
                      <span>{readMinutes(r.words[l]!)} phút</span>
                      {l !== level ? <span>Chỉ có từ mức {READ_LEVEL_INFO[l].label.toLowerCase()}</span> : null}
                    </span>
                  </span>
                  {r.done.length > 0 ? (
                    <span className="chip chip-good"><Icon name="check" size={14} />Đã đọc: {READ_LEVELS.filter((x) => r.done.includes(x)).map((x) => READ_LEVEL_INFO[x].label.toLowerCase()).join(", ")}</span>
                  ) : null}
                  <span className="lv-go" aria-hidden="true">›</span>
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
  );
}
