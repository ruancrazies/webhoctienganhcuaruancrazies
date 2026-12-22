import Link from "next/link";
import { Icon } from "@/components/Icon";
import { LearnTabs } from "@/components/LearnTabs";
import { READ_LEVEL_INFO, READ_TOPICS, availableLevel, readMinutes } from "@/core/reading";
import { requireUser } from "@/server/auth/session";
import { getReadingLibrary } from "@/server/services";
import { Library } from "./Library";

export const metadata = { title: "Bài đọc · Web học từ vựng" };
export const dynamic = "force-dynamic";

export default async function ReadPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const { rows, level, today } = await getReadingLibrary(user.id, typeof sp.level === "string" ? sp.level : undefined);
  const todayLevel = availableLevel(today.words, level);

  return (
    <main className="page">
      <LearnTabs active="read" />
      <header className="stack" style={{ gap: 6 }}>
        <h1>Bài đọc</h1>
        <p className="muted">{rows.length} bài báo tiếng Anh. Cùng một câu chuyện có bản dễ, vừa và khó. Bấm vào từ lạ để xem nghĩa.</p>
      </header>

      <section className="sheet rd-today" aria-labelledby="rd-today-h">
        <p className="q-kind">Bài hôm nay</p>
        <h2 id="rd-today-h">{today.title}</h2>
        <p className="muted">
          {READ_TOPICS[today.topic]}, mức {READ_LEVEL_INFO[todayLevel].label.toLowerCase()} ({READ_LEVEL_INFO[todayLevel].cefr}), khoảng {readMinutes(today.words[todayLevel]!)} phút
        </p>
        <Link href={`/read/${today.slug}?level=${todayLevel}`} className="btn"><Icon name="book" />Đọc bài này</Link>
      </section>

      <Library rows={rows} initialLevel={level} />

      <p className="muted small">
        Nguồn: <a href="https://github.com/nishkalavallabhi/OneStopEnglishCorpus" target="_blank" rel="noreferrer">OneStopEnglish corpus</a> (Vajjala &amp; Lucic, 2018),
        giấy phép <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. Tiêu đề do web đặt, đã sửa lỗi ký tự.
      </p>
    </main>
  );
}
