-- ═══════════════════════════════════════════════════════════════════════
-- PAISAFOLIO, Supabase schema
-- Run the whole file in the Supabase SQL Editor. Idempotent: safe to re-run.
--
--   • RLS on every table: rows are visible/writable only where auth.uid() = user_id.
--   • (user_id, id) primary keys: ids are generated client-side.
--   • Checks reject bad values; NULL is allowed because the app sends partial objects.
--   • Soft delete on user lists, recoverable for 30 days.
--   • Every table carries the owner's username (copied by trigger, §11).
-- ═══════════════════════════════════════════════════════════════════════


-- ─────────────────────────────────────────────────────────────────────────
-- STEP 0 (OPTIONAL), COMPLETE RESET
-- Uncomment this block any time you want to wipe ALL app data and rebuild
-- from scratch on this same project. Does NOT touch auth.users (your
-- Supabase login accounts stay intact), only the app's own tables.
--
-- drop view  if exists public.public_profiles cascade;
-- drop table if exists public.portfolio_shares cascade;
-- drop table if exists public.friendships cascade;
-- drop table if exists public.habits cascade;
-- drop table if exists public.spends cascade;
-- drop table if exists public.networth_history cascade;
-- drop table if exists public.settings cascade;
-- drop table if exists public.transactions cascade;
-- drop table if exists public.recurring cascade;
-- drop table if exists public.goals cascade;
-- drop table if exists public.debts cascade;
-- drop table if exists public.assets cascade;
-- drop table if exists public.profiles cascade;
-- drop function if exists public.handle_new_user() cascade;
-- drop function if exists public.touch_updated_at() cascade;
-- drop function if exists public.stamp_username() cascade;
-- drop function if exists public.sync_username_everywhere() cascade;
-- drop function if exists public.shared_with_me(uuid, text) cascade;
-- ─────────────────────────────────────────────────────────────────────────

-- Removes the admin table/function from older versions of this schema.
drop table if exists public.admins cascade;
drop function if exists public.is_admin() cascade;

-- ─────────────────────────────────────────────────────────────────────────
-- MIGRATION, upgrade any pre-existing id-only primary keys to
-- (user_id, id). Harmless no-op if the tables don't exist yet or already
-- have the composite key.
-- ─────────────────────────────────────────────────────────────────────────
do $$
declare
  t text;
begin
  foreach t in array array['assets','debts','goals','recurring','transactions'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I drop constraint if exists %I', t, t || '_pkey');
      if not exists (
        select 1 from pg_constraint
        where conrelid = ('public.' || t)::regclass and contype = 'p'
      ) then
        execute format('alter table public.%I add primary key (user_id, id)', t);
      end if;
    end if;
  end loop;
end $$;

-- ───────────────────────────────────────────────────────────────────────
-- MIGRATION: older projects have check (type in ('owed','lent')) on debts;
-- `create table if not exists` will not update it, and "I owe" debts fail to sync.
-- ───────────────────────────────────────────────────────────────────────
do $$
begin
  if to_regclass('public.debts') is not null then
    alter table public.debts drop constraint if exists debts_type_check;
    alter table public.debts
      add constraint debts_type_check
      check (type is null or type in ('owed','iowe','lent'));
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────────────────
-- SHARED TRIGGER FUNCTIONS (created once, attached to every table below)
-- ─────────────────────────────────────────────────────────────────────────

-- Keeps `updated_at` accurate on every update, on every table that has it.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Auto-create a profile + default settings row whenever someone signs up,
-- so the app never has to special-case "first login, no row yet".
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, email, full_name)
  values (new.id, new.email, left(new.raw_user_meta_data->>'full_name', 80))
  on conflict (user_id) do nothing;

  insert into public.settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ═══════════════════════════════════════════════════════════════════════
-- 1. PROFILES, name, email, account details (1 row per user)
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text,
  full_name  text,
  avatar_url text,
  currency   text not null default 'NPR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using ((select auth.uid()) = user_id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete using ((select auth.uid()) = user_id);

drop trigger if exists trg_touch_profiles on public.profiles;
create trigger trg_touch_profiles before update on public.profiles
  for each row execute function public.touch_updated_at();


