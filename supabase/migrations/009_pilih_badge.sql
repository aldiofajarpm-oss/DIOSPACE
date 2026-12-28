-- DIO SPACE 009: badge pilihan (butuh 007 & 008). Aman dijalankan ulang.
alter table public.ludo_streaks add column if not exists shown text[];
notify pgrst, 'reload schema';
