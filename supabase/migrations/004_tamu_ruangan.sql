-- DIO SPACE 004: tamu ruang nonton dengan sandi 4 angka. Aman dijalankan ulang.
-- Semua tabel tanpa policy: hanya bisa diakses lewat fungsi di bawah.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.room_pins (
  room_id uuid primary key references public.watch_rooms(id) on delete cascade,
  pin_hash text not null
);
create table if not exists public.room_people (
  room_id uuid not null references public.watch_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_seen timestamptz not null default now(),
  primary key (room_id, user_id)
);
create table if not exists public.room_tries (
  room_id uuid not null references public.watch_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  tried_at timestamptz not null default now()
);
create table if not exists public.room_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.watch_rooms(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
alter table public.room_pins enable row level security;
alter table public.room_people enable row level security;
alter table public.room_tries enable row level security;
alter table public.room_messages enable row level security;

create or replace function public.room_access(p_room uuid) returns text
language sql security definer set search_path = '' as $$
  select case
    when public.is_space_member(w.space_id) then 'member'
    when exists (select 1 from public.room_people p where p.room_id = w.id and p.user_id = auth.uid()) then 'guest'
  end
  from public.watch_rooms w where w.id = p_room and w.status = 'active'
$$;

-- p_pin null = tutup ruangan untuk tamu. Ganti sandi mengeluarkan semua tamu.
create or replace function public.set_room_pin(p_room uuid, p_pin text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.room_access(p_room) is distinct from 'member' then raise exception 'Tidak diizinkan'; end if;
  if p_pin is not null and p_pin !~ '^[0-9]{4}$' then raise exception 'Sandi harus 4 angka'; end if;
  delete from public.room_people p using public.watch_rooms w
    where p.room_id = p_room and w.id = p_room and not exists (
      select 1 from public.space_members m where m.space_id = w.space_id and m.profile_id = p.user_id);
  delete from public.room_tries where room_id = p_room;
  if p_pin is null then
    delete from public.room_pins where room_id = p_room;
  else
    insert into public.room_pins values (p_room, extensions.crypt(p_pin, extensions.gen_salt('bf')))
    on conflict (room_id) do update set pin_hash = excluded.pin_hash;
  end if;
end $$;

-- Batas tebakan: 5 salah per akun, 20 salah per ruangan, dalam 15 menit.
create or replace function public.join_room(p_room uuid, p_pin text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_hash text;
begin
  if auth.uid() is null then raise exception 'Belum masuk'; end if;
  select r.pin_hash into v_hash from public.room_pins r
    join public.watch_rooms w on w.id = r.room_id and w.status = 'active'
    where r.room_id = p_room for update of r;
  if v_hash is null then return 'closed'; end if;
  if (select count(*) filter (where user_id = auth.uid()) >= 5 or count(*) >= 20
      from public.room_tries where room_id = p_room and tried_at > now() - interval '15 minutes') then
    return 'wait';
  end if;
  if extensions.crypt(p_pin, v_hash) <> v_hash then
    insert into public.room_tries (room_id, user_id) values (p_room, auth.uid());
    return 'wrong';
  end if;
  insert into public.room_people (room_id, user_id) values (p_room, auth.uid())
  on conflict (room_id, user_id) do update set last_seen = now();
  return 'ok';
end $$;

-- Null kalau belum punya akses. p_present menandai kamu sedang di ruangan.
create or replace function public.room_view(p_room uuid, p_present boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_access text := public.room_access(p_room);
begin
  if v_access is null then return null; end if;
  if p_present then
    insert into public.room_people (room_id, user_id) values (p_room, auth.uid())
    on conflict (room_id, user_id) do update set last_seen = now();
  end if;
  return (select jsonb_build_object(
    'source_url', w.source_url, 'playback_state', w.playback_state,
    'current_time_seconds', w.current_time_seconds, 'last_synced_at', w.last_synced_at,
    'now', now(), 'access', v_access,
    'has_pin', exists (select 1 from public.room_pins r where r.room_id = w.id),
    'people', coalesce((select jsonb_agg(jsonb_build_object(
        'id', f.id, 'display_name', f.display_name, 'avatar_url', f.avatar_url, 'avatar_border', f.avatar_border,
        'guest', not exists (select 1 from public.space_members m where m.space_id = w.space_id and m.profile_id = f.id)))
      from public.room_people p join public.profiles f on f.id = p.user_id
      where p.room_id = w.id and p.last_seen > now() - interval '12 seconds'), '[]'::jsonb),
    'messages', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from (
        select m.id, m.sender_id, f.display_name as name, m.body
        from public.room_messages m join public.profiles f on f.id = m.sender_id
        where m.room_id = w.id order by m.id desc limit 30) t), '[]'::jsonb))
    from public.watch_rooms w where w.id = p_room);
end $$;

create or replace function public.send_room_message(p_room uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.room_access(p_room) is null then raise exception 'Tidak diizinkan'; end if;
  insert into public.room_messages (room_id, sender_id, body) values (p_room, auth.uid(), trim(p_body));
end $$;

revoke all on function public.room_access(uuid), public.set_room_pin(uuid, text), public.join_room(uuid, text),
  public.room_view(uuid, boolean), public.send_room_message(uuid, text) from public, anon;
grant execute on function public.set_room_pin(uuid, text), public.join_room(uuid, text),
  public.room_view(uuid, boolean), public.send_room_message(uuid, text) to authenticated;
notify pgrst, 'reload schema';