-- ═══════════════════════════════════════════════════════════════════════
-- 2. ASSETS
-- Category-specific fields live in `data` as the app shapes them; queryable
-- fields are real columns.
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.assets (
  id          text not null,
  user_id     uuid not null references auth.users(id) on delete cascade,
  category    text not null,
  name        text,
  qty         numeric check (qty is null or qty >= 0),
  buy_price   numeric check (buy_price is null or buy_price >= 0),
  value       numeric check (value is null or value >= 0),
  data        jsonb not null default '{}',
  deleted_at  timestamptz,                 -- soft delete, see note at top of file
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists assets_user_id_idx on public.assets(user_id) where deleted_at is null;
create index if not exists assets_category_idx on public.assets(category);

alter table public.assets enable row level security;

drop policy if exists "assets_select_own" on public.assets;
create policy "assets_select_own" on public.assets
  for select using ((select auth.uid()) = user_id);

drop policy if exists "assets_insert_own" on public.assets;
create policy "assets_insert_own" on public.assets
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "assets_update_own" on public.assets;
create policy "assets_update_own" on public.assets
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "assets_delete_own" on public.assets;
create policy "assets_delete_own" on public.assets
  for delete using ((select auth.uid()) = user_id);

drop trigger if exists trg_touch_assets on public.assets;
create trigger trg_touch_assets before update on public.assets
  for each row execute function public.touch_updated_at();


-- ═══════════════════════════════════════════════════════════════════════
-- 3. DEBTS, money owed / lent
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.debts (
  id          text not null,
  user_id     uuid not null references auth.users(id) on delete cascade,
  -- 'iowe' is what the app writes for money I owe; 'lent' stays valid for old rows.
  type        text check (type is null or type in ('owed','iowe','lent')),
  name        text,
  amount      numeric check (amount is null or amount >= 0),
  data        jsonb not null default '{}',
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists debts_user_id_idx on public.debts(user_id) where deleted_at is null;

alter table public.debts enable row level security;

drop policy if exists "debts_select_own" on public.debts;
create policy "debts_select_own" on public.debts
  for select using ((select auth.uid()) = user_id);

drop policy if exists "debts_insert_own" on public.debts;
create policy "debts_insert_own" on public.debts
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "debts_update_own" on public.debts;
create policy "debts_update_own" on public.debts
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "debts_delete_own" on public.debts;
create policy "debts_delete_own" on public.debts
  for delete using ((select auth.uid()) = user_id);

drop trigger if exists trg_touch_debts on public.debts;
create trigger trg_touch_debts before update on public.debts
  for each row execute function public.touch_updated_at();


-- ═══════════════════════════════════════════════════════════════════════
-- 4. GOALS, savings goals
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.goals (
  id          text not null,
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text,
  target      numeric check (target is null or target >= 0),
  saved       numeric check (saved is null or saved >= 0),
  data        jsonb not null default '{}',
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists goals_user_id_idx on public.goals(user_id) where deleted_at is null;

alter table public.goals enable row level security;

drop policy if exists "goals_select_own" on public.goals;
create policy "goals_select_own" on public.goals
  for select using ((select auth.uid()) = user_id);

drop policy if exists "goals_insert_own" on public.goals;
create policy "goals_insert_own" on public.goals
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "goals_update_own" on public.goals;
create policy "goals_update_own" on public.goals
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "goals_delete_own" on public.goals;
create policy "goals_delete_own" on public.goals
  for delete using ((select auth.uid()) = user_id);

drop trigger if exists trg_touch_goals on public.goals;
create trigger trg_touch_goals before update on public.goals
  for each row execute function public.touch_updated_at();


-- ═══════════════════════════════════════════════════════════════════════
-- 5. RECURRING, recurring investments
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.recurring (
  id          text not null,
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text,
  amount      numeric check (amount is null or amount >= 0),
  data        jsonb not null default '{}',
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists recurring_user_id_idx on public.recurring(user_id) where deleted_at is null;

alter table public.recurring enable row level security;

drop policy if exists "recurring_select_own" on public.recurring;
create policy "recurring_select_own" on public.recurring
  for select using ((select auth.uid()) = user_id);

drop policy if exists "recurring_insert_own" on public.recurring;
create policy "recurring_insert_own" on public.recurring
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "recurring_update_own" on public.recurring;
create policy "recurring_update_own" on public.recurring
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "recurring_delete_own" on public.recurring;
create policy "recurring_delete_own" on public.recurring
  for delete using ((select auth.uid()) = user_id);

drop trigger if exists trg_touch_recurring on public.recurring;
create trigger trg_touch_recurring before update on public.recurring
  for each row execute function public.touch_updated_at();


-- ═══════════════════════════════════════════════════════════════════════
-- 6. TRANSACTIONS, full transaction history
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.transactions (
  id          text not null,
  user_id     uuid not null references auth.users(id) on delete cascade,
  type        text,
  amount      numeric,
  data        jsonb not null default '{}',
  occurred_at timestamptz,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists transactions_user_id_idx on public.transactions(user_id) where deleted_at is null;
create index if not exists transactions_occurred_at_idx on public.transactions(occurred_at);

alter table public.transactions enable row level security;

drop policy if exists "transactions_select_own" on public.transactions;
create policy "transactions_select_own" on public.transactions
  for select using ((select auth.uid()) = user_id);

drop policy if exists "transactions_insert_own" on public.transactions;
create policy "transactions_insert_own" on public.transactions
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "transactions_update_own" on public.transactions;
create policy "transactions_update_own" on public.transactions
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "transactions_delete_own" on public.transactions;
create policy "transactions_delete_own" on public.transactions
  for delete using ((select auth.uid()) = user_id);


-- ═══════════════════════════════════════════════════════════════════════
-- 7. SETTINGS, currency, theme, preferences (1 row per user)
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.settings (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  currency    text not null default 'NPR',
  theme       text not null default 'dark' check (theme in ('dark','light','auto')),
  data        jsonb not null default '{}',
  updated_at  timestamptz not null default now()
);

alter table public.settings enable row level security;

drop policy if exists "settings_select_own" on public.settings;
create policy "settings_select_own" on public.settings
  for select using ((select auth.uid()) = user_id);

drop policy if exists "settings_insert_own" on public.settings;
create policy "settings_insert_own" on public.settings
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "settings_update_own" on public.settings;
create policy "settings_update_own" on public.settings
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "settings_delete_own" on public.settings;
create policy "settings_delete_own" on public.settings
  for delete using ((select auth.uid()) = user_id);

drop trigger if exists trg_touch_settings on public.settings;
create trigger trg_touch_settings before update on public.settings
  for each row execute function public.touch_updated_at();


-- ═══════════════════════════════════════════════════════════════════════
-- 8. NETWORTH_HISTORY, one row per user per day
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.networth_history (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  snapshot_date date not null default current_date check (snapshot_date <= current_date + 1),
  net_worth     numeric not null,
  total_assets  numeric,
  total_debts   numeric,
  data          jsonb not null default '{}',
  created_at    timestamptz not null default now(),
  unique (user_id, snapshot_date)
);

create index if not exists networth_history_user_id_idx on public.networth_history(user_id);
create index if not exists networth_history_date_idx on public.networth_history(snapshot_date);

alter table public.networth_history enable row level security;

drop policy if exists "networth_select_own" on public.networth_history;
create policy "networth_select_own" on public.networth_history
  for select using ((select auth.uid()) = user_id);

drop policy if exists "networth_insert_own" on public.networth_history;
create policy "networth_insert_own" on public.networth_history
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "networth_update_own" on public.networth_history;
create policy "networth_update_own" on public.networth_history
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "networth_delete_own" on public.networth_history;
create policy "networth_delete_own" on public.networth_history
  for delete using ((select auth.uid()) = user_id);


-- ═══════════════════════════════════════════════════════════════════════
-- 9. HOUSEKEEPING: purge soft-deleted rows after 30 days
-- Call public.purge_old_deleted() from a scheduled job if you want it automatic.
-- ═══════════════════════════════════════════════════════════════════════
create or replace function public.purge_old_deleted()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.assets where deleted_at is not null and deleted_at < now() - interval '30 days';
  delete from public.debts where deleted_at is not null and deleted_at < now() - interval '30 days';
  delete from public.goals where deleted_at is not null and deleted_at < now() - interval '30 days';
  delete from public.recurring where deleted_at is not null and deleted_at < now() - interval '30 days';
  delete from public.transactions where deleted_at is not null and deleted_at < now() - interval '30 days';
end;
$$;

-- security definer bypasses RLS, and new functions are executable by PUBLIC by
-- default. Only service_role may call it.
revoke all on function public.purge_old_deleted() from public;
revoke all on function public.purge_old_deleted() from anon;
revoke all on function public.purge_old_deleted() from authenticated;
grant execute on function public.purge_old_deleted() to service_role;

-- Same reasoning for the signup trigger helper: it's security definer and
-- writes to profiles/settings. Nothing should be able to call it directly, -- it only ever needs to run as a trigger, which doesn't require EXECUTE.
revoke all on function public.handle_new_user() from public;
revoke all on function public.handle_new_user() from anon;
revoke all on function public.handle_new_user() from authenticated;

-- ═══════════════════════════════════════════════════════════════════════
-- DONE (part one).
-- ═══════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════
-- PART TWO
--   10. usernames, fonts and base currency on profiles
--   11. owner username on every table
--   12. spends
--   13. habits
--   14. friends and sharing
--   15. table comments
--   16. roles and AI providers
--   17. valuation recipes (background snapshots)
-- ═══════════════════════════════════════════════════════════════════════


-- ═══════════════════════════════════════════════════════════════════════
-- 10. PROFILES, EXTENDED
-- `username`: lowercase, 3-24 of [a-z0-9_], unique. Shown to other users.
-- ═══════════════════════════════════════════════════════════════════════
alter table public.profiles add column if not exists username      text;
alter table public.profiles add column if not exists fonts         jsonb not null default '{}';
alter table public.profiles add column if not exists base_currency text not null default 'NPR';

do $$
begin
  alter table public.profiles drop constraint if exists profiles_username_format;
  alter table public.profiles
    add constraint profiles_username_format
    check (username is null or username ~ '^[a-z0-9_]{3,24}$');
end $$;

create unique index if not exists profiles_username_key on public.profiles(username)
  where username is not null;


-- ═══════════════════════════════════════════════════════════════════════
-- 11. USERNAME ON EVERY TABLE
-- A trigger copies profiles.username onto each row so the table editor is
-- readable. profiles.username is the source; renaming rewrites the copies.
-- ═══════════════════════════════════════════════════════════════════════
do $$
declare t text;
begin
  foreach t in array array['assets','debts','goals','recurring','transactions','settings','networth_history'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I add column if not exists username text', t);
    end if;
  end loop;
end $$;

-- Fills username from profiles whenever a row is written.
create or replace function public.stamp_username()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select p.username into new.username from public.profiles p where p.user_id = new.user_id;
  return new;
end;
$$;
revoke all on function public.stamp_username() from public, anon, authenticated;

-- Rewrites the copies when someone picks or changes their username.
create or replace function public.sync_username_everywhere()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.username is distinct from old.username then
    update public.assets            set username = new.username where user_id = new.user_id;
    update public.debts             set username = new.username where user_id = new.user_id;
    update public.goals             set username = new.username where user_id = new.user_id;
    update public.recurring         set username = new.username where user_id = new.user_id;
    update public.transactions      set username = new.username where user_id = new.user_id;
    update public.settings          set username = new.username where user_id = new.user_id;
    update public.networth_history  set username = new.username where user_id = new.user_id;
    update public.spends            set username = new.username where user_id = new.user_id;
    update public.habits            set username = new.username where user_id = new.user_id;
  end if;
  return new;
end;
$$;
revoke all on function public.sync_username_everywhere() from public, anon, authenticated;


-- ═══════════════════════════════════════════════════════════════════════
-- 12. SPENDS, everyday spending and income (formerly transactions type='spend')
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.spends (
  id          text not null,
  user_id     uuid not null references auth.users(id) on delete cascade,
  username    text,
  kind        text check (kind is null or kind in ('expense','income')),
  category    text,
  amount      numeric check (amount is null or amount >= 0),
  note        text,
  account_id  text,                        -- the liquidity asset it moved through, if any
  occurred_at timestamptz,
  data        jsonb not null default '{}',
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists spends_user_id_idx on public.spends(user_id) where deleted_at is null;
create index if not exists spends_occurred_at_idx on public.spends(occurred_at);

alter table public.spends enable row level security;

drop policy if exists "spends_select_own" on public.spends;
create policy "spends_select_own" on public.spends
  for select using ((select auth.uid()) = user_id);

drop policy if exists "spends_insert_own" on public.spends;
create policy "spends_insert_own" on public.spends
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "spends_update_own" on public.spends;
create policy "spends_update_own" on public.spends
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "spends_delete_own" on public.spends;
create policy "spends_delete_own" on public.spends
  for delete using ((select auth.uid()) = user_id);

drop trigger if exists trg_touch_spends on public.spends;
create trigger trg_touch_spends before update on public.spends
  for each row execute function public.touch_updated_at();


-- ═══════════════════════════════════════════════════════════════════════
-- 13. HABITS
-- Daily ticks stay one JSON object per habit ({"2026-09-03": true}).
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.habits (
  id          text not null,
  user_id     uuid not null references auth.users(id) on delete cascade,
  username    text,
  name        text,
  icon        text,
  color       text,
  sort_order  integer not null default 0,
  log         jsonb not null default '{}',   -- { "YYYY-MM-DD": true }
  data        jsonb not null default '{}',
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists habits_user_id_idx on public.habits(user_id) where deleted_at is null;

alter table public.habits enable row level security;

drop policy if exists "habits_select_own" on public.habits;
create policy "habits_select_own" on public.habits
  for select using ((select auth.uid()) = user_id);

drop policy if exists "habits_insert_own" on public.habits;
create policy "habits_insert_own" on public.habits
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "habits_update_own" on public.habits;
create policy "habits_update_own" on public.habits
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "habits_delete_own" on public.habits;
create policy "habits_delete_own" on public.habits
  for delete using ((select auth.uid()) = user_id);

drop trigger if exists trg_touch_habits on public.habits;
create trigger trg_touch_habits before update on public.habits
  for each row execute function public.touch_updated_at();


-- ═══════════════════════════════════════════════════════════════════════
-- 14. FRIENDS AND SHARING
-- friendships: one row per direction; both must say accepted.
-- portfolio_shares: explicit, read-only, revocable grants by scope. Nothing is
-- shared by default.
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.friendships (
  user_id     uuid not null references auth.users(id) on delete cascade,
  friend_id   uuid not null references auth.users(id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending','accepted','blocked')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

create index if not exists friendships_friend_idx on public.friendships(friend_id);

alter table public.friendships enable row level security;

-- You can see a friendship row if you are either side of it, but you may
-- only create or change your own side. Accepting is your own row's job.
drop policy if exists "friendships_select_either" on public.friendships;
create policy "friendships_select_either" on public.friendships
  for select using ((select auth.uid()) = user_id or (select auth.uid()) = friend_id);

drop policy if exists "friendships_insert_own" on public.friendships;
create policy "friendships_insert_own" on public.friendships
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "friendships_update_own" on public.friendships;
create policy "friendships_update_own" on public.friendships
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "friendships_delete_own" on public.friendships;
create policy "friendships_delete_own" on public.friendships
  for delete using ((select auth.uid()) = user_id);

drop trigger if exists trg_touch_friendships on public.friendships;
create trigger trg_touch_friendships before update on public.friendships
  for each row execute function public.touch_updated_at();


create table if not exists public.portfolio_shares (
  owner_id    uuid not null references auth.users(id) on delete cascade,
  viewer_id   uuid not null references auth.users(id) on delete cascade,
  -- What the viewer may read. Kept as an array so it is obvious in the table
  -- editor exactly what a share exposes.
  scopes      text[] not null default array['networth']::text[],
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (owner_id, viewer_id),
  check (owner_id <> viewer_id),
  check (scopes <@ array['networth','assets','goals','habits','spends','debts']::text[])
);

create index if not exists portfolio_shares_viewer_idx on public.portfolio_shares(viewer_id);

alter table public.portfolio_shares enable row level security;

-- Only the owner writes a share. Both sides can see that it exists, because
-- a viewer needs to know what they have been given.
drop policy if exists "shares_select_either" on public.portfolio_shares;
create policy "shares_select_either" on public.portfolio_shares
  for select using ((select auth.uid()) = owner_id or (select auth.uid()) = viewer_id);

drop policy if exists "shares_insert_own" on public.portfolio_shares;
create policy "shares_insert_own" on public.portfolio_shares
  for insert with check ((select auth.uid()) = owner_id);

drop policy if exists "shares_update_own" on public.portfolio_shares;
create policy "shares_update_own" on public.portfolio_shares
  for update using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

drop policy if exists "shares_delete_own" on public.portfolio_shares;
create policy "shares_delete_own" on public.portfolio_shares
  for delete using ((select auth.uid()) = owner_id);

drop trigger if exists trg_touch_shares on public.portfolio_shares;
create trigger trg_touch_shares before update on public.portfolio_shares
  for each row execute function public.touch_updated_at();


-- Is `owner` sharing `scope` with the caller? Both friendship rows must be accepted.
create or replace function public.shared_with_me(owner uuid, scope text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.portfolio_shares s
    join public.friendships f1 on f1.user_id = s.owner_id  and f1.friend_id = s.viewer_id and f1.status = 'accepted'
    join public.friendships f2 on f2.user_id = s.viewer_id and f2.friend_id = s.owner_id  and f2.status = 'accepted'
    where s.owner_id = owner
      and s.viewer_id = auth.uid()
      and scope = any (s.scopes)
  );
$$;
revoke all on function public.shared_with_me(uuid, text) from public, anon;
grant execute on function public.shared_with_me(uuid, text) to authenticated;

-- The owner's base currency, only for someone allowed to see their figure.
create or replace function public.shared_currency(owner uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.base_currency
  from public.profiles p
  where p.user_id = owner
    and public.shared_with_me(owner, 'networth');
$$;
revoke all on function public.shared_currency(uuid) from public, anon;
grant execute on function public.shared_currency(uuid) to authenticated;

-- Extra SELECT policies for viewers. No write policy mentions a viewer.
drop policy if exists "assets_select_shared" on public.assets;
create policy "assets_select_shared" on public.assets
  for select using (public.shared_with_me(user_id, 'assets'));

drop policy if exists "goals_select_shared" on public.goals;
create policy "goals_select_shared" on public.goals
  for select using (public.shared_with_me(user_id, 'goals'));

drop policy if exists "debts_select_shared" on public.debts;
create policy "debts_select_shared" on public.debts
  for select using (public.shared_with_me(user_id, 'debts'));

drop policy if exists "habits_select_shared" on public.habits;
create policy "habits_select_shared" on public.habits
  for select using (public.shared_with_me(user_id, 'habits'));

drop policy if exists "spends_select_shared" on public.spends;
create policy "spends_select_shared" on public.spends
  for select using (public.shared_with_me(user_id, 'spends'));

drop policy if exists "networth_select_shared" on public.networth_history;
create policy "networth_select_shared" on public.networth_history
  for select using (public.shared_with_me(user_id, 'networth'));

-- Handle and display name only (never email), for yourself, anyone you connected with and
-- anyone who asked you (even without a username). Strangers are found by exact handle only.
create or replace view public.public_profiles
with (security_invoker = off) as
  select p.user_id, p.username, p.full_name, p.avatar_url
  from public.profiles p
  where (p.username is not null
    and (p.user_id = auth.uid()
      or exists (select 1 from public.friendships f where f.user_id = auth.uid() and f.friend_id = p.user_id)))
    or exists (select 1 from public.friendships f where f.friend_id = auth.uid() and f.user_id = p.user_id);

revoke all on public.public_profiles from public, anon;
grant select on public.public_profiles to authenticated;

-- Exact-handle lookup, so nobody can list the whole user base.
create or replace function public.find_profile(handle text)
returns table (user_id uuid, username text, full_name text, avatar_url text)
language sql
stable
security definer
set search_path = public
as $$
  select p.user_id, p.username, p.full_name, p.avatar_url
  from public.profiles p
  where auth.uid() is not null
    and p.username = lower(trim(handle))
  limit 1;
$$;
revoke all on function public.find_profile(text) from public, anon;
grant execute on function public.find_profile(text) to authenticated;


-- ═══════════════════════════════════════════════════════════════════════
-- 11b. ATTACH THE USERNAME TRIGGERS (all tables now exist)
-- ═══════════════════════════════════════════════════════════════════════
do $$
declare t text;
begin
  foreach t in array array['assets','debts','goals','recurring','transactions',
                           'settings','networth_history','spends','habits'] loop
    execute format('drop trigger if exists trg_stamp_username on public.%I', t);
    execute format('create trigger trg_stamp_username before insert or update of user_id on public.%I
                    for each row execute function public.stamp_username()', t);
  end loop;
end $$;

drop trigger if exists trg_sync_username on public.profiles;
create trigger trg_sync_username after update of username on public.profiles
  for each row execute function public.sync_username_everywhere();

-- Backfill, for every row written before any of this existed.
do $$
declare t text;
begin
  foreach t in array array['assets','debts','goals','recurring','transactions',
                           'settings','networth_history','spends','habits'] loop
    execute format('update public.%I x set username = p.username
                    from public.profiles p
                    where p.user_id = x.user_id and x.username is distinct from p.username', t);
  end loop;
end $$;


-- ═══════════════════════════════════════════════════════════════════════
-- 9b. HOUSEKEEPING, EXTENDED, the two new tables soft-delete too
-- ═══════════════════════════════════════════════════════════════════════
create or replace function public.purge_old_deleted()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.assets       where deleted_at is not null and deleted_at < now() - interval '30 days';
  delete from public.debts        where deleted_at is not null and deleted_at < now() - interval '30 days';
  delete from public.goals        where deleted_at is not null and deleted_at < now() - interval '30 days';
  delete from public.recurring    where deleted_at is not null and deleted_at < now() - interval '30 days';
  delete from public.transactions where deleted_at is not null and deleted_at < now() - interval '30 days';
  delete from public.spends       where deleted_at is not null and deleted_at < now() - interval '30 days';
  delete from public.habits       where deleted_at is not null and deleted_at < now() - interval '30 days';
end;
$$;
revoke all on function public.purge_old_deleted() from public, anon, authenticated;
grant execute on function public.purge_old_deleted() to service_role;


-- ═══════════════════════════════════════════════════════════════════════
-- 15. TABLE COMMENTS, so the table editor explains each table
-- ═══════════════════════════════════════════════════════════════════════
comment on table public.profiles         is 'One row per person: handle, name, and the preferences that describe the account rather than a device.';
comment on table public.assets           is 'Everything owned: crypto, stocks, commodities, property, bank balances and cash.';
comment on table public.debts            is 'Money lent out and money owed, with their payment history.';
comment on table public.goals            is 'Savings goals and what has been put towards them.';
comment on table public.recurring        is 'Recurring investments, and when each is next due.';
comment on table public.transactions     is 'The investment ledger: every buy, sell, deposit and income event against an asset.';
comment on table public.spends           is 'Everyday spending and income. Separate from transactions, which is the investment ledger.';
comment on table public.habits           is 'Habit tracker. The daily ticks live in log as {"YYYY-MM-DD": true}.';
comment on table public.settings         is 'Preferences that follow the account across devices. Device-only settings stay on the device.';
comment on table public.networth_history is 'One net worth snapshot per person per day.';
comment on table public.friendships      is 'One row per direction. A friendship is two accepted rows; on its own it grants no access to anything.';
comment on table public.portfolio_shares is 'An explicit, revocable, read-only grant: this owner lets this viewer read these scopes.';

comment on column public.profiles.username      is 'Lowercase handle, 3-24 chars of a-z 0-9 _. Unique. This is what friends are found by.';
comment on column public.profiles.fonts         is 'Chosen typefaces, so the app looks the same on a new device.';
comment on column public.profiles.base_currency is 'The currency every stored amount is denominated in. Changing it in the app converts the data.';
comment on column public.assets.data            is 'The whole asset object as the app shapes it. The columns beside it are copies, for querying and sorting.';
comment on column public.assets.username        is 'Copy of profiles.username, maintained by trigger, so this table is readable without a join. Never the source of truth.';
comment on column public.spends.account_id      is 'The liquidity asset the money moved through, when one was chosen.';
comment on column public.habits.log             is 'Daily ticks: {"YYYY-MM-DD": true}. One object per habit rather than a row per day.';
comment on column public.portfolio_shares.scopes is 'Any of networth, assets, goals, habits, spends, debts. Empty array shares nothing.';

-- ═══════════════════════════════════════════════════════════════════════
-- 16. ROLES
-- profiles.role is left from the removed admin page; no client policy may UPDATE it.
-- Folio now uses each user's own AI key, kept on their device, so the old
-- ai_providers table (which held server-side keys) is dropped.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.profiles
  add column if not exists role text not null default 'user';

do $$ begin
  alter table public.profiles
    add constraint profiles_role_check check (role in ('user','admin'));
exception when duplicate_object then null; end $$;

-- profiles_update_own lets a user write any column of their own row, so the role is
-- guarded here: requests made with a user's token cannot set or change it.
create or replace function public.guard_profile_role()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.role := 'user';
    elsif new.role is distinct from old.role then
      new.role := old.role;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_profile_role on public.profiles;
create trigger trg_guard_profile_role before insert or update on public.profiles
  for each row execute function public.guard_profile_role();

-- Other users see these fields, so keep them to sane sizes and shapes. NOT VALID:
-- enforced on every new write without failing on rows that already exist.
do $$ begin
  alter table public.profiles add constraint profiles_full_name_len
    check (full_name is null or char_length(full_name) <= 80) not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_avatar_url_shape
    check (avatar_url is null or (char_length(avatar_url) <= 2048 and avatar_url ~ '^https://')) not valid;
exception when duplicate_object then null; end $$;

drop table if exists public.ai_providers cascade;


-- ═══════════════════════════════════════════════════════════════════════
-- 17. VALUATION RECIPES, so snapshots continue while the app is closed
-- Written on every sync: per holding, the feed price used (p) and its value then
-- (v), plus `fixed` for everything unpriced. api/snapshot.js scales each leg by
-- newPrice / p. No names, notes or transactions.
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.valuation_recipes (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  base_ccy    text not null default 'NPR',
  net_worth   numeric not null default 0,
  fixed       numeric not null default 0,
  legs        jsonb not null default '[]',
  captured_at timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Minutes the user's clock is ahead of UTC, so readings land on their local day.
alter table public.valuation_recipes add column if not exists tz_offset smallint;

alter table public.valuation_recipes enable row level security;

drop policy if exists "recipes_select_own" on public.valuation_recipes;
create policy "recipes_select_own" on public.valuation_recipes
  for select using ((select auth.uid()) = user_id);

drop policy if exists "recipes_insert_own" on public.valuation_recipes;
create policy "recipes_insert_own" on public.valuation_recipes
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "recipes_update_own" on public.valuation_recipes;
create policy "recipes_update_own" on public.valuation_recipes
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "recipes_delete_own" on public.valuation_recipes;
create policy "recipes_delete_own" on public.valuation_recipes
  for delete using ((select auth.uid()) = user_id);

drop trigger if exists trg_touch_valuation_recipes on public.valuation_recipes;
create trigger trg_touch_valuation_recipes before update on public.valuation_recipes
  for each row execute function public.touch_updated_at();

-- The job skips recipes older than its cut-off; this index keeps that cheap.
create index if not exists valuation_recipes_captured_idx
  on public.valuation_recipes(captured_at);

-- The job writes today's row (per-holding values and two-hourly readings), which
-- the app's normal pull already reads.


-- ═══════════════════════════════════════════════════════════════════════
-- 18. THE SCHEDULE: see setup-snapshot.sql (kept separate so re-running this
-- file never re-points a live schedule).
-- ═══════════════════════════════════════════════════════════════════════


-- ═══════════════════════════════════════════════════════════════════════
-- 19. TABLE ACCESS. Projects created with "Grant API access to new tables
-- automatically" off start with no table grants, so grant them here. Signed-in
-- users get row access (RLS still limits them to their own rows); the anon role
-- gets none; the service role (server jobs) gets everything.
-- ═══════════════════════════════════════════════════════════════════════
do $$
declare t text;
begin
  foreach t in array array['profiles','assets','debts','goals','recurring','transactions',
    'settings','networth_history','spends','habits','friendships','portfolio_shares','valuation_recipes']
  loop
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant usage on all sequences in schema public to authenticated, service_role;
-- Supabase's "enable RLS automatically" option adds this helper; nobody needs to call it.
do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke all on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;


-- ═══════════════════════════════════════════════════════════════════════
-- 20. ADMIN, ANNOUNCEMENTS AND PUSH DEVICES
-- Admins are profiles.role = 'admin' (section 16; only the service role can set it).
-- Every admin action goes through /api/admin, which checks the caller's role with the
-- service role. Clients can read active announcements and manage their own devices.
-- ═══════════════════════════════════════════════════════════════════════

create table if not exists public.announcements (
  id          bigint generated always as identity primary key,
  title       text not null check (char_length(title) between 1 and 80),
  body        text not null default '' check (char_length(body) <= 500),
  active      boolean not null default true,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists announcements_created_by_idx on public.announcements(created_by);
alter table public.announcements enable row level security;
drop policy if exists announcements_read on public.announcements;
create policy announcements_read on public.announcements
  for select to authenticated using (active);
revoke all on public.announcements from anon, authenticated;
grant select on public.announcements to authenticated;
grant all on public.announcements to service_role;

-- One row per device that allowed notifications. prefs: which kinds it wants.
create table if not exists public.push_devices (
  token       text primary key check (char_length(token) between 20 and 4096),
  user_id     uuid not null references auth.users(id) on delete cascade,
  platform    text not null check (platform in ('web','android')),
  prefs       jsonb not null default '{}'::jsonb,
  tz_offset   int not null default 345 check (tz_offset between -720 and 840),
  updated_at  timestamptz not null default now()
);
alter table public.push_devices add column if not exists app_version text check (app_version is null or char_length(app_version) <= 20);
create index if not exists push_devices_user on public.push_devices(user_id);
alter table public.push_devices enable row level security;
drop policy if exists push_devices_own on public.push_devices;
create policy push_devices_own on public.push_devices
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.push_devices from anon;
grant select, insert, update, delete on public.push_devices to authenticated;
grant all on public.push_devices to service_role;

-- Messages waiting for the Android app, which collects them in the background
-- (api/push.js GET with X-Device). Server only; rows older than 3 days are pruned.
create table if not exists public.push_inbox (
  id      bigserial primary key,
  token   text not null references public.push_devices(token) on delete cascade,
  title   text not null,
  body    text not null default '',
  url     text not null default '/',
  tag     text not null default '',
  at      timestamptz not null default now()
);
create index if not exists push_inbox_token on public.push_inbox(token, id);
alter table public.push_inbox enable row level security;
revoke all on public.push_inbox from anon, authenticated;
grant all on public.push_inbox to service_role;

-- Per-user record counts and last activity, for the admin list. Service role only.
create or replace function public.admin_user_counts()
returns table(user_id uuid, assets int, tx int, spends int, debts int, devices int, last_write timestamptz)
language sql stable security definer set search_path = public as $$
  select u.id,
    (select count(*)::int from assets a where a.user_id = u.id),
    (select count(*)::int from transactions t where t.user_id = u.id),
    (select count(*)::int from spends s where s.user_id = u.id),
    (select count(*)::int from debts d where d.user_id = u.id),
    (select count(*)::int from push_devices p where p.user_id = u.id),
    (select max(x.updated_at) from settings x where x.user_id = u.id)
  from auth.users u;
$$;
revoke all on function public.admin_user_counts() from public, anon, authenticated;
grant execute on function public.admin_user_counts() to service_role;

-- What /api/notify already sent (or, for goals, the last milestone seen), so nothing
-- repeats. Server only.
create table if not exists public.notify_log (
  user_id  uuid not null references auth.users(id) on delete cascade,
  key      text not null,
  val      int not null default 0,
  at       timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.notify_log enable row level security;
revoke all on public.notify_log from anon, authenticated;
grant all on public.notify_log to service_role;

-- ═══════════════════════════════════════════════════════════════════════
-- DONE (part two). Every table is RLS-locked to auth.uid(). Other users can only
-- SELECT through an accepted friendship plus a share. The snapshot job uses the
-- service role, reads no names or notes, and needs CRON_SECRET.
-- ═══════════════════════════════════════════════════════════════════════

-- Folio conversations, synced across devices. One row per chat; deleted chats stay as
-- stubs (deleted_at) so other devices drop them too.
create table if not exists public.ai_chats (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 64),
  title text not null default '' check (char_length(title) <= 200),
  pinned boolean not null default false,
  data jsonb not null default '{}'::jsonb check (octet_length(data::text) <= 1500000),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);
create index if not exists ai_chats_user_updated on public.ai_chats(user_id, updated_at desc);
alter table public.ai_chats enable row level security;
drop policy if exists ai_chats_own on public.ai_chats;
create policy ai_chats_own on public.ai_chats
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.ai_chats from anon;
grant select, insert, update, delete on public.ai_chats to authenticated;

-- Optional encrypted backup of AI keys. The app locks the keys with a passphrase before
-- upload, so this column only ever holds ciphertext.
create table if not exists public.ai_vault (
  user_id uuid primary key references auth.users(id) on delete cascade,
  blob text not null check (char_length(blob) <= 20000),
  updated_at timestamptz not null default now()
);
alter table public.ai_vault enable row level security;
drop policy if exists ai_vault_own on public.ai_vault;
create policy ai_vault_own on public.ai_vault
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.ai_vault from anon;
grant select, insert, update, delete on public.ai_vault to authenticated;

-- SITE LOOK: every look the admin published; the newest row is live. Server only.
create table if not exists public.site_look (
  id bigint generated always as identity primary key,
  look jsonb not null default '{}'::jsonb,
  note text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint site_look_size check (pg_column_size(look) < 65536)
);
alter table public.site_look enable row level security;
revoke all on public.site_look from anon, authenticated;
create index if not exists site_look_created_by_idx on public.site_look (created_by);
-- This project gives the server no rights on a new table by itself.
grant select, insert on public.site_look to service_role;

-- FOLIO'S BUILT-IN AI. Keys the admin adds in the app, tried in order. `secret` is locked by
-- the server (AES-256-GCM) before it gets here. All three tables are for the server only.
create table if not exists public.ai_keys (
  id bigint generated always as identity primary key,
  provider text not null check (char_length(provider) <= 40),
  name text not null default '' check (char_length(name) <= 30),
  model text not null check (char_length(model) between 1 and 160),
  secret text not null check (char_length(secret) <= 1200),
  tail text not null default '' check (char_length(tail) <= 4),
  position integer not null default 0,
  active boolean not null default true,
  uses bigint not null default 0,
  fails integer not null default 0,
  last_ok timestamptz,
  last_error text not null default '',
  last_error_at timestamptz,
  rest_until timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.ai_settings (
  id boolean primary key default true check (id),
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 16384),
  updated_at timestamptz not null default now()
);
-- Questions per person per day; `who` is an account id, a hashed address, or 'all'.
create table if not exists public.ai_usage (
  day date not null,
  who text not null check (char_length(who) <= 80),
  n integer not null default 0,
  primary key (day, who)
);
alter table public.ai_keys enable row level security;
alter table public.ai_settings enable row level security;
alter table public.ai_usage enable row level security;
revoke all on public.ai_keys, public.ai_settings, public.ai_usage from anon, authenticated;
grant select, insert, update, delete on public.ai_keys, public.ai_settings, public.ai_usage to service_role;

-- Takes one question from today's allowance: 'ok', or who has run out ('you' or 'all').
create or replace function public.ai_take(p_who text, p_max integer, p_all integer) returns text
language plpgsql set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Kathmandu')::date;
begin
  delete from public.ai_usage where day < d - 60;
  if coalesce((select n from public.ai_usage where day = d and who = 'all'), 0) >= p_all then return 'all'; end if;
  insert into public.ai_usage as u (day, who, n) select d, p_who, 1 where p_max > 0
    on conflict (day, who) do update set n = u.n + 1 where u.n < p_max;
  if not found then return 'you'; end if;
  insert into public.ai_usage as u (day, who, n) values (d, 'all', 1) on conflict (day, who) do update set n = u.n + 1;
  return 'ok';
end $$;
-- A question nobody could answer does not count.
create or replace function public.ai_give_back(p_who text) returns void
language sql set search_path = '' as $$
  update public.ai_usage set n = greatest(n - 1, 0)
  where day = (now() at time zone 'Asia/Kathmandu')::date and who in (p_who, 'all');
$$;
-- How a key did. Each failure in a row doubles its rest, up to six hours.
create or replace function public.ai_key_result(p_id bigint, p_ok boolean, p_error text default '', p_rest integer default 0) returns void
language sql set search_path = '' as $$
  update public.ai_keys set
    uses = uses + p_ok::int,
    last_ok = case when p_ok then now() else last_ok end,
    fails = case when p_ok then 0 when p_rest > 0 then least(fails + 1, 12) else fails end,
    last_error = case when p_ok then '' else left(p_error, 200) end,
    last_error_at = case when p_ok then null else now() end,
    rest_until = case when p_ok then null when p_rest > 0 then now() + make_interval(secs => least(p_rest * power(2, least(fails, 10)), 21600)) else rest_until end
  where id = p_id;
$$;
revoke execute on function public.ai_take(text, integer, integer), public.ai_give_back(text), public.ai_key_result(bigint, boolean, text, integer) from public, anon, authenticated;
grant execute on function public.ai_take(text, integer, integer), public.ai_give_back(text), public.ai_key_result(bigint, boolean, text, integer) to service_role;

-- Things only the server may read, locked before they get here: the GitHub token that lets
-- an admin go back to an earlier version (api/versions.js).
create table if not exists public.site_secrets (
  name text primary key check (char_length(name) <= 40),
  secret text not null check (char_length(secret) <= 2000),
  updated_at timestamptz not null default now()
);
alter table public.site_secrets enable row level security;
revoke all on public.site_secrets from anon, authenticated;
grant select, insert, update, delete on public.site_secrets to service_role;

-- Whether the caller has a password. One added to a Google account leaves no 'email' identity,
-- so the app cannot tell on its own.
create or replace function public.has_password() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select coalesce(u.encrypted_password, '') <> '' from auth.users u where u.id = auth.uid()), false)
$$;
revoke all on function public.has_password() from public, anon;
grant execute on function public.has_password() to authenticated;

-- ═══════════════════════════════════════════════════════════════════════
-- LIVE UPDATES. A change sends a small "look again" signal over Supabase Realtime, never the
-- data itself: the app then reads through the same rules as always. Nobody but the database
-- can send one, and a signal that fails never stops a save.
--   user:<id>   that person's own devices
--   site        everyone: a new look or announcement
-- ═══════════════════════════════════════════════════════════════════════
create or replace function public.live_poke(topic text, body jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(body || jsonb_build_object('by', coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-client-info', '')), 'change', topic, true);
exception when others then null;
end $$;

-- Rows of one person: every table the app syncs.
create or replace function public.live_rows() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.live_poke('user:' || u.user_id, '{"k":"data"}') from (select distinct user_id from changed) u;
  return null;
end $$;
-- Rows between two people: requests and what is shared.
create or replace function public.live_pairs() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'friendships' then
    perform public.live_poke('user:' || u.id, '{"k":"circle"}') from (select user_id as id from changed union select friend_id from changed) u;
  else
    perform public.live_poke('user:' || u.id, '{"k":"circle"}') from (select owner_id as id from changed union select viewer_id from changed) u;
  end if;
  return null;
end $$;
create or replace function public.live_site() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.live_poke('site', jsonb_build_object('k', tg_argv[0]));
  return null;
end $$;
revoke all on function public.live_poke(text, jsonb), public.live_rows(), public.live_pairs(), public.live_site() from public, anon, authenticated;

do $$
declare t text; f text;
begin
  foreach t in array array['assets','debts','goals','recurring','transactions','spends','settings','friendships','portfolio_shares'] loop
    f := case when t in ('friendships','portfolio_shares') then 'live_pairs' else 'live_rows' end;
    execute format('drop trigger if exists live_ins on public.%I', t);
    execute format('drop trigger if exists live_upd on public.%I', t);
    execute format('drop trigger if exists live_del on public.%I', t);
    execute format('create trigger live_ins after insert on public.%I referencing new table as changed for each statement execute function public.%I()', t, f);
    execute format('create trigger live_upd after update on public.%I referencing new table as changed for each statement execute function public.%I()', t, f);
    execute format('create trigger live_del after delete on public.%I referencing old table as changed for each statement execute function public.%I()', t, f);
  end loop;
end $$;
drop trigger if exists live_look on public.site_look;
create trigger live_look after insert on public.site_look for each statement execute function public.live_site('look');
drop trigger if exists live_post on public.announcements;
create trigger live_post after insert or update or delete on public.announcements for each statement execute function public.live_site('post');

drop policy if exists live_own on realtime.messages;
create policy live_own on realtime.messages for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) = 'user:' || (select auth.uid())::text);
drop policy if exists live_site on realtime.messages;
create policy live_site on realtime.messages for select to anon, authenticated
  using (extension = 'broadcast' and (select realtime.topic()) = 'site');

-- ═══════════════════════════════════════════════════════════════════════
-- SHARED DEBTS. One record two people agree on. It is written only through the functions
-- below: one side asks, the other answers, and each app copies agreed entries into that
-- person's own debts. Accounts and everything else stay private to each of them.
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.shared_debts (
  id          uuid primary key default gen_random_uuid(),
  lender      uuid not null references auth.users(id) on delete cascade,
  borrower    uuid not null references auth.users(id) on delete cascade,
  created_by  uuid not null references auth.users(id) on delete cascade,
  ref         text not null check (length(ref) between 1 and 80),          -- the asker's own id for it
  status      text not null default 'pending' check (status in ('pending','active','declined','ended')),
  note        text check (length(note) <= 500),
  currency    text not null check (currency ~ '^[A-Z]{3}$'),
  terms       jsonb not null default '{}' check (pg_column_size(terms) < 2048),   -- due date and interest
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (lender <> borrower and created_by in (lender, borrower))
);
create index if not exists shared_debts_lender_idx on public.shared_debts(lender);
create index if not exists shared_debts_borrower_idx on public.shared_debts(borrower);
create index if not exists shared_debts_creator_idx on public.shared_debts(created_by);

create table if not exists public.shared_debt_entries (
  debt_id     uuid not null references public.shared_debts(id) on delete cascade,
  id          text not null check (length(id) between 1 and 80),
  kind        text not null check (kind in ('lend','pay','terms')),
  amount      numeric not null default 0 check (amount >= 0 and amount < 1e15),
  on_date     date not null,
  note        text check (length(note) <= 500),
  terms       jsonb check (terms is null or pg_column_size(terms) < 2048),
  by_user     uuid not null references auth.users(id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending','ok','no')),
  batch       uuid,                                     -- a settle-up is answered as one
  claimed_at  timestamptz,                              -- one of the asker's devices moves the cash
  created_at  timestamptz not null default now(),
  answered_at timestamptz,
  primary key (debt_id, id)
);
create index if not exists shared_debt_entries_by_idx on public.shared_debt_entries(by_user);

alter table public.shared_debts enable row level security;
alter table public.shared_debt_entries enable row level security;
revoke all on public.shared_debts, public.shared_debt_entries from public, anon, authenticated;
grant select on public.shared_debts, public.shared_debt_entries to authenticated;
grant all on public.shared_debts, public.shared_debt_entries to service_role;
drop policy if exists shared_debts_read on public.shared_debts;
create policy shared_debts_read on public.shared_debts for select to authenticated
  using ((select auth.uid()) in (lender, borrower));
drop policy if exists shared_debt_entries_read on public.shared_debt_entries;
create policy shared_debt_entries_read on public.shared_debt_entries for select to authenticated
  using (exists (select 1 from public.shared_debts d where d.id = debt_id and (select auth.uid()) in (d.lender, d.borrower)));

-- Both sides are in each other's circle.
create or replace function public.in_circle(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) = 2 from public.friendships
  where status = 'accepted' and ((user_id = a and friend_id = b) or (user_id = b and friend_id = a));
$$;
create or replace function public.add_shared_entry(debt uuid, e jsonb, state text, together uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if e ->> 'kind' not in ('lend','pay','terms') or (e ->> 'kind' <> 'terms' and not coalesce((e ->> 'amount')::numeric > 0, false)) then
    raise exception 'Enter an amount';
  end if;
  insert into public.shared_debt_entries (debt_id, id, kind, amount, on_date, note, terms, by_user, status, batch, answered_at)
  values (debt, e ->> 'id', e ->> 'kind', coalesce((e ->> 'amount')::numeric, 0), (e ->> 'date')::date, left(e ->> 'note', 500), e -> 'terms', auth.uid(), state, together,
    case when state = 'ok' then now() end);
end $$;

-- Ask someone to agree to a debt with its history so far. Returns its id.
create or replace function public.share_debt(friend uuid, i_lent boolean, ref text, note text, currency text, terms jsonb, entries jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); made uuid; e jsonb;
begin
  if me is null or not public.in_circle(me, friend) then raise exception 'You can only share a debt with someone in your circle'; end if;
  if jsonb_typeof(entries) <> 'array' or jsonb_array_length(entries) not between 1 and 500 then raise exception 'This debt is too long to share'; end if;
  if (select count(*) from public.shared_debts d where d.created_by = me and d.status = 'pending') >= 50 then raise exception 'Too many debts are waiting for an answer'; end if;
  if exists (select 1 from public.shared_debts d where d.created_by = me and d.ref = share_debt.ref and d.status in ('pending','active')) then raise exception 'This debt is shared already'; end if;
  insert into public.shared_debts (lender, borrower, created_by, ref, note, currency, terms)
  values (case when i_lent then me else friend end, case when i_lent then friend else me end, me, share_debt.ref, left(share_debt.note, 500), share_debt.currency, coalesce(share_debt.terms, '{}'))
  returning id into made;
  for e in select value from jsonb_array_elements(entries) loop perform public.add_shared_entry(made, e, 'ok', null); end loop;
  return made;
end $$;
-- The other person says yes or no to the debt.
create or replace function public.answer_shared_debt(debt uuid, yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.shared_debts set status = case when yes then 'active' else 'declined' end, updated_at = now()
  where id = debt and status = 'pending' and auth.uid() in (lender, borrower) and auth.uid() <> created_by;
  if not found then raise exception 'This request is no longer open'; end if;
end $$;
-- A payment, more money or new terms, for the other person to confirm.
create or replace function public.ask_shared_entries(asks jsonb, together uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare a jsonb;
begin
  if jsonb_typeof(asks) <> 'array' or jsonb_array_length(asks) not between 1 and 50 then raise exception 'Nothing to send'; end if;
  for a in select value from jsonb_array_elements(asks) loop
    update public.shared_debts set updated_at = now() where id = (a ->> 'debt')::uuid and status = 'active' and auth.uid() in (lender, borrower);
    if not found then raise exception 'This debt is not shared any more'; end if;
    if (select count(*) from public.shared_debt_entries where debt_id = (a ->> 'debt')::uuid and status = 'pending') >= 20 then raise exception 'Too many entries are waiting for an answer'; end if;
    perform public.add_shared_entry((a ->> 'debt')::uuid, a, 'pending', together);
  end loop;
end $$;
-- Yes or no from the other person, for one entry or everything sent together with it.
create or replace function public.answer_shared_entry(debt uuid, entry text, yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); x public.shared_debt_entries;
begin
  select e.* into x from public.shared_debt_entries e join public.shared_debts d on d.id = e.debt_id
  where e.debt_id = debt and e.id = entry and e.status = 'pending' and e.by_user <> me and d.status = 'active' and me in (d.lender, d.borrower) for update of e;
  if not found then raise exception 'This request is no longer open'; end if;
  with done as (
    update public.shared_debt_entries e set status = case when yes then 'ok' else 'no' end, answered_at = now()
    from public.shared_debts d
    where d.id = e.debt_id and d.status = 'active' and me in (d.lender, d.borrower) and e.status = 'pending' and e.by_user = x.by_user
      and ((e.debt_id = x.debt_id and e.id = x.id) or (x.batch is not null and e.batch = x.batch))
    returning e.debt_id, e.kind, e.terms)
  update public.shared_debts d set updated_at = now(),
    terms = case when yes then coalesce((select t.terms from done t where t.debt_id = d.id and t.kind = 'terms' limit 1), d.terms) else d.terms end
  where d.id in (select debt_id from done);
end $$;
create or replace function public.take_back_shared_entry(debt uuid, entry text) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.shared_debt_entries;
begin
  delete from public.shared_debt_entries where debt_id = debt and id = entry and status = 'pending' and by_user = auth.uid() returning * into x;
  if not found then raise exception 'It has been answered already'; end if;
  update public.shared_debts set updated_at = now() where id = debt;
  if x.batch is not null then
    with gone as (delete from public.shared_debt_entries where batch = x.batch and by_user = auth.uid() and status = 'pending' returning debt_id)
    update public.shared_debts set updated_at = now() where id in (select debt_id from gone);
  end if;
end $$;
-- Stop sharing: both keep what they have as a private debt. Null ends all of yours.
create or replace function public.end_shared_debt(debt uuid) returns void
language sql security definer set search_path = '' as $$
  update public.shared_debts set status = 'ended', updated_at = now()
  where (debt is null or id = debt) and status in ('pending','active','declined') and auth.uid() in (lender, borrower);
$$;
-- The asker may have several devices open; the one that gets true moves the cash. A claim
-- that led nowhere can be taken over after two minutes.
create or replace function public.claim_shared_entry(debt uuid, entry text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.shared_debt_entries set claimed_at = now()
  where debt_id = debt and id = entry and by_user = auth.uid() and status = 'ok' and (claimed_at is null or claimed_at < now() - interval '2 minutes');
  return found;
end $$;

-- Leaving each other's circle ends what was shared.
create or replace function public.end_debts_with_circle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'accepted' and (tg_op = 'DELETE' or new.status <> 'accepted') then
    update public.shared_debts set status = 'ended', updated_at = now()
    where status in ('pending','active','declined') and ((lender = old.user_id and borrower = old.friend_id) or (lender = old.friend_id and borrower = old.user_id));
  end if;
  return null;
end $$;
drop trigger if exists end_debts on public.friendships;
create trigger end_debts after update or delete on public.friendships for each row execute function public.end_debts_with_circle();

create or replace function public.live_debts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.live_poke('user:' || u.id, '{"k":"debt"}') from (select lender as id from changed union select borrower from changed) u;
  return null;
end $$;
drop trigger if exists live_ins on public.shared_debts;
drop trigger if exists live_upd on public.shared_debts;
drop trigger if exists live_del on public.shared_debts;
create trigger live_ins after insert on public.shared_debts referencing new table as changed for each statement execute function public.live_debts();
create trigger live_upd after update on public.shared_debts referencing new table as changed for each statement execute function public.live_debts();
create trigger live_del after delete on public.shared_debts referencing old table as changed for each statement execute function public.live_debts();

revoke all on function public.in_circle(uuid, uuid), public.add_shared_entry(uuid, jsonb, text, uuid), public.end_debts_with_circle(), public.live_debts() from public, anon, authenticated;
revoke all on function public.share_debt(uuid, boolean, text, text, text, jsonb, jsonb), public.answer_shared_debt(uuid, boolean), public.ask_shared_entries(jsonb, uuid),
  public.answer_shared_entry(uuid, text, boolean), public.take_back_shared_entry(uuid, text), public.end_shared_debt(uuid), public.claim_shared_entry(uuid, text) from public, anon;
grant execute on function public.share_debt(uuid, boolean, text, text, text, jsonb, jsonb), public.answer_shared_debt(uuid, boolean), public.ask_shared_entries(jsonb, uuid),
  public.answer_shared_entry(uuid, text, boolean), public.take_back_shared_entry(uuid, text), public.end_shared_debt(uuid), public.claim_shared_entry(uuid, text) to authenticated;
