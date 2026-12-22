import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { READ_LEVELS, READ_LEVEL_INFO, READ_TOPICS, readMinutes } from "@/core/reading";
import { fmtNumber } from "@/lib/format";
import { requireUser } from "@/server/auth/session";
import { catalogEntry } from "@/server/readingLibrary";
import { getReadingArticle } from "@/server/services";
import { Reader } from "./Reader";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const entry = catalogEntry((await params).slug);
  return { title: `${entry?.title ?? "Bài đọc"} · Web học từ vựng` };
}

export default async function ArticlePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const a = await getReadingArticle(user.id, slug, typeof sp.level === "string" ? sp.level : undefined);
  if (!a) notFound();
  const words = a.entry.words[a.level]!;

  return (
    <main className="page rd-page">
      <Link href={`/read?level=${a.level}`} className="back">‹ Bài đọc</Link>
      <header className="stack" style={{ gap: 10 }}>
        <h1 lang="en" className="rd-title">{a.entry.title}</h1>
        <p className="muted">{READ_TOPICS[a.entry.topic]}, {fmtNumber(words)} từ, khoảng {readMinutes(words)} phút</p>
        <nav className="scope" aria-label="Độ khó của bài">
          {READ_LEVELS.filter((l) => a.entry.words[l] !== undefined).map((l) => (
            <Link key={l} href={`/read/${slug}?level=${l}`} className="pill" aria-current={l === a.level ? "page" : undefined} replace>
              {READ_LEVEL_INFO[l].label}<small>{READ_LEVEL_INFO[l].cefr}</small>
            </Link>
          ))}
        </nav>
      </header>
      <Reader
        key={`${slug}|${a.level}`}
        slug={slug}
        level={a.level}
        paras={a.paras}
        vocab={a.vocab}
        cloze={a.cloze}
        alreadyDone={a.done.includes(a.level)}
        next={a.next ? { title: a.next.title, href: `/read/${a.next.slug}?level=${a.level}` } : null}
      />
      <p className="muted small">
        Nguồn: OneStopEnglish corpus (Vajjala &amp; Lucic, 2018), <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. Tiêu đề do web đặt, đã sửa lỗi ký tự.
      </p>
    </main>
  );
}
