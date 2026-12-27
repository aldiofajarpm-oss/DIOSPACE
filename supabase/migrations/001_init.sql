-- ============================================================
-- DIO SPACE — Supabase PostgreSQL Migration
-- Version: 1.0.0
-- Decisions:
--   Authentication: Google OAuth (configured in Supabase Dashboard)
--   Pairing: independent registration, then invite/code linking
--   Media: Supabase private storage + external media URLs
--
-- Run in Supabase SQL Editor as a single migration.
-- Review the deployment notes after this file before enabling users.
-- ============================================================

begin;

create extension if not exists pgcrypto with schema extensions;

-- ------------------------------------------------------------
-- 1. Shared helper: updated_at
-- ------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ------------------------------------------------------------
-- 2. Profiles
-- ------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  bio text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_length check (
    display_name is null or char_length(display_name) between 1 and 80
  )
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      split_part(coalesce(new.email, 'user'), '@', 1)
    ),
    coalesce(
      nullif(new.raw_user_meta_data ->> 'avatar_url', ''),
      nullif(new.raw_user_meta_data ->> 'picture', '')
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_dio on auth.users;
create trigger on_auth_user_created_dio
after insert on auth.users
for each row execute function public.handle_new_user();

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

-- Backfill profiles for users that existed before this migration.
insert into public.profiles (id, display_name, avatar_url)
select
  u.id,
  coalesce(
    nullif(u.raw_user_meta_data ->> 'full_name', ''),
    nullif(u.raw_user_meta_data ->> 'name', ''),
    split_part(coalesce(u.email, 'user'), '@', 1)
  ),
  coalesce(
    nullif(u.raw_user_meta_data ->> 'avatar_url', ''),
    nullif(u.raw_user_meta_data ->> 'picture', '')
  )
from auth.users u
on conflict (id) do nothing;

-- ------------------------------------------------------------
-- 3. Private couple spaces and independent-account invitations
-- ------------------------------------------------------------
create table if not exists public.spaces (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Our Space',
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint spaces_name_length check (char_length(name) between 1 and 80)
);

create table if not exists public.space_members (
  space_id uuid not null references public.spaces(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  member_role text not null default 'member'
    check (member_role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (space_id, profile_id),
  -- Product rule: one account can belong to only one couple space.
  unique (profile_id)
);

create index if not exists space_members_space_idx
  on public.space_members(space_id);

create table if not exists public.space_invites (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  accepted_by uuid references public.profiles(id) on delete set null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists space_invites_space_idx
  on public.space_invites(space_id);
create index if not exists space_invites_expiry_idx
  on public.space_invites(expires_at);

-- Security-definer helpers avoid recursive RLS policy evaluation.
create or replace function public.is_space_member(p_space_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.space_members sm
    where sm.space_id = p_space_id
      and sm.profile_id = (select auth.uid())
  );
$$;

create or replace function public.shares_space_with(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.space_members mine
    join public.space_members theirs
      on theirs.space_id = mine.space_id
    where mine.profile_id = (select auth.uid())
      and theirs.profile_id = p_profile_id
  );
$$;

create or replace function public.my_space_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select sm.space_id
  from public.space_members sm
  where sm.profile_id = (select auth.uid())
  limit 1;
$$;

-- Create a new private space and an invite for an independently registered partner.
-- The raw token is returned once; only its SHA-256 hash is stored.
create or replace function public.create_space_invite(
  p_space_name text default 'Our Space',
  p_expires_in_hours integer default 72
)
returns table (
  created_space_id uuid,
  invite_token text,
  invite_expires_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_space_id uuid;
  v_token text;
  v_expiry timestamptz;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if exists (
    select 1 from public.space_members
    where profile_id = v_uid
  ) then
    raise exception 'This account already belongs to a space';
  end if;

  if p_expires_in_hours is null or p_expires_in_hours < 1
     or p_expires_in_hours > 168 then
    raise exception 'Invite expiry must be between 1 and 168 hours';
  end if;

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  v_expiry := now() + make_interval(hours => p_expires_in_hours);

  insert into public.spaces (name, created_by)
  values (
    coalesce(nullif(trim(p_space_name), ''), 'Our Space'),
    v_uid
  )
  returning id into v_space_id;

  insert into public.space_members (space_id, profile_id, member_role)
  values (v_space_id, v_uid, 'owner');

  insert into public.space_invites (
    space_id, invited_by, token_hash, expires_at
  )
  values (
    v_space_id,
    v_uid,
    encode(extensions.digest(v_token, 'sha256'), 'hex'),
    v_expiry
  );

  insert into public.conversations (space_id, conversation_type)
  values (v_space_id, 'direct')
  on conflict do nothing;

  return query select v_space_id, v_token, v_expiry;
end;
$$;

-- Partner must have registered independently before accepting the invite.
create or replace function public.accept_space_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.space_invites%rowtype;
  v_member_count integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if p_token is null or length(p_token) < 32 then
    raise exception 'Invalid invite token';
  end if;

  if exists (
    select 1 from public.space_members
    where profile_id = v_uid
  ) then
    raise exception 'This account already belongs to a space';
  end if;

  select *
    into v_invite
  from public.space_invites
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  for update;

  if not found then
    raise exception 'Invite not found';
  end if;

  if v_invite.revoked_at is not null then
    raise exception 'Invite has been revoked';
  end if;

  if v_invite.accepted_at is not null then
    raise exception 'Invite has already been used';
  end if;

  if v_invite.expires_at <= now() then
    raise exception 'Invite has expired';
  end if;

  -- Serialize membership changes for this space, preventing a third member.
  perform 1 from public.spaces where id = v_invite.space_id for update;

  select count(*) into v_member_count
  from public.space_members
  where space_id = v_invite.space_id;

  if v_member_count >= 2 then
    raise exception 'This space already has two members';
  end if;

  insert into public.space_members (space_id, profile_id, member_role)
  values (v_invite.space_id, v_uid, 'member');

  update public.space_invites
  set accepted_by = v_uid, accepted_at = now()
  where id = v_invite.id;

  return v_invite.space_id;
end;
$$;

create or replace function public.revoke_space_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.space_invites
  set revoked_at = now()
  where id = p_invite_id
    and invited_by = (select auth.uid())
    and accepted_at is null
    and revoked_at is null;

  if not found then
    raise exception 'Invite not found or cannot be revoked';
  end if;
end;
$$;

drop trigger if exists spaces_set_updated_at on public.spaces;
create trigger spaces_set_updated_at
before update on public.spaces
for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 4. Conversations and messages
-- ------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  conversation_type text not null default 'direct'
    check (conversation_type in ('direct', 'watch_room')),
  created_at timestamptz not null default now()
);

create unique index if not exists conversations_direct_space_uidx
  on public.conversations(space_id)
  where conversation_type = 'direct';

create index if not exists conversations_space_idx
  on public.conversations(space_id, created_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  message_type text not null default 'text'
    check (message_type in ('text', 'image', 'voice', 'video', 'system')),
  body text,
  media_asset_id uuid,
  reply_to_id uuid references public.messages(id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  constraint messages_body_length check (
    body is null or char_length(body) <= 10000
  )
);

create index if not exists messages_conversation_created_idx
  on public.messages(conversation_id, created_at desc);
create index if not exists messages_sender_idx
  on public.messages(sender_id, created_at desc);

-- ------------------------------------------------------------
-- 5. Watch rooms and queue
-- ------------------------------------------------------------
create table if not exists public.watch_rooms (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  room_name text not null default 'Watch Together',
  source_type text not null default 'youtube'
    check (source_type in ('youtube', 'upload', 'external')),
  source_url text,
  media_asset_id uuid,
  playback_state text not null default 'paused'
    check (playback_state in ('playing', 'paused', 'buffering', 'ended')),
  current_time_seconds numeric(12,3) not null default 0
    check (current_time_seconds >= 0),
  duration_seconds numeric(12,3)
    check (duration_seconds is null or duration_seconds >= 0),
  playback_rate numeric(4,2) not null default 1.00
    check (playback_rate between 0.25 and 2.00),
  last_synced_at timestamptz not null default now(),
  status text not null default 'active'
    check (status in ('active', 'ended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists watch_rooms_space_status_idx
  on public.watch_rooms(space_id, status, created_at desc);

create table if not exists public.watch_queue (
  id uuid primary key default gen_random_uuid(),
  watch_room_id uuid not null references public.watch_rooms(id) on delete cascade,
  added_by uuid not null references public.profiles(id) on delete restrict,
  source_type text not null
    check (source_type in ('youtube', 'upload', 'external')),
  source_url text,
  media_asset_id uuid,
  title text not null,
  thumbnail_url text,
  duration_seconds numeric(12,3)
    check (duration_seconds is null or duration_seconds >= 0),
  position integer not null default 0,
  item_status text not null default 'queued'
    check (item_status in ('queued', 'playing', 'played', 'unavailable')),
  created_at timestamptz not null default now(),
  constraint watch_queue_title_length check (char_length(title) between 1 and 200)
);

create index if not exists watch_queue_room_position_idx
  on public.watch_queue(watch_room_id, position, created_at);

-- Update playback state through a membership-checked RPC.
create or replace function public.update_watch_state(
  p_watch_room_id uuid,
  p_playback_state text,
  p_current_time_seconds numeric,
  p_playback_rate numeric default 1.00
)
returns public.watch_rooms
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.watch_rooms%rowtype;
begin
  if not public.is_space_member((
    select wr.space_id from public.watch_rooms wr where wr.id = p_watch_room_id
  )) then
    raise exception 'Not authorized for this watch room';
  end if;

  if p_playback_state not in ('playing', 'paused', 'buffering', 'ended') then
    raise exception 'Invalid playback state';
  end if;

  if p_current_time_seconds is null or p_current_time_seconds < 0 then
    raise exception 'Invalid playback position';
  end if;

  if p_playback_rate is null or p_playback_rate < 0.25
     or p_playback_rate > 2.00 then
    raise exception 'Invalid playback rate';
  end if;

  update public.watch_rooms
  set playback_state = p_playback_state,
      current_time_seconds = p_current_time_seconds,
      playback_rate = p_playback_rate,
      last_synced_at = now(),
      updated_at = now()
  where id = p_watch_room_id
  returning * into v_room;

  if not found then
    raise exception 'Watch room not found';
  end if;

  return v_room;
end;
$$;

-- ------------------------------------------------------------
-- 6. Media assets and memories
-- ------------------------------------------------------------
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  storage_provider text not null
    check (storage_provider in ('supabase', 'external')),
  bucket_id text,
  object_path text,
  external_url text,
  original_filename text,
  content_type text,
  file_size_bytes bigint
    check (file_size_bytes is null or file_size_bytes >= 0),
  created_at timestamptz not null default now(),
  constraint media_asset_location_check check (
    (storage_provider = 'supabase'
      and bucket_id is not null
      and object_path is not null
      and external_url is null)
    or
    (storage_provider = 'external'
      and external_url is not null
      and object_path is null)
  )
);

create index if not exists media_assets_space_created_idx
  on public.media_assets(space_id, created_at desc);

alter table public.messages
  drop constraint if exists messages_media_asset_fk;
alter table public.messages
  add constraint messages_media_asset_fk
  foreign key (media_asset_id)
  references public.media_assets(id) on delete set null;

alter table public.watch_rooms
  drop constraint if exists watch_rooms_media_asset_fk;
alter table public.watch_rooms
  add constraint watch_rooms_media_asset_fk
  foreign key (media_asset_id)
  references public.media_assets(id) on delete set null;

alter table public.watch_queue
  drop constraint if exists watch_queue_media_asset_fk;
alter table public.watch_queue
  add constraint watch_queue_media_asset_fk
  foreign key (media_asset_id)
  references public.media_assets(id) on delete set null;

create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  media_asset_id uuid references public.media_assets(id) on delete set null,
  title text not null,
  description text,
  memory_date date not null default current_date,
  is_favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint memories_title_length check (char_length(title) between 1 and 160)
);

create index if not exists memories_space_date_idx
  on public.memories(space_id, memory_date desc);
create index if not exists memories_favorites_idx
  on public.memories(space_id, is_favorite)
  where is_favorite = true;

drop trigger if exists watch_rooms_set_updated_at on public.watch_rooms;
create trigger watch_rooms_set_updated_at
before update on public.watch_rooms
for each row execute function public.set_updated_at();

drop trigger if exists memories_set_updated_at on public.memories;
create trigger memories_set_updated_at
before update on public.memories
for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- 7. Enable RLS
-- ------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.space_invites enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.watch_rooms enable row level security;
alter table public.watch_queue enable row level security;
alter table public.media_assets enable row level security;
alter table public.memories enable row level security;

-- Profiles: self or partner in the same space.
drop policy if exists "profiles_select_self_or_partner" on public.profiles;
create policy "profiles_select_self_or_partner"
on public.profiles for select
to authenticated
using (id = (select auth.uid()) or public.shares_space_with(id));

drop policy if exists "profiles_update_self" on public.profiles;
create policy "profiles_update_self"
on public.profiles for update
to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- Spaces and membership are read-only to clients; membership changes go through RPCs.
drop policy if exists "spaces_select_member" on public.spaces;
create policy "spaces_select_member"
on public.spaces for select
to authenticated
using (public.is_space_member(id));

drop policy if exists "space_members_select_member" on public.space_members;
create policy "space_members_select_member"
on public.space_members for select
to authenticated
using (public.is_space_member(space_id));

drop policy if exists "space_invites_select_inviter" on public.space_invites;
create policy "space_invites_select_inviter"
on public.space_invites for select
to authenticated
using (invited_by = (select auth.uid()) and public.is_space_member(space_id));

-- Conversation membership is inherited from its space.
drop policy if exists "conversations_select_member" on public.conversations;
create policy "conversations_select_member"
on public.conversations for select
to authenticated
using (public.is_space_member(space_id));

-- Messages: members can read; only sender can insert/update their own message.
drop policy if exists "messages_select_member" on public.messages;
create policy "messages_select_member"
on public.messages for select
to authenticated
using (
  exists (
    select 1 from public.conversations c
    where c.id = conversation_id
      and public.is_space_member(c.space_id)
  )
);

drop policy if exists "messages_insert_self_member" on public.messages;
create policy "messages_insert_self_member"
on public.messages for insert
to authenticated
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_id
      and public.is_space_member(c.space_id)
  )
);

drop policy if exists "messages_update_sender" on public.messages;
create policy "messages_update_sender"
on public.messages for update
to authenticated
using (sender_id = (select auth.uid()))
with check (sender_id = (select auth.uid()));

-- Watch rooms and queue.
drop policy if exists "watch_rooms_select_member" on public.watch_rooms;
create policy "watch_rooms_select_member"
on public.watch_rooms for select
to authenticated
using (public.is_space_member(space_id));

drop policy if exists "watch_rooms_insert_member" on public.watch_rooms;
create policy "watch_rooms_insert_member"
on public.watch_rooms for insert
to authenticated
with check (
  created_by = (select auth.uid())
  and public.is_space_member(space_id)
);

drop policy if exists "watch_rooms_update_member" on public.watch_rooms;
create policy "watch_rooms_update_member"
on public.watch_rooms for update
to authenticated
using (public.is_space_member(space_id))
with check (public.is_space_member(space_id));

drop policy if exists "watch_queue_select_member" on public.watch_queue;
create policy "watch_queue_select_member"
on public.watch_queue for select
to authenticated
using (
  exists (
    select 1 from public.watch_rooms wr
    where wr.id = watch_room_id
      and public.is_space_member(wr.space_id)
  )
);

drop policy if exists "watch_queue_insert_member" on public.watch_queue;
create policy "watch_queue_insert_member"
on public.watch_queue for insert
to authenticated
with check (
  added_by = (select auth.uid())
  and exists (
    select 1 from public.watch_rooms wr
    where wr.id = watch_room_id
      and public.is_space_member(wr.space_id)
  )
);

drop policy if exists "watch_queue_update_member" on public.watch_queue;
create policy "watch_queue_update_member"
on public.watch_queue for update
to authenticated
using (
  exists (
    select 1 from public.watch_rooms wr
    where wr.id = watch_room_id
      and public.is_space_member(wr.space_id)
  )
)
with check (
  exists (
    select 1 from public.watch_rooms wr
    where wr.id = watch_room_id
      and public.is_space_member(wr.space_id)
  )
);

drop policy if exists "watch_queue_delete_member" on public.watch_queue;
create policy "watch_queue_delete_member"
on public.watch_queue for delete
to authenticated
using (
  exists (
    select 1 from public.watch_rooms wr
    where wr.id = watch_room_id
      and public.is_space_member(wr.space_id)
  )
);

-- Media assets: members can read; users can add only to their own space.
drop policy if exists "media_assets_select_member" on public.media_assets;
create policy "media_assets_select_member"
on public.media_assets for select
to authenticated
using (public.is_space_member(space_id));

drop policy if exists "media_assets_insert_self_member" on public.media_assets;
create policy "media_assets_insert_self_member"
on public.media_assets for insert
to authenticated
with check (
  uploaded_by = (select auth.uid())
  and public.is_space_member(space_id)
);

drop policy if exists "media_assets_delete_uploader" on public.media_assets;
create policy "media_assets_delete_uploader"
on public.media_assets for delete
to authenticated
using (
  uploaded_by = (select auth.uid())
  and public.is_space_member(space_id)
);

-- Memories: visible to both members; creator controls edits/deletion.
drop policy if exists "memories_select_member" on public.memories;
create policy "memories_select_member"
on public.memories for select
to authenticated
using (public.is_space_member(space_id));

drop policy if exists "memories_insert_self_member" on public.memories;
create policy "memories_insert_self_member"
on public.memories for insert
to authenticated
with check (
  created_by = (select auth.uid())
  and public.is_space_member(space_id)
);

drop policy if exists "memories_update_creator" on public.memories;
create policy "memories_update_creator"
on public.memories for update
to authenticated
using (
  created_by = (select auth.uid())
  and public.is_space_member(space_id)
)
with check (
  created_by = (select auth.uid())
  and public.is_space_member(space_id)
);

drop policy if exists "memories_delete_creator" on public.memories;
create policy "memories_delete_creator"
on public.memories for delete
to authenticated
using (
  created_by = (select auth.uid())
  and public.is_space_member(space_id)
);

-- ------------------------------------------------------------
-- 8. Storage bucket and object policies
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'dio-private-media',
  'dio-private-media',
  false,
  524288000,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'audio/mpeg', 'audio/mp4', 'audio/webm', 'audio/ogg',
    'video/mp4', 'video/webm', 'video/quicktime'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Object path convention:
-- <space_uuid>/<uploader_user_uuid>/<filename>
drop policy if exists "dio_storage_select_space_member" on storage.objects;
create policy "dio_storage_select_space_member"
on storage.objects for select
to authenticated
using (
  bucket_id = 'dio-private-media'
  and public.is_space_member((storage.foldername(name))[1]::uuid)
);

drop policy if exists "dio_storage_insert_own_space_folder" on storage.objects;
create policy "dio_storage_insert_own_space_folder"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'dio-private-media'
  and public.is_space_member((storage.foldername(name))[1]::uuid)
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

drop policy if exists "dio_storage_update_own_object" on storage.objects;
create policy "dio_storage_update_own_object"
on storage.objects for update
to authenticated
using (
  bucket_id = 'dio-private-media'
  and public.is_space_member((storage.foldername(name))[1]::uuid)
  and (storage.foldername(name))[2] = (select auth.uid())::text
)
with check (
  bucket_id = 'dio-private-media'
  and public.is_space_member((storage.foldername(name))[1]::uuid)
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

drop policy if exists "dio_storage_delete_own_object" on storage.objects;
create policy "dio_storage_delete_own_object"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'dio-private-media'
  and public.is_space_member((storage.foldername(name))[1]::uuid)
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

-- ------------------------------------------------------------
-- 9. Function permissions
-- ------------------------------------------------------------
revoke all on function public.is_space_member(uuid) from public;
revoke all on function public.shares_space_with(uuid) from public;
revoke all on function public.my_space_id() from public;
revoke all on function public.create_space_invite(text, integer) from public;
revoke all on function public.accept_space_invite(text) from public;
revoke all on function public.revoke_space_invite(uuid) from public;
revoke all on function public.update_watch_state(uuid, text, numeric, numeric) from public;

grant execute on function public.is_space_member(uuid) to authenticated;
grant execute on function public.shares_space_with(uuid) to authenticated;
grant execute on function public.my_space_id() to authenticated;
grant execute on function public.create_space_invite(text, integer) to authenticated;
grant execute on function public.accept_space_invite(text) to authenticated;
grant execute on function public.revoke_space_invite(uuid) to authenticated;
grant execute on function public.update_watch_state(uuid, text, numeric, numeric) to authenticated;

-- Restrict direct table privileges to the intended client operations.
grant select, update on public.profiles to authenticated;
grant select on public.spaces, public.space_members, public.space_invites,
  public.conversations to authenticated;
grant select, insert, update on public.messages to authenticated;
grant select, insert, update on public.watch_rooms to authenticated;
grant select, insert, update, delete on public.watch_queue to authenticated;
grant select, insert, delete on public.media_assets to authenticated;
grant select, insert, update, delete on public.memories to authenticated;

-- ------------------------------------------------------------
-- 10. Realtime publication
-- ------------------------------------------------------------
-- Realtime Broadcast is recommended for ephemeral typing/playback signaling.
-- These tables are added for Postgres Changes where useful.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public' and tablename = 'messages'
    ) then
      alter publication supabase_realtime add table public.messages;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public' and tablename = 'watch_rooms'
    ) then
      alter publication supabase_realtime add table public.watch_rooms;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public' and tablename = 'watch_queue'
    ) then
      alter publication supabase_realtime add table public.watch_queue;
    end if;
  end if;
end;
$$;

commit;

-- ============================================================
-- POST-MIGRATION NOTES
-- 1. Configure Google OAuth in Supabase Dashboard > Authentication > Providers.
-- 2. Set the Google Client ID/Secret and authorized redirect URL.
-- 3. Add your local and production URLs in Authentication > URL Configuration.
-- 4. Upload Supabase media to bucket "dio-private-media" using:
--      <space_id>/<auth.uid()>/<unique_filename>
-- 5. For external video sources, store provider='external' and external_url.
-- 6. Use signed URLs for private Supabase files; never make this bucket public.
-- 7. Configure STUN/TURN for WebRTC separately; SQL does not provide media relay.
-- 8. Do not expose the service_role key in browser code.
-- ============================================================
