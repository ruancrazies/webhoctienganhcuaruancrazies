-- 0023_reading_starter_levels.sql — Bài đọc có thêm hai mức cho người mới học: a1 và a2.
alter table public.reading_progress drop constraint reading_progress_level_check;
alter table public.reading_progress add constraint reading_progress_level_check check (level in ('a1', 'a2', 'easy', 'medium', 'hard'));
