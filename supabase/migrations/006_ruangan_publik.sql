-- DIO SPACE 006: ruangan publik/privat (butuh 004 & 005). Aman dijalankan ulang.
alter table public.watch_rooms add column if not exists visibility text check (visibility in ('publik', 'privat'));
alter table public.watch_rooms add column if not exists room_by uuid references public.profiles(id) on delete set null;

-- p_open false = tutup ruangan. p_pin null = publik.
create or replace function public.open_room(p_room uuid, p_open boolean, p_pin text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.set_room_pin(p_room, case when p_open then p_pin end); -- sekaligus cek anggota
  update public.watch_rooms set room_by = auth.uid(),
    visibility = case when not p_open then null when p_pin is null then 'publik' else 'privat' end
    where id = p_room;
end $$;

create or replace function public.join_room(p_room uuid, p_pin text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_hash text; v_vis text;
begin
  if auth.uid() is null then raise exception 'Belum masuk'; end if;
  select visibility into v_vis from public.watch_rooms where id = p_room and status = 'active';
  if v_vis is distinct from 'publik' then
    select pin_hash into v_hash from public.room_pins where room_id = p_room for update;
    if v_hash is null then return 'closed'; end if;
    if coalesce(p_pin, '') = '' then return 'pin'; end if;
    if (select count(*) filter (where user_id = auth.uid()) >= 5 or count(*) >= 20
        from public.room_tries where room_id = p_room and tried_at > now() - interval '15 minutes') then
      return 'wait';
    end if;
    if extensions.crypt(p_pin, v_hash) <> v_hash then
      insert into public.room_tries (room_id, user_id) values (p_room, auth.uid());
      return 'wrong';
    end if;
  end if;
  insert into public.room_people (room_id, user_id) values (p_room, auth.uid())
  on conflict (room_id, user_id) do update set last_seen = now();
  return 'ok';
end $$;

-- Ruangan yang dibuat terlihat oleh semua akun yang login.
create or replace function public.active_rooms() returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
    select w.id,
      public.is_space_member(w.space_id) as mine,
      public.room_access(w.id) is not null as joined,
      w.visibility = 'privat' as has_pin,
      w.visibility = 'publik' as is_public,
      (select jsonb_agg(jsonb_build_object('id', f.id, 'display_name', f.display_name,
          'avatar_url', f.avatar_url, 'avatar_border', f.avatar_border) order by m.joined_at)
        from public.space_members m join public.profiles f on f.id = m.profile_id
        where m.space_id = w.space_id) as owners,
      (select count(*) from public.room_people p
        where p.room_id = w.id and p.last_seen > now() - interval '12 seconds') as active
    from public.watch_rooms w
    where w.status = 'active' and w.visibility is not null and auth.uid() is not null
  ) r
  where r.active > 0 or r.mine
$$;

revoke all on function public.open_room(uuid, boolean, text) from public, anon;
grant execute on function public.open_room(uuid, boolean, text) to authenticated;
notify pgrst, 'reload schema';
