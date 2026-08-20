-- Empty application schema for Trainers. This migration intentionally imports no user data.

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  external_user_id text unique,
  email text not null unique check (email = lower(email)),
  name text not null check (char_length(name) between 1 and 80),
  role text not null check (role in ('client', 'trainer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.measurements (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  weight numeric(7,2) not null check (weight > 0),
  waist numeric(7,2) not null check (waist > 0),
  hips numeric(7,2) not null check (hips > 0),
  chest numeric(7,2) not null check (chest > 0),
  left_calf numeric(7,2) not null check (left_calf > 0),
  right_calf numeric(7,2) not null check (right_calf > 0),
  right_arm numeric(7,2) not null check (right_arm > 0),
  left_arm numeric(7,2) not null check (left_arm > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (profile_id, date)
);

create table if not exists public.foods (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  meal text not null,
  name text not null check (char_length(name) between 1 and 200),
  mode text not null check (mode in ('total', 'per100')),
  kcal_per_100 numeric(8,2) check (kcal_per_100 is null or kcal_per_100 >= 0),
  grams numeric(9,2) check (grams is null or grams >= 0),
  calories numeric(9,2) not null check (calories > 0),
  comment text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.shares (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null references public.profiles(id) on delete cascade,
  trainer_email text not null check (trainer_email = lower(trainer_email)),
  trainer_profile_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (owner_profile_id, trainer_email),
  check (trainer_profile_id is null or trainer_profile_id <> owner_profile_id)
);

create index if not exists measurements_profile_date_idx on public.measurements(profile_id, date);
create index if not exists foods_profile_date_idx on public.foods(profile_id, date);
create index if not exists shares_trainer_email_idx on public.shares(trainer_email);
create index if not exists shares_trainer_profile_idx on public.shares(trainer_profile_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists measurements_set_updated_at on public.measurements;
create trigger measurements_set_updated_at before update on public.measurements
for each row execute function public.set_updated_at();

create or replace function public.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select id from public.profiles where auth_user_id = (select auth.uid()) limit 1
$$;

create or replace function public.current_profile_email()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select email from public.profiles where auth_user_id = (select auth.uid()) limit 1
$$;

create or replace function public.can_view_profile(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    target_profile_id = public.current_profile_id()
    or exists (
      select 1
      from public.shares s
      join public.profiles trainer on trainer.id = public.current_profile_id()
      where s.owner_profile_id = target_profile_id
        and trainer.role = 'trainer'
        and (
          s.trainer_profile_id = trainer.id
          or s.trainer_email = trainer.email
        )
    )
$$;

revoke all on function public.current_profile_id() from public;
revoke all on function public.current_profile_email() from public;
revoke all on function public.can_view_profile(uuid) from public;
grant execute on function public.current_profile_id() to authenticated;
grant execute on function public.current_profile_email() to authenticated;
grant execute on function public.can_view_profile(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.measurements enable row level security;
alter table public.foods enable row level security;
alter table public.shares enable row level security;

drop policy if exists "profiles_select_allowed" on public.profiles;
drop policy if exists "profiles_insert_self" on public.profiles;
drop policy if exists "profiles_update_self" on public.profiles;
drop policy if exists "profiles_delete_self" on public.profiles;
drop policy if exists "measurements_select_allowed" on public.measurements;
drop policy if exists "measurements_insert_self" on public.measurements;
drop policy if exists "measurements_update_self" on public.measurements;
drop policy if exists "measurements_delete_self" on public.measurements;
drop policy if exists "foods_select_allowed" on public.foods;
drop policy if exists "foods_insert_self" on public.foods;
drop policy if exists "foods_update_self" on public.foods;
drop policy if exists "foods_delete_self" on public.foods;
drop policy if exists "shares_select_participant" on public.shares;
drop policy if exists "shares_insert_owner" on public.shares;
drop policy if exists "shares_update_owner" on public.shares;
drop policy if exists "shares_delete_owner" on public.shares;

create policy "profiles_select_allowed" on public.profiles
for select to authenticated using (public.can_view_profile(id));
create policy "profiles_insert_self" on public.profiles
for insert to authenticated with check (auth_user_id = (select auth.uid()));
create policy "profiles_update_self" on public.profiles
for update to authenticated
using (id = public.current_profile_id())
with check (auth_user_id = (select auth.uid()));
create policy "profiles_delete_self" on public.profiles
for delete to authenticated using (id = public.current_profile_id());

create policy "measurements_select_allowed" on public.measurements
for select to authenticated using (public.can_view_profile(profile_id));
create policy "measurements_insert_self" on public.measurements
for insert to authenticated with check (profile_id = public.current_profile_id());
create policy "measurements_update_self" on public.measurements
for update to authenticated
using (profile_id = public.current_profile_id())
with check (profile_id = public.current_profile_id());
create policy "measurements_delete_self" on public.measurements
for delete to authenticated using (profile_id = public.current_profile_id());

create policy "foods_select_allowed" on public.foods
for select to authenticated using (public.can_view_profile(profile_id));
create policy "foods_insert_self" on public.foods
for insert to authenticated with check (profile_id = public.current_profile_id());
create policy "foods_update_self" on public.foods
for update to authenticated
using (profile_id = public.current_profile_id())
with check (profile_id = public.current_profile_id());
create policy "foods_delete_self" on public.foods
for delete to authenticated using (profile_id = public.current_profile_id());

create policy "shares_select_participant" on public.shares
for select to authenticated using (
  owner_profile_id = public.current_profile_id()
  or trainer_profile_id = public.current_profile_id()
  or trainer_email = public.current_profile_email()
);
create policy "shares_insert_owner" on public.shares
for insert to authenticated with check (owner_profile_id = public.current_profile_id());
create policy "shares_update_owner" on public.shares
for update to authenticated
using (owner_profile_id = public.current_profile_id())
with check (owner_profile_id = public.current_profile_id());
create policy "shares_delete_owner" on public.shares
for delete to authenticated using (owner_profile_id = public.current_profile_id());

revoke all on public.profiles, public.measurements, public.foods, public.shares from anon;
grant select, insert, update, delete on public.profiles, public.measurements, public.foods, public.shares to authenticated;
