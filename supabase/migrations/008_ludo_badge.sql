-- DIO SPACE 008: statistik badge Ludo (butuh 007). Aman dijalankan ulang.
alter table public.ludo_streaks
  add column if not exists total_wins int not null default 0,
  add column if not exists best int not null default 0,
  add column if not exists eaten int not null default 0,
  add column if not exists couple_games int not null default 0,
  add column if not exists couple_wins int not null default 0,
  add column if not exists lucky boolean not null default false;
notify pgrst, 'reload schema';
