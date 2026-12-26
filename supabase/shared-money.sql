-- ============================================
-- SHARED MONEY (safe to run more than once)
-- Run this whole file in the Supabase SQL Editor.
-- ============================================
-- Two people share one "space". Row level security is the only thing between one
-- household's money and everyone else's: every table is readable and writable by the
-- space's current members only, and joining or leaving goes through the functions below.
-- Amounts are whole numbers in poisha (1 taka = 100).

-- 1. Tables

create table if not exists public.finance_spaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(trim(name)) between 1 and 60),
  currency    text not null check (currency ~ '^[A-Z]{3}$'),
  created_at  timestamptz not null default now(),
  -- Bumped by a trigger on any change inside the space. Open apps listen to this one row
  -- over realtime and reload. Not the tables themselves: Supabase can't apply row level
  -- security to delete events, so every household would hear about everyone's deletes.
  changed_at  timestamptz not null default now()
);

-- People who leave keep their row (left_at set) so old records still show a name.
create table if not exists public.finance_members (
  space_id      uuid not null references public.finance_spaces(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  display_name  text not null check (char_length(trim(display_name)) between 1 and 40),
  joined_at     timestamptz not null default now(),
  left_at       timestamptz,
  primary key (space_id, user_id)
);
-- One current space per person
create unique index if not exists finance_members_one_space_idx
  on public.finance_members(user_id) where left_at is null;

create table if not exists public.finance_transactions (
  id            uuid primary key default gen_random_uuid(),
  space_id      uuid not null references public.finance_spaces(id) on delete cascade,
  kind          text not null check (kind in ('expense', 'income')),
  amount_minor  bigint not null check (amount_minor between 1 and 1000000000000),
  category      text check (char_length(category) between 1 and 40),
  note          text not null default '' check (char_length(note) <= 200),
  paid_by       uuid references auth.users(id) on delete set null, -- for income: who earned it
  occurred_on   date not null,
  created_at    timestamptz not null default now(),
  check ((kind = 'expense') = (category is not null))
);
create index if not exists finance_transactions_space_date_idx
  on public.finance_transactions(space_id, occurred_on desc);

-- One monthly limit per category
create table if not exists public.finance_budgets (
  space_id     uuid not null references public.finance_spaces(id) on delete cascade,
  category     text not null check (char_length(category) between 1 and 40),
  limit_minor  bigint not null check (limit_minor between 1 and 1000000000000),
  primary key (space_id, category)
);

create table if not exists public.finance_goals (
  id            uuid primary key default gen_random_uuid(),
  space_id      uuid not null references public.finance_spaces(id) on delete cascade,
  name          text not null check (char_length(trim(name)) between 1 and 60),
  target_minor  bigint not null check (target_minor between 1 and 1000000000000),
  target_date   date,
  created_at    timestamptz not null default now(),
  unique (id, space_id)
);
create index if not exists finance_goals_space_idx on public.finance_goals(space_id);

-- Money put towards a goal; negative when taken back out
create table if not exists public.finance_contributions (
  id            uuid primary key default gen_random_uuid(),
  space_id      uuid not null,
  goal_id       uuid not null,
  amount_minor  bigint not null
                check (amount_minor <> 0 and abs(amount_minor) <= 1000000000000),
  paid_by       uuid references auth.users(id) on delete set null,
  occurred_on   date not null,
  created_at    timestamptz not null default now(),
  -- Both columns together, so a contribution can't point at another space's goal
  foreign key (goal_id, space_id) references public.finance_goals(id, space_id) on delete cascade
);
create index if not exists finance_contributions_space_idx on public.finance_contributions(space_id);
create index if not exists finance_contributions_goal_idx on public.finance_contributions(goal_id);

-- Costs that come back every month. They only count as spending once marked as paid,
-- which adds a normal transaction (the amount can differ, e.g. a gas bill).
create table if not exists public.finance_recurring (
  id            uuid primary key default gen_random_uuid(),
  space_id      uuid not null references public.finance_spaces(id) on delete cascade,
  name          text not null check (char_length(trim(name)) between 1 and 60),
  category      text not null check (char_length(category) between 1 and 40),
  amount_minor  bigint not null check (amount_minor between 1 and 1000000000000),
  due_day       smallint not null check (due_day between 1 and 31), -- short months use their last day
  paid_by       uuid references auth.users(id) on delete set null,  -- who usually pays
  created_at    timestamptz not null default now()
);
create index if not exists finance_recurring_space_idx on public.finance_recurring(space_id);

-- Columns added after the first version; "create table if not exists" skips existing tables
alter table public.finance_goals add column if not exists kind text not null default 'other'
  check (char_length(kind) between 1 and 40);
alter table public.finance_transactions add column if not exists recurring_id uuid
  references public.finance_recurring(id) on delete set null;
-- The month a recurring payment is for, which can differ from the day it was paid
alter table public.finance_transactions add column if not exists recurring_month text
  check (recurring_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
-- Both people tapping "Mark paid" can't record the same bill twice
create unique index if not exists finance_transactions_recurring_once_idx
  on public.finance_transactions(space_id, recurring_id, recurring_month);

-- A fund without a target just collects money. months_of_budget makes the target follow the
-- monthly budget instead, e.g. 12 = a year of expenses.
alter table public.finance_goals alter column target_minor drop not null;
alter table public.finance_goals add column if not exists months_of_budget smallint
  check (months_of_budget between 1 and 60);
-- Set on expenses paid from a fund rather than the shared pot. Deleting the fund puts what
-- was left back in the pot, and what it paid for stays recorded.
alter table public.finance_transactions add column if not exists goal_id uuid
  references public.finance_goals(id) on delete set null;
create index if not exists finance_transactions_goal_idx
  on public.finance_transactions(goal_id) where goal_id is not null;

-- Changes to the app's built-in categories, plus the space's own ones. A removed category
-- keeps its row, so old expenses still show its name.
create table if not exists public.finance_categories (
  space_id    uuid not null references public.finance_spaces(id) on delete cascade,
  key         text not null check (char_length(key) between 1 and 40),
  name        text not null check (char_length(trim(name)) between 1 and 40),
  removed     boolean not null default false,
  created_at  timestamptz not null default now(),
  primary key (space_id, key)
);

-- Only a hash of the link's token is stored
create table if not exists public.finance_invites (
  token_hash  text primary key,
  space_id    uuid not null references public.finance_spaces(id) on delete cascade,
  invited_by  uuid not null references auth.users(id) on delete cascade,
  expires_at  timestamptz not null default now() + interval '7 days'
);

-- 2. Who can see what

-- security definer: reads finance_members without tripping that table's own policy
create or replace function public.is_finance_member(p_space uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.finance_members
    where space_id = p_space and user_id = auth.uid() and left_at is null
  );
$$;

-- "Paid by" may be anyone who is or was in the space (or empty, for a deleted account)
create or replace function public.is_finance_person(p_space uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user is null or exists (
    select 1 from public.finance_members where space_id = p_space and user_id = p_user
  );
$$;

alter table public.finance_spaces        enable row level security;
alter table public.finance_members       enable row level security;
alter table public.finance_transactions  enable row level security;
alter table public.finance_budgets       enable row level security;
alter table public.finance_goals         enable row level security;
alter table public.finance_contributions enable row level security;
alter table public.finance_recurring     enable row level security;
alter table public.finance_categories    enable row level security;
alter table public.finance_invites       enable row level security; -- no policies: functions only

drop policy if exists "Members read their space"       on public.finance_spaces;
drop policy if exists "Members read each other"        on public.finance_members;
drop policy if exists "Members manage transactions"    on public.finance_transactions;
drop policy if exists "Members manage budgets"         on public.finance_budgets;
drop policy if exists "Members manage goals"           on public.finance_goals;
drop policy if exists "Members manage contributions"   on public.finance_contributions;
drop policy if exists "Members manage recurring costs" on public.finance_recurring;
drop policy if exists "Members manage categories"      on public.finance_categories;

create policy "Members read their space" on public.finance_spaces
  for select to authenticated using (public.is_finance_member(id));
create policy "Members read each other" on public.finance_members
  for select to authenticated using (public.is_finance_member(space_id));
create policy "Members manage transactions" on public.finance_transactions
  for all to authenticated using (public.is_finance_member(space_id))
  with check (
    public.is_finance_member(space_id) and public.is_finance_person(space_id, paid_by)
    and (goal_id is null or exists (
      select 1 from public.finance_goals g where g.id = goal_id and g.space_id = finance_transactions.space_id
    ))
  );
create policy "Members manage budgets" on public.finance_budgets
  for all to authenticated using (public.is_finance_member(space_id))
  with check (public.is_finance_member(space_id));
create policy "Members manage goals" on public.finance_goals
  for all to authenticated using (public.is_finance_member(space_id))
  with check (public.is_finance_member(space_id));
create policy "Members manage contributions" on public.finance_contributions
  for all to authenticated using (public.is_finance_member(space_id))
  with check (public.is_finance_member(space_id) and public.is_finance_person(space_id, paid_by));
create policy "Members manage recurring costs" on public.finance_recurring
  for all to authenticated using (public.is_finance_member(space_id))
  with check (public.is_finance_member(space_id) and public.is_finance_person(space_id, paid_by));
create policy "Members manage categories" on public.finance_categories
  for all to authenticated using (public.is_finance_member(space_id))
  with check (public.is_finance_member(space_id));

-- 3. Live updates

create or replace function public.finance_touch_space()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.finance_spaces set changed_at = clock_timestamp()
  where id = case when tg_op = 'DELETE' then old.space_id else new.space_id end;
  return null;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['finance_members', 'finance_transactions', 'finance_budgets', 'finance_goals', 'finance_contributions', 'finance_recurring', 'finance_categories'] loop
    execute format('drop trigger if exists finance_touch on public.%I', t);
    execute format('create trigger finance_touch after insert or update or delete on public.%I
                    for each row execute function public.finance_touch_space()', t);
  end loop;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'finance_spaces'
  ) then
    alter publication supabase_realtime add table public.finance_spaces;
  end if;
end $$;

-- Everything ever put in, and spent from the pot. Not security definer, so row level
-- security limits it to the caller's own space.
create or replace function public.finance_totals()
returns table (put_in bigint, spent bigint)
language sql stable set search_path = '' as $$
  select coalesce(sum(amount_minor) filter (where kind = 'income'), 0)::bigint,
         coalesce(sum(amount_minor) filter (where kind = 'expense' and goal_id is null), 0)::bigint
  from public.finance_transactions;
$$;

-- 4. Creating, inviting, joining, leaving

create or replace function public.create_finance_space(p_name text, p_currency text, p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_space uuid;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  if exists (select 1 from public.finance_members where user_id = auth.uid() and left_at is null) then
    raise exception 'You already have a shared space.';
  end if;
  insert into public.finance_spaces (name, currency)
  values (trim(p_name), p_currency) returning id into v_space;
  insert into public.finance_members (space_id, user_id, display_name)
  values (v_space, auth.uid(), trim(p_display_name));
  return v_space;
end;
$$;

-- Returns the token for a new link. Any earlier unused link stops working.
create or replace function public.create_finance_invite()
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_space uuid;
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  select space_id into v_space from public.finance_members
  where user_id = auth.uid() and left_at is null;
  if v_space is null then raise exception 'You don''t have a shared space yet.'; end if;

  perform 1 from public.finance_spaces where id = v_space for update;
  if (select count(*) from public.finance_members where space_id = v_space and left_at is null) >= 2 then
    raise exception 'This space already has two people.';
  end if;

  delete from public.finance_invites where space_id = v_space;
  insert into public.finance_invites (token_hash, space_id, invited_by)
  values (encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), v_space, auth.uid());
  return v_token;
end;
$$;

-- What the invite page shows before the person logs in
create or replace function public.get_finance_invite(p_token text)
returns table (space_name text, inviter_name text)
language sql stable security definer set search_path = '' as $$
  select s.name, m.display_name
  from public.finance_invites i
  join public.finance_spaces s on s.id = i.space_id
  join public.finance_members m on m.space_id = i.space_id and m.user_id = i.invited_by and m.left_at is null
  where i.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and i.expires_at > now();
$$;

create or replace function public.accept_finance_invite(p_token text, p_display_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_hash text := encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  v_space uuid;
  v_mine uuid;
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;

  select space_id into v_space from public.finance_invites
  where token_hash = v_hash and expires_at > now();
  if v_space is null then raise exception 'This invite has expired or was already used.'; end if;

  select space_id into v_mine from public.finance_members
  where user_id = auth.uid() and left_at is null;
  if v_mine = v_space then raise exception 'You''re already in this space. Send the link to your partner.'; end if;
  if v_mine is not null then
    raise exception 'You already have a shared space. Leave it from the Money page first, then open this link again.';
  end if;

  -- Lock the space, then re-check: two people may open the same link at once
  perform 1 from public.finance_spaces where id = v_space for update;
  delete from public.finance_invites where token_hash = v_hash;
  if not found then raise exception 'This invite has expired or was already used.'; end if;
  if (select count(*) from public.finance_members where space_id = v_space and left_at is null) >= 2 then
    raise exception 'This space already has two people.';
  end if;

  insert into public.finance_members (space_id, user_id, display_name)
  values (v_space, auth.uid(), trim(p_display_name))
  on conflict (space_id, user_id)
  do update set left_at = null, joined_at = now(), display_name = excluded.display_name;
end;
$$;

-- The other person keeps everything. If nobody is left, the space is deleted.
create or replace function public.leave_finance_space()
returns void language plpgsql security definer set search_path = '' as $$
declare v_space uuid;
begin
  select space_id into v_space from public.finance_members
  where user_id = auth.uid() and left_at is null;
  if v_space is null then return; end if;

  perform 1 from public.finance_spaces where id = v_space for update;
  update public.finance_members set left_at = now() where space_id = v_space and user_id = auth.uid();
  delete from public.finance_invites where space_id = v_space;
  if not exists (select 1 from public.finance_members where space_id = v_space and left_at is null) then
    delete from public.finance_spaces where id = v_space;
  end if;
end;
$$;

-- 5. Permissions. Supabase grants new tables and functions to everyone by default.

revoke all on public.finance_spaces, public.finance_members, public.finance_transactions,
  public.finance_budgets, public.finance_goals, public.finance_contributions,
  public.finance_recurring, public.finance_categories, public.finance_invites from anon, authenticated;
grant select on public.finance_spaces, public.finance_members to authenticated;
grant select, insert, update, delete on public.finance_transactions, public.finance_budgets,
  public.finance_goals, public.finance_contributions, public.finance_recurring,
  public.finance_categories to authenticated;

revoke execute on function
  public.is_finance_member(uuid), public.is_finance_person(uuid, uuid), public.finance_touch_space(),
  public.create_finance_space(text, text, text), public.create_finance_invite(),
  public.get_finance_invite(text), public.accept_finance_invite(text, text),
  public.leave_finance_space(), public.finance_totals()
from public, anon, authenticated;
grant execute on function
  public.is_finance_member(uuid), public.is_finance_person(uuid, uuid),
  public.create_finance_space(text, text, text), public.create_finance_invite(),
  public.accept_finance_invite(text, text), public.leave_finance_space(),
  public.finance_totals()
to authenticated;
grant execute on function public.get_finance_invite(text) to anon, authenticated;
