-- QORVEX database foundation for Supabase (PostgreSQL)
-- Apply in Supabase SQL Editor. Never expose service_role keys in browser code.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'member' check (role in ('member','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_code text not null default 'monthly',
  status text not null default 'pending' check (status in ('pending','active','expired','cancelled')),
  starts_at timestamptz,
  ends_at timestamptz,
  provider text,
  provider_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscription_dates_valid check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create index if not exists subscriptions_user_status_idx
  on public.subscriptions(user_id, status, ends_at desc);

create table if not exists public.signals (
  id uuid primary key default gen_random_uuid(),
  symbol text not null default 'XAUUSD',
  timeframe text not null,
  direction text not null check (direction in ('BUY','SELL')),
  entry_price numeric(18,5) not null,
  stop_loss numeric(18,5),
  take_profit numeric(18,5),
  rationale text not null,
  status text not null default 'draft' check (status in ('draft','published','closed','invalidated')),
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists signals_published_idx
  on public.signals(status, published_at desc);

create table if not exists public.telegram_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  chat_id text unique,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- Create a profile automatically after signup.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Keep updated_at current.
create or replace function public.set_updated_at()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists subscriptions_set_updated_at on public.subscriptions;
create trigger subscriptions_set_updated_at before update on public.subscriptions
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.signals enable row level security;
alter table public.telegram_links enable row level security;

-- Members can read/update their own basic profile, but cannot promote themselves.
drop policy if exists "profile read own" on public.profiles;
create policy "profile read own" on public.profiles
for select to authenticated using (auth.uid() = id);

drop policy if exists "profile update own" on public.profiles;
create policy "profile update own" on public.profiles
for update to authenticated using (auth.uid() = id)
with check (auth.uid() = id and role = 'member');

-- A user can read their own subscription rows. Writes must go through a trusted backend.
drop policy if exists "subscription read own" on public.subscriptions;
create policy "subscription read own" on public.subscriptions
for select to authenticated using (auth.uid() = user_id);

-- Only published signals are visible to signed-in users with an active subscription.
drop policy if exists "paid members read published signals" on public.signals;
create policy "paid members read published signals" on public.signals
for select to authenticated
using (
  status = 'published'
  and exists (
    select 1 from public.subscriptions s
    where s.user_id = auth.uid()
      and s.status = 'active'
      and (s.ends_at is null or s.ends_at > now())
      and (s.starts_at is null or s.starts_at <= now())
  )
);

-- Users can manage only their own Telegram link record; verification is backend-controlled.
drop policy if exists "telegram read own" on public.telegram_links;
create policy "telegram read own" on public.telegram_links
for select to authenticated using (auth.uid() = user_id);

drop policy if exists "telegram delete own" on public.telegram_links;
create policy "telegram delete own" on public.telegram_links
for delete to authenticated using (auth.uid() = user_id);

-- No client insert/update policies for subscriptions, signals, or telegram verification.
-- Trusted server functions using the service_role key must perform those operations.


-- SECURITY HARDENING
-- A SECURITY DEFINER helper avoids recursive RLS checks when policies need to
-- verify whether the current authenticated user is an administrator.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_qorvex_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  );
$;

revoke all on function private.is_qorvex_admin() from public, anon;
grant execute on function private.is_qorvex_admin() to authenticated;

-- Admins can inspect member profiles. Role changes are intentionally not
-- permitted through the browser; bootstrap the first admin using SQL below.
drop policy if exists "admin read all profiles" on public.profiles;
create policy "admin read all profiles" on public.profiles
for select to authenticated
using (private.is_qorvex_admin());

-- Admins may read and manage subscription records. Ordinary users remain read-only
-- for their own records; never trust client-side subscription status.
drop policy if exists "admin manage subscriptions" on public.subscriptions;
create policy "admin manage subscriptions" on public.subscriptions
for all to authenticated
using (private.is_qorvex_admin())
with check (private.is_qorvex_admin());

-- Admin-only signal management; members only receive published signals under
-- the existing paid-member policy above.
drop policy if exists "admin manage signals" on public.signals;
create policy "admin manage signals" on public.signals
for all to authenticated
using (private.is_qorvex_admin())
with check (private.is_qorvex_admin());

drop policy if exists "admin read telegram links" on public.telegram_links;
create policy "admin read telegram links" on public.telegram_links
for select to authenticated
using (private.is_qorvex_admin());

-- IMPORTANT: Run this manually in Supabase SQL Editor after the first signup.
-- Replace the email with the owner's exact signup email. Never expose this
-- operation as a public signup option.
-- update public.profiles p
-- set role = 'admin'
-- from auth.users u
-- where p.id = u.id and lower(u.email) = lower('OWNER_EMAIL_HERE');
