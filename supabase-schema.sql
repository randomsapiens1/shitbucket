-- ============================================
-- SHITBUCKET DATABASE SCHEMA (IDEMPOTENT UPDATE)
-- Run this in Supabase SQL Editor
-- ============================================

-- 1. Ideas table
create table if not exists public.ideas (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  thought text default '',
  thoughts jsonb default '[]'::jsonb,
  tags jsonb default '[]'::jsonb,
  links jsonb default '[]'::jsonb,
  fields jsonb default '[]'::jsonb,
  tasks jsonb default '[]'::jsonb,
  topic text default 'General',
  pinned boolean default false,
  expires_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  template_data jsonb default '{}'::jsonb
);

-- Backfill for existing databases (create table above only runs on fresh installs)
alter table public.ideas add column if not exists template_data jsonb default '{}'::jsonb;

-- 2. Clean up old sharing table (removed in favor of collaborator-only sharing)
drop table if exists public.shared_links cascade;

-- 3. Row Level Security
alter table public.ideas enable row level security;

-- Ideas: Owner policies
do $$ begin
  drop policy if exists "Users can read own ideas" on public.ideas;
  drop policy if exists "Users can insert own ideas" on public.ideas;
  drop policy if exists "Users can update own ideas" on public.ideas;
  drop policy if exists "Users can delete own ideas" on public.ideas;
end $$;

create policy "Users can read own ideas" on public.ideas for select using (auth.uid() = user_id);
create policy "Users can insert own ideas" on public.ideas for insert with check (auth.uid() = user_id);
create policy "Users can update own ideas" on public.ideas for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete own ideas" on public.ideas for delete using (auth.uid() = user_id);

-- 4. Indexes
create index if not exists ideas_user_id_idx on public.ideas(user_id);
create index if not exists ideas_updated_at_idx on public.ideas(updated_at desc);

-- 5. Auto-update updated_at
create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'ideas_updated_at') then
    create trigger ideas_updated_at
      before update on public.ideas
      for each row execute function update_updated_at();
  end if;
end $$;

-- ============================================
-- COLLABORATIVE EDITING
-- ============================================

-- 6. Accepted collaborators
create table if not exists public.idea_collaborators (
  id uuid default gen_random_uuid() primary key,
  idea_id uuid references public.ideas(id) on delete cascade not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  user_email text not null,
  invited_by uuid references auth.users(id) not null,
  created_at timestamptz default now(),
  unique(idea_id, user_id)
);

-- 7. Pending invite links
create table if not exists public.collab_invites (
  id uuid default gen_random_uuid() primary key,
  idea_id uuid references public.ideas(id) on delete cascade not null,
  idea_title text not null,
  inviter_email text not null,
  inviter_id uuid references auth.users(id) on delete cascade not null,
  token text unique not null,
  accepted_at timestamptz,
  created_at timestamptz default now()
);

-- RLS on collaboration tables
alter table public.idea_collaborators enable row level security;
alter table public.collab_invites enable row level security;

-- Policies for collaborators
do $$ begin
  drop policy if exists "Idea owner and collaborator can read collaborators" on public.idea_collaborators;
  drop policy if exists "Idea owner can delete collaborators" on public.idea_collaborators;
  drop policy if exists "Inviter can manage own invites" on public.collab_invites;
  drop policy if exists "Anyone can read collab invites" on public.collab_invites;
  drop policy if exists "Collaborators can read shared ideas" on public.ideas;
  drop policy if exists "Collaborators can update shared ideas" on public.ideas;
end $$;

create policy "Idea owner and collaborator can read collaborators"
  on public.idea_collaborators for select
  using (user_id = auth.uid() or invited_by = auth.uid());

create policy "Idea owner can delete collaborators"
  on public.idea_collaborators for delete
  using (idea_id in (select id from public.ideas where user_id = auth.uid()));

-- CRITICAL SECURITY FIX: Only the actual owner of an idea can create an invite for it.
create policy "Inviter can manage own invites"
  on public.collab_invites for all
  using (
    inviter_id = auth.uid() 
    and idea_id in (select id from public.ideas where user_id = auth.uid())
  );

