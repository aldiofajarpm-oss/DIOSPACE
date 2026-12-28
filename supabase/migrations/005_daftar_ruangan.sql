-- DIO SPACE 005: daftar ruangan aktif (butuh 004). Aman dijalankan ulang.
-- Semua ruangan yang sedang dipakai terlihat oleh semua akun yang login (nama, avatar, jumlah).
-- Masuknya tetap butuh sandi.
create or replace function public.active_rooms() returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
    select w.id,
      public.is_space_member(w.space_id) as mine,
      public.room_access(w.id) is not null as joined,
      exists (select 1 from public.room_pins x where x.room_id = w.id) as has_pin,
      (select jsonb_agg(jsonb_build_object('id', f.id, 'display_name', f.display_name,
          'avatar_url', f.avatar_url, 'avatar_border', f.avatar_border) order by m.joined_at)
        from public.space_members m join public.profiles f on f.id = m.profile_id
        where m.space_id = w.space_id) as owners,
      (select count(*) from public.room_people p
        where p.room_id = w.id and p.last_seen > now() - interval '12 seconds') as active
    from public.watch_rooms w
    where w.status = 'active' and auth.uid() is not null
  ) r
  where r.active > 0
$$;
revoke all on function public.active_rooms() from public, anon;
grant execute on function public.active_rooms() to authenticated;
notify pgrst, 'reload schema';
