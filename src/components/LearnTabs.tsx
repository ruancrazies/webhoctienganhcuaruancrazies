import Link from "next/link";

/** Thanh chuyển ba mục của tab Học: Hôm nay (/), Bài đọc (/read) và Năng lực (/insights). */
export function LearnTabs({ active }: { active: "today" | "read" | "insights" }) {
  return (
    <nav className="scope" aria-label="Mục của tab Học">
      <Link href="/" className="pill" aria-current={active === "today" ? "page" : undefined}>Hôm nay</Link>
      <Link href="/read" className="pill" aria-current={active === "read" ? "page" : undefined}>Bài đọc</Link>
      <Link href="/insights" className="pill" aria-current={active === "insights" ? "page" : undefined}>Năng lực</Link>
    </nav>
  );
}
