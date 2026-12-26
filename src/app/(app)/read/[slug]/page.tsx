import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/Icon";
import { READ_LEVELS, READ_LEVEL_INFO, READ_TOPICS, availableLevel, isStarter, readMinutes } from "@/core/reading";
import { fmtNumber } from "@/lib/format";
import { requireUser } from "@/server/auth/session";
import { catalogEntry } from "@/server/readingLibrary";
import { getReadingArticle } from "@/server/services";
import { TopicArt } from "../TopicArt";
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
  const nextLevel = a.next && availableLevel(a.next.words, a.level);

  return (
    <main className="page rd-page">
      <Link href={`/read?level=${a.level}`} className="back">‹ Bài đọc</Link>
      <header className="rd-head" data-topic={a.entry.topic}>
        <TopicArt topic={a.entry.topic} />
        <h1 lang="en" className="rd-en">{a.entry.title}</h1>
        <p>{READ_TOPICS[a.entry.topic]}, {fmtNumber(words)} từ, khoảng {readMinutes(words)} phút</p>
        <nav className="rd-seg" aria-label="Độ khó của bài">
          {READ_LEVELS.filter((l) => a.entry.words[l] !== undefined).map((l) => (
            <Link key={l} href={`/read/${slug}?level=${l}`} aria-current={l === a.level ? "page" : undefined} replace>
              {a.done.includes(l) ? <><Icon name="check" size={16} /><span className="sr-only">Đã đọc bản </span></> : null}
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
        checks={a.checks}
        cloze={a.cloze}
        alreadyDone={a.done.includes(a.level)}
        next={a.next && nextLevel ? { title: a.next.title, topic: a.next.topic, minutes: readMinutes(a.next.words[nextLevel]!), href: `/read/${a.next.slug}?level=${nextLevel}` } : null}
      />
      {isStarter(a.level) ? (
        <p className="muted small">Bài và câu hỏi do web tự soạn.</p>
      ) : (
        <p className="muted small">
          Nguồn: OneStopEnglish corpus (Vajjala &amp; Lucic, 2018), <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>.{" "}
          {a.entry.own?.includes(a.level) ? "Bản này do web viết lại từ bản Vừa, dùng cùng giấy phép." : "Tiêu đề do web đặt, đã sửa lỗi ký tự."} Câu hỏi do web soạn.
        </p>
      )}
    </main>
  );
}
