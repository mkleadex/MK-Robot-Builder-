-- =====================================================================
-- MK Robot Builder - Migration 6: ONLINE PAYMENTS (ready, switched OFF)
--
-- Flow when the admin switches payments ON later:
--   1. User picks a credit package -> "payments-init" Edge Function calls
--      create_payment() (price comes from the database, never the browser)
--      and sends the user to Paystack / Flutterwave.
--   2. The provider calls our webhook. The webhook re-checks the payment
--      with the provider, then calls complete_payment(), which adds the
--      credits exactly ONCE (safe if the webhook arrives twice).
-- =====================================================================

alter table public.app_settings
  add column currency text not null default 'NGN'
    check (currency in ('NGN', 'USD', 'GHS', 'KES', 'ZAR')),
  add column credit_packages jsonb not null
    default '[{"credits": 50, "price": 2500}, {"credits": 120, "price": 5000}, {"credits": 300, "price": 10000}]'::jsonb
    check (jsonb_typeof(credit_packages) = 'array' and jsonb_array_length(credit_packages) <= 6);

-- Public settings now include the currency and packages.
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
    'contact_message',   s.contact_message,
    'currency',          s.currency,
    'credit_packages',   s.credit_packages
  )
  from public.app_settings s
  where s.id;
$$;

-- ---------------------------------------------------------------------
-- create_payment(): makes a "pending" payment for one package.
-- Server only (Edge Function with the service role key).
-- ---------------------------------------------------------------------
create or replace function public.create_payment(p_user_id uuid, p_package_index integer, p_provider text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.app_settings%rowtype;
  v_pkg      jsonb;
  v_credits  integer;
  v_price    numeric;
  v_email    text;
  v_status   text;
  v_ref      text;
  v_id       uuid;
begin
  select * into v_settings from public.app_settings where id;
  if not v_settings.payments_enabled or v_settings.payment_provider <> p_provider then
    raise exception 'PAYMENTS_DISABLED';
  end if;

  v_pkg := v_settings.credit_packages -> p_package_index;
  if v_pkg is null then
    raise exception 'PACKAGE_NOT_FOUND';
  end if;
  v_credits := (v_pkg ->> 'credits')::integer;
  v_price   := (v_pkg ->> 'price')::numeric;
  if v_credits is null or v_credits <= 0 or v_price is null or v_price <= 0 then
    raise exception 'PACKAGE_INVALID';
  end if;

  select email, status into v_email, v_status from public.profiles where id = p_user_id;
  if v_email is null then
    raise exception 'PROFILE_NOT_FOUND';
  end if;
  if v_status <> 'active' then
    raise exception 'ACCOUNT_BLOCKED';
  end if;

  v_ref := 'MKRB-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 18));

  insert into public.payments (user_id, provider, reference, amount, currency, credits, status)
  values (p_user_id, p_provider, v_ref, v_price, v_settings.currency, v_credits, 'pending')
  returning id into v_id;

  return jsonb_build_object(
    'payment_id', v_id, 'reference', v_ref, 'amount', v_price,
    'currency', v_settings.currency, 'credits', v_credits, 'email', v_email
  );
end;
$$;
revoke all on function public.create_payment(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.create_payment(uuid, integer, text) to service_role;

-- ---------------------------------------------------------------------
-- complete_payment(): called by a webhook AFTER it re-checked the
-- payment with the provider. Adds the credits exactly once.
-- ---------------------------------------------------------------------
create or replace function public.complete_payment(
  p_reference text,
  p_provider  text,
  p_amount    numeric,
  p_currency  text,
  p_raw       jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay     public.payments%rowtype;
  v_balance integer;
begin
  select * into v_pay from public.payments where reference = p_reference for update;
  if not found then
    raise exception 'PAYMENT_NOT_FOUND';
  end if;
  if v_pay.provider <> p_provider then
    raise exception 'PROVIDER_MISMATCH';
  end if;

  -- Already handled (webhooks can arrive more than once)
  if v_pay.status = 'success' then
    return jsonb_build_object('status', 'success', 'already', true);
  end if;

  -- Paid less than the price, or in another currency: do not credit.
  if upper(p_currency) <> upper(v_pay.currency) or p_amount < v_pay.amount then
    update public.payments
       set status = 'failed', raw_event = p_raw, completed_at = now()
     where id = v_pay.id;
    return jsonb_build_object('status', 'failed', 'reason', 'AMOUNT_OR_CURRENCY_MISMATCH');
  end if;

  update public.profiles set credits = credits + v_pay.credits
   where id = v_pay.user_id
  returning credits into v_balance;

  insert into public.credit_transactions (user_id, amount, reason, actor, balance_after)
  values (v_pay.user_id, v_pay.credits, 'Online payment (' || v_pay.provider || ') ' || v_pay.reference, 'system', v_balance);

  update public.payments
     set status = 'success', raw_event = p_raw, completed_at = now()
   where id = v_pay.id;

  return jsonb_build_object('status', 'success', 'credits', v_pay.credits, 'balance', v_balance);
end;
$$;
revoke all on function public.complete_payment(text, text, numeric, text, jsonb) from public, anon, authenticated;
grant execute on function public.complete_payment(text, text, numeric, text, jsonb) to service_role;

-- ---------------------------------------------------------------------
-- fail_payment(): marks a pending payment as failed (no credits).
-- ---------------------------------------------------------------------
create or replace function public.fail_payment(p_reference text, p_raw jsonb default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.payments
     set status = 'failed', raw_event = p_raw, completed_at = now()
   where reference = p_reference and status = 'pending';
$$;
revoke all on function public.fail_payment(text, jsonb) from public, anon, authenticated;
grant execute on function public.fail_payment(text, jsonb) to service_role;