-- RPC: securely fetch invite details without a public select policy
create or replace function get_invite_by_token(p_token text)
returns table (
  idea_id uuid,
  idea_title text,
  inviter_email text,
  accepted_at timestamptz,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  select ci.idea_id, ci.idea_title, ci.inviter_email, ci.accepted_at, ci.created_at
  from public.collab_invites ci
  where ci.token = p_token;
end;
$$;

create policy "Collaborators can read shared ideas"
  on public.ideas for select
  using (id in (select idea_id from public.idea_collaborators where user_id = auth.uid()));

create policy "Collaborators can update shared ideas"
  on public.ideas for update
  using (id in (select idea_id from public.idea_collaborators where user_id = auth.uid()));

-- Realtime payloads
alter table public.ideas replica identity full;

-- Indexes for collaboration
create index if not exists idea_collaborators_user_id_idx on public.idea_collaborators(user_id);
create index if not exists idea_collaborators_idea_id_idx on public.idea_collaborators(idea_id);
create index if not exists collab_invites_token_idx on public.collab_invites(token);

-- RPC: securely accept an invite
create or replace function accept_collab_invite(p_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.collab_invites;
  v_user_email text;
  v_already_collab boolean;
begin
  -- Idempotent: if already a collaborator on the idea tied to this token, succeed silently
  select exists(
    select 1 from public.idea_collaborators ic
    join public.collab_invites ci on ci.idea_id = ic.idea_id
    where ci.token = p_token and ic.user_id = auth.uid()
  ) into v_already_collab;

  if v_already_collab then
    return;
  end if;

  -- Validate token (unused only)
  select * into v_invite
  from public.collab_invites
  where token = p_token and accepted_at is null;

  if not found then
    raise exception 'this invite link has already been used or is invalid';
  end if;

  -- Fetch the accepting user's email from auth
  select email into v_user_email
  from auth.users
  where id = auth.uid();

  insert into public.idea_collaborators (idea_id, user_id, user_email, invited_by)
  values (v_invite.idea_id, auth.uid(), v_user_email, v_invite.inviter_id)
  on conflict (idea_id, user_id) do nothing;

  update public.collab_invites
  set accepted_at = now()
  where id = v_invite.id;
end;
$$;

-- ============================================
-- WEARABLE DEVICE SYNC (Mi Band and other future wearables)
-- ============================================

create extension if not exists pgcrypto;

-- 8. Paired external devices (band/watch apps) authorized to push workout sets
create table if not exists public.device_tokens (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  token_hash text unique not null,
  token_prefix text not null,
  device_name text not null,
  platform text,
  created_at timestamptz default now(),
  last_seen_at timestamptz,
  revoked_at timestamptz
);

alter table public.device_tokens enable row level security;

do $$ begin
  drop policy if exists "Users can read own device tokens" on public.device_tokens;
  drop policy if exists "Users can insert own device tokens" on public.device_tokens;
  drop policy if exists "Users can update own device tokens" on public.device_tokens;
  drop policy if exists "Users can delete own device tokens" on public.device_tokens;
end $$;

-- No select policy exposes token_hash for reading in bulk by design beyond the owner;
-- token validation itself happens server-side via the service role, not this policy.
create policy "Users can read own device tokens" on public.device_tokens for select using (auth.uid() = user_id);
create policy "Users can insert own device tokens" on public.device_tokens for insert with check (auth.uid() = user_id);
create policy "Users can update own device tokens" on public.device_tokens for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete own device tokens" on public.device_tokens for delete using (auth.uid() = user_id);

create index if not exists device_tokens_token_hash_idx on public.device_tokens(token_hash);
create index if not exists device_tokens_user_id_idx on public.device_tokens(user_id);

-- RPC: generate a device pairing token for the calling user. Only the hash is stored;
-- the plaintext is returned once and cannot be recovered later.
create or replace function create_device_token(p_device_name text, p_platform text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plaintext text;
  v_hash text;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  if p_device_name is null or length(trim(p_device_name)) = 0 then
    raise exception 'device_name is required';
  end if;

  v_plaintext := 'sbd_' || encode(gen_random_bytes(24), 'hex');
  v_hash := encode(digest(v_plaintext, 'sha256'), 'hex');

  insert into public.device_tokens (user_id, token_hash, token_prefix, device_name, platform)
  values (auth.uid(), v_hash, left(v_plaintext, 12), trim(p_device_name), p_platform);

  return v_plaintext;
end;
$$;

-- RPC: atomically append a workout entry into the caller-resolved user's workout idea.
-- p_user_id is trusted input from the caller (the service-role API route, after it has
-- already validated a device token) rather than auth.uid(), since this is invoked by a
-- headless device sync, not a logged-in browser session.
create or replace function append_workout_entry(p_user_id uuid, p_date_key text, p_entry jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_idea_id uuid;
  v_existing jsonb;
  v_entry_id text;
  v_duplicate boolean;
begin
  if p_date_key !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'invalid date_key';
  end if;

  v_entry_id := p_entry ->> 'id';
  if v_entry_id is null or length(v_entry_id) = 0 then
    raise exception 'entry.id is required';
  end if;

  select id into v_idea_id
  from public.ideas
  where user_id = p_user_id and lower(topic) = 'workout'
  limit 1;

  if v_idea_id is null then
    insert into public.ideas (user_id, title, topic, template_data)
    values (p_user_id, 'Workout', 'workout', '{}'::jsonb)
    returning id into v_idea_id;
  end if;

  select coalesce(template_data -> p_date_key, '[]'::jsonb) into v_existing
  from public.ideas
  where id = v_idea_id
  for update;

  v_duplicate := exists (
    select 1 from jsonb_array_elements(v_existing) e where e ->> 'id' = v_entry_id
  );

  if v_duplicate then
    return jsonb_build_object('ok', true, 'idea_id', v_idea_id, 'date_key', p_date_key, 'duplicate', true);
  end if;

  update public.ideas
  set template_data = jsonb_set(
    coalesce(template_data, '{}'::jsonb),
    array[p_date_key],
    v_existing || jsonb_build_array(p_entry),
    true
  )
  where id = v_idea_id;

  return jsonb_build_object('ok', true, 'idea_id', v_idea_id, 'date_key', p_date_key, 'duplicate', false);
end;
$$;

-- CRITICAL SECURITY FIX: unlike the token-scoped RPCs above (which self-scope via
-- auth.uid()), this function trusts an explicit p_user_id argument. Postgres grants
-- EXECUTE on new functions to PUBLIC by default, which would let any authenticated (or
-- anon) browser client call this directly with an arbitrary victim's user_id. Only the
-- service-role API route (which has already validated a device token) may call it.
revoke execute on function append_workout_entry(uuid, text, jsonb) from public;
revoke execute on function append_workout_entry(uuid, text, jsonb) from anon;
revoke execute on function append_workout_entry(uuid, text, jsonb) from authenticated;
grant execute on function append_workout_entry(uuid, text, jsonb) to service_role;

-- ── Push notifications (period reminders) ───────────────────────────────────
-- One row per browser/device push subscription. Written via /api/push/subscribe
-- (service role, after verifying the user's session); users can read/delete their own.
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  timezone    text not null default 'UTC',
  created_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
create policy "Users can read own push subscriptions" on public.push_subscriptions for select using (auth.uid() = user_id);
create policy "Users can delete own push subscriptions" on public.push_subscriptions for delete using (auth.uid() = user_id);

-- Which reminders went out, so a re-run of the hourly job never sends the same one twice.
-- Server-only (no policies): written by the scheduled job with the service role.
create table if not exists public.period_reminders_sent (
  user_id      uuid not null references auth.users(id) on delete cascade,
  target_date  date not null,
  kind         text not null,
  sent_at      timestamptz not null default now(),
  primary key (user_id, target_date, kind)
);
alter table public.period_reminders_sent enable row level security;

-- Shared money (the Money tab) lives in its own file: supabase/shared-money.sql
