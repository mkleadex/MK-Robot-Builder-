-- =====================================================================
-- MK Robot Builder - Migration 2: SECURITY (Row Level Security)
--
-- Simple idea:
--   * Normal users can only SEE their own rows.
--   * Admins can see everything.
--   * Nobody in the browser can change credits or role. Credits only
--     change through the server functions in migration 3.
-- =====================================================================

-- ---------------------------------------------------------------------
-- is_admin(): true when the logged-in user is an ACTIVE admin.
-- "security definer" lets it read profiles without triggering RLS
-- again (which would loop forever).
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'active'
  );
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Turn RLS ON for every table
-- ---------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.app_settings        enable row level security;
alter table public.robots              enable row level security;
alter table public.messages            enable row level security;
alter table public.screenshots         enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.ai_requests         enable row level security;
alter table public.payments            enable row level security;

-- Logged-out visitors (anon) get no direct table access at all.
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
-- Browser users may only ever touch these columns, and only admins pass
-- the UPDATE policy. credits and role are NOT in the list, so even an
-- admin cannot edit credits directly (they use admin_adjust_credits,
-- which also writes the ledger). Role is changed with SQL only.
revoke insert, update, delete on public.profiles from authenticated;
grant update (email, phone, status) on public.profiles to authenticated;

create policy "profiles: read own or admin"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "profiles: admin can update"
  on public.profiles for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- app_settings: admin only. Public-safe values come from
-- get_public_settings() in migration 3.
-- ---------------------------------------------------------------------
revoke insert, delete on public.app_settings from authenticated;

create policy "settings: admin read"
  on public.app_settings for select to authenticated
  using ((select public.is_admin()));

create policy "settings: admin update"
  on public.app_settings for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- robots
-- Users can create a robot and rename it. The code and status are only
-- written by the server (Edge Function using the service role).
-- ---------------------------------------------------------------------
alter table public.robots alter column user_id set default auth.uid();
revoke insert, update on public.robots from authenticated;
grant insert (id, user_id, title) on public.robots to authenticated;
grant update (title) on public.robots to authenticated;

create policy "robots: read own or admin"
  on public.robots for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "robots: create own"
  on public.robots for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "robots: rename own"
  on public.robots for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "robots: delete own or admin"
  on public.robots for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------
-- messages: read only from the browser. Written by the Edge Function.
-- ---------------------------------------------------------------------
revoke insert, update, delete on public.messages from authenticated;

create policy "messages: read own or admin"
  on public.messages for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------
-- screenshots: users record their own uploads (file must be in their
-- own folder and attached to their own robot).
-- ---------------------------------------------------------------------
revoke insert, update, delete on public.screenshots from authenticated;
grant insert (robot_id, user_id, storage_path, mime_type, size_bytes) on public.screenshots to authenticated;
grant delete on public.screenshots to authenticated;

create policy "screenshots: read own or admin"
  on public.screenshots for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "screenshots: add own"
  on public.screenshots for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and storage_path like (select auth.uid())::text || '/%'
    and exists (
      select 1 from public.robots r
      where r.id = screenshots.robot_id and r.user_id = (select auth.uid())
    )
  );

create policy "screenshots: delete own or admin"
  on public.screenshots for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------
-- credit_transactions, ai_requests, payments: read only.
-- ---------------------------------------------------------------------
revoke insert, update, delete on public.credit_transactions from authenticated;
revoke insert, update, delete on public.ai_requests         from authenticated;
revoke insert, update, delete on public.payments            from authenticated;

create policy "credit_tx: read own or admin"
  on public.credit_transactions for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "ai_requests: admin read"
  on public.ai_requests for select to authenticated
  using ((select public.is_admin()));

create policy "payments: read own or admin"
  on public.payments for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------
-- New user sign-up -> create their profile + starting credits.
-- Runs automatically inside Supabase when someone registers.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start integer;
  v_phone text;
begin
  select coalesce(starting_credits, 0) into v_start from public.app_settings where id;
  v_start := coalesce(v_start, 0);

  v_phone := nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'phone', new.phone, '')), 20), '');

  insert into public.profiles (id, email, phone, credits, terms_accepted_at)
  values (
    new.id,
    new.email,
    v_phone,
    v_start,
    case when (new.raw_user_meta_data ->> 'accepted_terms') = 'true' then now() end
  );

  if v_start > 0 then
    insert into public.credit_transactions (user_id, amount, reason, actor, balance_after)
    values (new.id, v_start, 'Welcome credits', 'system', v_start);
  end if;

  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profiles.email in sync if a user changes their login email.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;
revoke all on function public.handle_user_email_change() from public, anon, authenticated;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();
