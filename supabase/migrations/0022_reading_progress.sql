-- 0022_reading_progress.sql — Thư viện bài đọc (/read): bài nào đã đọc xong, ở mức nào.
--
-- Nội dung bài nằm trong repo (content/reading), không nằm trong DB, nên `article` là slug chứ không phải khóa ngoại.
-- Không liên quan tới bảng `passages` (kho ra đề thi). Chỉ service_role truy cập như các bảng tiến độ khác.
create table public.reading_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  article text not null check (article ~ '^[a-z0-9-]{1,80}$'),
  level   text not null check (level in ('easy', 'medium', 'hard')),
  read_at timestamptz not null default now(),
  primary key (user_id, article, level)
);

alter table public.reading_progress enable row level security;
revoke all on public.reading_progress from anon, authenticated;
grant all on public.reading_progress to service_role;

-- Bấm một từ trong bài để tra nghĩa: tìm đúng theo `en`.
create index if not exists words_en_idx on public.words (en) where status = 'active';
