-- DIO SPACE 003: bingkai avatar + kunci ruang nonton. Aman dijalankan ulang.
alter table public.profiles add column if not exists avatar_border text
  check (avatar_border in ('biru', 'pink'));

alter table public.watch_rooms add column if not exists locked_by uuid
  references public.profiles(id) on delete set null;

-- Hanya bisa mengunci atas nama sendiri, dan hanya pengunci yang bisa membuka.
create or replace function public.guard_watch_lock() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and new.locked_by is distinct from old.locked_by
     and ((old.locked_by is not null and old.locked_by <> auth.uid())
       or (new.locked_by is not null and new.locked_by <> auth.uid())) then
    raise exception 'Ruangan dikunci pasanganmu';
  end if;
  return new;
end $$;

drop trigger if exists watch_rooms_guard_lock on public.watch_rooms;
create trigger watch_rooms_guard_lock before update on public.watch_rooms
for each row execute function public.guard_watch_lock();

notify pgrst, 'reload schema';
