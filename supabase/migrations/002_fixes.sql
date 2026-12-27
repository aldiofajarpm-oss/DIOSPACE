-- DIO SPACE 002: pairing recovery, unpair (archive), message hardening, Realtime auth.
-- Run once in the Supabase SQL Editor, after 001. Deletes no user content.
begin;

alter table public.spaces add column if not exists archived_at timestamptz;

-- Who belonged to an archived space. No client access; kept for a future restore.
create table if not exists public.space_former_members (
  space_id uuid not null references public.spaces(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  left_at timestamptz not null default now(),
  primary key (space_id, profile_id)
);
alter table public.space_former_members enable row level security;
revoke all on public.space_former_members from anon, authenticated;

-- Unpair: end the space for both members but keep its data.
create or replace function public.leave_space()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_space uuid;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select space_id into v_space from public.space_members where profile_id = v_uid;
  if v_space is null then raise exception 'You are not in a space'; end if;
  perform 1 from public.spaces where id = v_space for update;
  if not exists (select 1 from public.space_members where space_id = v_space and profile_id = v_uid) then
    raise exception 'You are not in a space';
  end if;

  insert into public.space_former_members (space_id, profile_id)
    select space_id, profile_id from public.space_members where space_id = v_space
    on conflict do nothing;
  update public.space_invites set revoked_at = now()
    where space_id = v_space and accepted_at is null and revoked_at is null;
  update public.watch_rooms set status = 'ended', playback_state = 'paused'
    where space_id = v_space and status = 'active';
  delete from public.space_members where space_id = v_space;
  update public.spaces set archived_at = now() where id = v_space;
end;
$$;

-- Also issues a fresh code while the creator is still alone.
create or replace function public.create_space_invite(
  p_space_name text default 'Our Space',
  p_expires_in_hours integer default 72
)
returns table (created_space_id uuid, invite_token text, invite_expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_space uuid;
  v_token text;
  v_expiry timestamptz;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if p_expires_in_hours is null or p_expires_in_hours not between 1 and 168 then
    raise exception 'Invite expiry must be between 1 and 168 hours';
  end if;

  select space_id into v_space from public.space_members where profile_id = v_uid;
  if v_space is not null then
    perform 1 from public.spaces where id = v_space for update;
    if (select count(*) from public.space_members where space_id = v_space) >= 2 then
      raise exception 'This account is already paired';
    end if;
    update public.space_invites set revoked_at = now()
      where space_id = v_space and accepted_at is null and revoked_at is null;
  else
    insert into public.spaces (name, created_by)
      values (coalesce(nullif(trim(p_space_name), ''), 'Our Space'), v_uid)
      returning id into v_space;
    insert into public.space_members (space_id, profile_id, member_role)
      values (v_space, v_uid, 'owner');
    insert into public.conversations (space_id, conversation_type)
      values (v_space, 'direct') on conflict do nothing;
  end if;

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  v_expiry := now() + make_interval(hours => p_expires_in_hours);
  insert into public.space_invites (space_id, invited_by, token_hash, expires_at)
    values (v_space, v_uid, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_expiry);
  return query select v_space, v_token, v_expiry;
end;
$$;

-- A partner who is alone in their own space can still accept.
create or replace function public.accept_space_invite(p_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.space_invites%rowtype;
  v_mine uuid;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if p_token is null or length(p_token) < 32 then raise exception 'Invalid invite token'; end if;

  select * into v_invite from public.space_invites
    where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found then raise exception 'Invite not found'; end if;

  perform 1 from public.spaces where id = v_invite.space_id for update;
  select * into v_invite from public.space_invites where id = v_invite.id for update;

  if v_invite.revoked_at is not null then raise exception 'Invite has been revoked'; end if;
  if v_invite.accepted_at is not null then raise exception 'Invite has already been used'; end if;
  if v_invite.expires_at <= now() then raise exception 'Invite has expired'; end if;

  select space_id into v_mine from public.space_members where profile_id = v_uid;
  if v_mine = v_invite.space_id then raise exception 'You cannot accept your own invite'; end if;
  if (select count(*) from public.space_members where space_id = v_invite.space_id) >= 2 then
    raise exception 'This space already has two members';
  end if;
  if v_mine is not null then
    perform 1 from public.spaces where id = v_mine for update;
    if (select count(*) from public.space_members where space_id = v_mine) >= 2 then
      raise exception 'This account is already paired';
    end if;
    perform public.leave_space();
  end if;

  insert into public.space_members (space_id, profile_id, member_role)
    values (v_invite.space_id, v_uid, 'member');
  update public.space_invites set accepted_by = v_uid, accepted_at = now() where id = v_invite.id;
  return v_invite.space_id;
end;
$$;

revoke all on function public.leave_space() from public, anon;
revoke all on function public.create_space_invite(text, integer) from public, anon;
revoke all on function public.accept_space_invite(text) from public, anon;
grant execute on function public.leave_space() to authenticated;
grant execute on function public.create_space_invite(text, integer) to authenticated;
grant execute on function public.accept_space_invite(text) to authenticated;

-- Messages: clients cannot set timestamps or forge system messages.
revoke insert, update on public.messages from anon, authenticated;
grant insert (id, conversation_id, sender_id, message_type, body, media_asset_id, reply_to_id)
  on public.messages to authenticated;
grant update (body, edited_at, deleted_at) on public.messages to authenticated;

drop policy if exists "messages_insert_self_member" on public.messages;
create policy "messages_insert_self_member" on public.messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and message_type <> 'system'
  and exists (select 1 from public.conversations c
              where c.id = conversation_id and public.is_space_member(c.space_id))
);

-- Private Realtime channel "space:<space_id>" for the two members only.
drop policy if exists "dio_realtime_receive" on realtime.messages;
create policy "dio_realtime_receive" on realtime.messages for select to authenticated
using ((select realtime.topic()) = 'space:' || (select public.my_space_id())::text);

drop policy if exists "dio_realtime_send" on realtime.messages;
create policy "dio_realtime_send" on realtime.messages for insert to authenticated
with check ((select realtime.topic()) = 'space:' || (select public.my_space_id())::text);

commit;
