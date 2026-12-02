-- =====================================================================
-- Make YOUR account an admin.
-- 1. Register on the website first (and confirm your email).
-- 2. Open Supabase -> SQL Editor -> New query.
-- 3. Change the email below to YOUR email, paste, and click "Run".
-- This is NOT a migration: run it by hand, once.
-- =====================================================================

update public.profiles
   set role = 'admin'
 where email = 'you@example.com';

-- Check it worked (you should see role = admin):
select id, email, role, status, credits from public.profiles where role = 'admin';

-- To remove admin rights later:
-- update public.profiles set role = 'user' where email = 'someone@example.com';

-- =====================================================================
-- Give credits to an account from the SQL Editor (for testing, until the
-- admin panel exists). Change the email and the amount (50) in BOTH lines.
-- Writes the ledger too, so the history stays correct.
-- =====================================================================
update public.profiles set credits = credits + 50 where email = 'you@example.com';
insert into public.credit_transactions (user_id, amount, reason, actor, actor_id, balance_after)
select id, 50, 'Manual top-up (SQL editor)', 'admin', id, credits from public.profiles where email = 'you@example.com';
