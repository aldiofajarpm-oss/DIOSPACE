-- DIO SPACE 007: streak kemenangan Ludo. Aman dijalankan ulang.
create table if not exists public.ludo_streaks (
  space_id uuid not null references public.spaces(id) on delete cascade,
  player text not null, -- id profil atau 'bot-<warna>'
  wins int not null default 0 check (wins >= 0),
  primary key (space_id, player)
);
alter table public.ludo_streaks enable row level security;
drop policy if exists ludo_streaks_member on public.ludo_streaks;
create policy ludo_streaks_member on public.ludo_streaks for all to authenticated
  using (public.is_space_member(space_id)) with check (public.is_space_member(space_id));
grant select, insert, update on public.ludo_streaks to authenticated;
notify pgrst, 'reload schema';
