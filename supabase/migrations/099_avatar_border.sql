alter table public.profiles add column if not exists avatar_border text
  check (avatar_border in ('biru', 'pink'));
