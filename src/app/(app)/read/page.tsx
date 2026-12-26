import { LearnTabs } from "@/components/LearnTabs";
import { requireUser } from "@/server/auth/session";
import { getReadingLibrary } from "@/server/services";
import { Library } from "./Library";

export const metadata = { title: "Bài đọc · Web học từ vựng" };
export const dynamic = "force-dynamic";

export default async function ReadPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const { rows, level, today, leads } = await getReadingLibrary(user.id, typeof sp.level === "string" ? sp.level : undefined);

  return (
    <main className="page">
      <LearnTabs active="read" />
      <h1>Bài đọc</h1>
      <Library rows={rows} initialLevel={level} today={today} leads={leads} />
      <p className="muted small">
        Nguồn: <a href="https://github.com/nishkalavallabhi/OneStopEnglishCorpus" target="_blank" rel="noreferrer">OneStopEnglish corpus</a> (Vajjala &amp; Lucic, 2018),
        giấy phép <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. Tiêu đề và câu hỏi do web soạn, đã sửa lỗi ký tự. Các bài mức Vỡ lòng và Cơ bản do web tự viết.
      </p>
    </main>
  );
}
