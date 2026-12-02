-- =====================================================================
-- MK Robot Builder - Migration 5: ADMIN PANEL tweaks
-- =====================================================================

-- A user's login email must be changed through the "admin-users" Edge
-- Function (it updates Supabase Auth, and a trigger copies it here).
-- So nobody may edit profiles.email directly from the browser.
revoke update (email) on public.profiles from authenticated;

-- Safety checks on settings the admin edits.
alter table public.app_settings
  add constraint app_settings_model_not_empty  check (length(trim(ai_model)) between 3 and 100),
  add constraint app_settings_prompt_length    check (length(system_prompt) <= 60000),
  add constraint app_settings_contact_lengths  check (
    length(contact_whatsapp) <= 30 and length(contact_phone) <= 30 and length(contact_message) <= 300
  ),
  add constraint app_settings_cost_limits check (
    build_cost <= 100000 and fix_cost <= 100000 and chat_cost <= 100000
    and starting_credits <= 100000 and rate_limit_per_hour <= 1000
  );

-- An admin must not block themselves by accident (they would lose access).
create or replace function public.prevent_self_block()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id = auth.uid() and new.status = 'blocked' and old.status <> 'blocked' then
    raise exception 'CANNOT_BLOCK_YOURSELF';
  end if;
  return new;
end;
$$;

create trigger profiles_prevent_self_block
  before update of status on public.profiles
  for each row execute function public.prevent_self_block();

-- Faster admin searches by email / phone.
create index if not exists profiles_email_idx on public.profiles (lower(email));
create index if not exists profiles_created_at_idx on public.profiles (created_at desc);
create index if not exists payments_created_at_idx on public.payments (created_at desc);
