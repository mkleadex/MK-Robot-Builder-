-- =====================================================================
-- MK Robot Builder - Migration 3: CREDITS, RATE LIMIT, ADMIN TOOLS, STORAGE
--
-- All credit changes happen in these Postgres functions. Each function
-- runs as ONE transaction: either everything happens, or nothing does.
-- The browser can never call the spend/refund functions; only the Edge
-- Function (with the secret service role key) can.
-- =====================================================================

-- ---------------------------------------------------------------------
-- get_public_settings(): safe settings anyone may see (prices, contact).
-- The AI system prompt and model are NOT included.
-- ---------------------------------------------------------------------
create or replace function public.get_public_settings()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'build_cost',        s.build_cost,
    'fix_cost',          s.fix_cost,
    'chat_cost',         s.chat_cost,
    'starting_credits',  s.starting_credits,
    'payments_enabled',  s.payments_enabled,
    'payment_provider',  s.payment_provider,
    'contact_whatsapp',  s.contact_whatsapp,
    'contact_phone',     s.contact_phone,
    'contact_message',   s.contact_message
  )
  from public.app_settings s
  where s.id;
$$;
revoke all on function public.get_public_settings() from public;
grant execute on function public.get_public_settings() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- _refund_ai_request(): internal helper. Gives back `amount` credits for
-- one AI request and writes the ledger. Not callable from outside.
-- ---------------------------------------------------------------------
create or replace function public._refund_ai_request(p_request_id uuid, p_amount integer, p_reason text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req     public.ai_requests%rowtype;
  v_balance integer;
begin
  select * into v_req from public.ai_requests where id = p_request_id;
  if not found or p_amount <= 0 then
    return null;
  end if;

  update public.profiles
     set credits = credits + p_amount
   where id = v_req.user_id
  returning credits into v_balance;

  insert into public.credit_transactions (user_id, amount, reason, actor, balance_after, robot_id)
  values (v_req.user_id, p_amount, p_reason, 'system', v_balance, v_req.robot_id);

  return v_balance;
end;
$$;
revoke all on function public._refund_ai_request(uuid, integer, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- start_ai_request(): called by the Edge Function BEFORE calling Claude.
--   1. locks the user's profile row (so two requests can't race)
--   2. refunds any of their old requests that never finished
--   3. checks: account active, robot belongs to them, rate limit,
--      enough credits
--   4. deducts the cost + writes the ledger + logs the request
-- Returns { request_id, cost, balance } or raises an error code:
--   ACCOUNT_BLOCKED, ROBOT_NOT_FOUND, RATE_LIMITED, INSUFFICIENT_CREDITS
-- ---------------------------------------------------------------------
create or replace function public.start_ai_request(p_user_id uuid, p_kind text, p_robot_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile  public.profiles%rowtype;
  v_settings public.app_settings%rowtype;
  v_cost     integer;
  v_count    integer;
  v_balance  integer;
  v_req_id   uuid;
  v_stale    record;
begin
  if p_kind not in ('chat', 'build', 'fix') then
    raise exception 'INVALID_KIND';
  end if;

  select * into v_settings from public.app_settings where id;

  -- Lock this user's row until the transaction ends.
  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;
  if v_profile.status <> 'active' then
    raise exception 'ACCOUNT_BLOCKED';
  end if;

  if p_robot_id is not null and not exists (
    select 1 from public.robots where id = p_robot_id and user_id = p_user_id
  ) then
    raise exception 'ROBOT_NOT_FOUND';
  end if;

  -- Safety net: refund requests that crashed and never reported back.
  for v_stale in
    select id, cost from public.ai_requests
     where user_id = p_user_id and status = 'started'
       and created_at < now() - interval '15 minutes'
  loop
    perform public._refund_ai_request(v_stale.id, v_stale.cost, 'Refund: AI request did not finish');
    update public.ai_requests
       set status = case when v_stale.cost > 0 then 'refunded' else 'failed' end,
           error = 'timed out', finished_at = now()
     where id = v_stale.id;
  end loop;

  -- Re-read credits (a refund above may have changed them).
  select credits into v_profile.credits from public.profiles where id = p_user_id;

  -- Rate limit: max N AI requests per rolling hour.
  select count(*) into v_count
    from public.ai_requests
   where user_id = p_user_id and created_at > now() - interval '1 hour';
  if v_count >= v_settings.rate_limit_per_hour then
    raise exception 'RATE_LIMITED';
  end if;

  v_cost := case p_kind
              when 'build' then v_settings.build_cost
              when 'fix'   then v_settings.fix_cost
              else              v_settings.chat_cost
            end;

  if v_profile.credits < v_cost then
    raise exception 'INSUFFICIENT_CREDITS';
  end if;

  insert into public.ai_requests (user_id, robot_id, kind, cost)
  values (p_user_id, p_robot_id, p_kind, v_cost)
  returning id into v_req_id;

  v_balance := v_profile.credits;
  if v_cost > 0 then
    update public.profiles set credits = credits - v_cost
     where id = p_user_id
    returning credits into v_balance;

    insert into public.credit_transactions (user_id, amount, reason, actor, balance_after, robot_id)
    values (
      p_user_id, -v_cost,
      case p_kind when 'build' then 'Robot build' when 'fix' then 'Error fix' else 'Chat message' end,
      'system', v_balance, p_robot_id
    );
  end if;

  return jsonb_build_object('request_id', v_req_id, 'cost', v_cost, 'balance', v_balance);
end;
$$;
revoke all on function public.start_ai_request(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.start_ai_request(uuid, text, uuid) to service_role;

-- ---------------------------------------------------------------------
-- finish_ai_request(): called by the Edge Function AFTER Claude answers.
--   * p_success = false  -> full automatic refund
--   * p_final_kind given -> if the cheaper kind applies (e.g. the AI only
--     asked a question instead of building), refund the difference
-- Safe to call twice: a finished request is never refunded again.
-- ---------------------------------------------------------------------
create or replace function public.finish_ai_request(
  p_request_id uuid,
  p_success    boolean,
  p_error      text default null,
  p_final_kind text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req      public.ai_requests%rowtype;
  v_settings public.app_settings%rowtype;
  v_final    integer;
  v_balance  integer;
begin
  select * into v_req from public.ai_requests where id = p_request_id;
  if not found then
    raise exception 'REQUEST_NOT_FOUND';
  end if;

  -- Lock the profile FIRST (same order as start_ai_request, so the two
  -- can never deadlock), then the request row, then re-read it.
  perform 1 from public.profiles where id = v_req.user_id for update;
  select * into v_req from public.ai_requests where id = p_request_id for update;

  if v_req.status <> 'started' then
    select credits into v_balance from public.profiles where id = v_req.user_id;
    return jsonb_build_object('status', v_req.status, 'balance', v_balance, 'already_finished', true);
  end if;

  if not p_success then
    if v_req.cost > 0 then
      perform public._refund_ai_request(v_req.id, v_req.cost, 'Refund: AI request failed');
    end if;
    update public.ai_requests
       set status = case when v_req.cost > 0 then 'refunded' else 'failed' end,
           error = left(p_error, 1000), finished_at = now()
     where id = v_req.id;
  else
    if p_final_kind is not null and p_final_kind in ('chat', 'build', 'fix') and p_final_kind <> v_req.kind then
      select * into v_settings from public.app_settings where id;
      v_final := case p_final_kind
                   when 'build' then v_settings.build_cost
                   when 'fix'   then v_settings.fix_cost
                   else              v_settings.chat_cost
                 end;
      if v_final < v_req.cost then
        perform public._refund_ai_request(v_req.id, v_req.cost - v_final, 'Refund: charged as ' || p_final_kind || ' instead of ' || v_req.kind);
        update public.ai_requests set kind = p_final_kind, cost = v_final where id = v_req.id;
      end if;
    end if;
    update public.ai_requests set status = 'succeeded', finished_at = now() where id = v_req.id;
  end if;

  select credits into v_balance from public.profiles where id = v_req.user_id;
  select status into v_req.status from public.ai_requests where id = v_req.id;
  return jsonb_build_object('status', v_req.status, 'balance', v_balance);
end;
$$;
revoke all on function public.finish_ai_request(uuid, boolean, text, text) from public, anon, authenticated;
grant execute on function public.finish_ai_request(uuid, boolean, text, text) to service_role;

-- ---------------------------------------------------------------------
-- admin_adjust_credits(): admin adds (+) or removes (-) credits.
-- The reason is required and goes into the ledger with the admin's id.
-- ---------------------------------------------------------------------
create or replace function public.admin_adjust_credits(p_user_id uuid, p_amount integer, p_reason text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance integer;
begin
  if not public.is_admin() then
    raise exception 'NOT_ADMIN';
  end if;
  if p_amount is null or p_amount = 0 then
    raise exception 'AMOUNT_MUST_NOT_BE_ZERO';
  end if;
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'REASON_REQUIRED';
  end if;

  select credits into v_balance from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'USER_NOT_FOUND';
  end if;
  if v_balance + p_amount < 0 then
    raise exception 'BALANCE_WOULD_BE_NEGATIVE';
  end if;

  update public.profiles set credits = credits + p_amount
   where id = p_user_id
  returning credits into v_balance;

  insert into public.credit_transactions (user_id, amount, reason, actor, actor_id, balance_after)
  values (p_user_id, p_amount, left(trim(p_reason), 500), 'admin', auth.uid(), v_balance);

  return v_balance;
end;
$$;
revoke all on function public.admin_adjust_credits(uuid, integer, text) from public, anon;
grant execute on function public.admin_adjust_credits(uuid, integer, text) to authenticated;

-- ---------------------------------------------------------------------
-- admin_stats(): numbers for the admin Overview page (UTC days/months).
-- "Credits used" = credits spent on AI minus automatic refunds.
-- ---------------------------------------------------------------------
create or replace function public.admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_month date := date_trunc('month', now() at time zone 'utc')::date;
begin
  if not public.is_admin() then
    raise exception 'NOT_ADMIN';
  end if;

  return jsonb_build_object(
    'total_users',   (select count(*) from public.profiles),
    'blocked_users', (select count(*) from public.profiles where status = 'blocked'),
    'total_robots',  (select count(*) from public.robots where mq5_code is not null),
    'credits_used_today', (
      select coalesce(sum(case when amount < 0 then -amount
                               when reason like 'Refund%' then -amount
                               else 0 end), 0)
        from public.credit_transactions
       where actor = 'system' and (created_at at time zone 'utc')::date = v_today
    ),
    'credits_used_month', (
      select coalesce(sum(case when amount < 0 then -amount
                               when reason like 'Refund%' then -amount
                               else 0 end), 0)
        from public.credit_transactions
       where actor = 'system' and (created_at at time zone 'utc')::date >= v_month
    )
  );
end;
$$;
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

-- ---------------------------------------------------------------------
-- Max 5 screenshots per robot (checked in the database too).
-- ---------------------------------------------------------------------
create or replace function public.check_screenshot_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.screenshots where robot_id = new.robot_id) >= 5 then
    raise exception 'MAX_5_SCREENSHOTS';
  end if;
  return new;
end;
$$;
revoke all on function public.check_screenshot_limit() from public, anon, authenticated;

create trigger screenshots_limit
  before insert on public.screenshots
  for each row execute function public.check_screenshot_limit();

-- ---------------------------------------------------------------------
-- STORAGE: private "screenshots" bucket.
-- Files are saved as  <user_id>/<robot_id>/<random>.png
-- Only the owner (first folder = their id) and admins can read them.
-- Supabase itself rejects files over 5 MB or not png/jpg/webp.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('screenshots', 'screenshots', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "screenshots bucket: read own or admin"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'screenshots'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin()))
  );

create policy "screenshots bucket: upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'screenshots'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "screenshots bucket: delete own or admin"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'screenshots'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin()))
  );
