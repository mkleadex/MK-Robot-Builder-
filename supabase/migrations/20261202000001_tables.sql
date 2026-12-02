-- =====================================================================
-- MK Robot Builder - Migration 1: TABLES
-- Creates every table the app uses. Security rules come in migration 2.
-- =====================================================================

-- ---------------------------------------------------------------------
-- profiles: one row per user (created automatically when they register)
-- ---------------------------------------------------------------------
create table public.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  email             text,
  phone             text,
  role              text not null default 'user'   check (role in ('user', 'admin')),
  status            text not null default 'active' check (status in ('active', 'blocked')),
  credits           integer not null default 0     check (credits >= 0),
  terms_accepted_at timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
comment on table public.profiles is 'One row per user. credits/role can only be changed by the server or an admin.';

-- ---------------------------------------------------------------------
-- app_settings: exactly ONE row holding everything the admin can edit
-- ---------------------------------------------------------------------
create table public.app_settings (
  id                    boolean primary key default true check (id),  -- forces a single row
  build_cost            integer not null default 10 check (build_cost >= 0),
  fix_cost              integer not null default 2  check (fix_cost >= 0),
  chat_cost             integer not null default 0  check (chat_cost >= 0),
  starting_credits      integer not null default 0  check (starting_credits >= 0),
  rate_limit_per_hour   integer not null default 20 check (rate_limit_per_hour > 0),
  ai_model              text    not null default 'claude-sonnet-5-5',
  system_prompt         text    not null default '',
  payments_enabled      boolean not null default false,
  payment_provider      text    not null default 'none' check (payment_provider in ('none', 'paystack', 'flutterwave')),
  contact_whatsapp      text    not null default '',
  contact_phone         text    not null default '',
  contact_message       text    not null default 'Contact admin to buy credits.',
  updated_at            timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- robots: each Expert Advisor a user builds
-- ---------------------------------------------------------------------
create table public.robots (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  title      text not null default 'Untitled robot' check (char_length(title) <= 120),
  status     text not null default 'draft' check (status in ('draft', 'building', 'ready', 'failed')),
  file_name  text,
  mq5_code   text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index robots_user_id_idx    on public.robots (user_id, created_at desc);
create index robots_created_at_idx on public.robots (created_at desc);

-- ---------------------------------------------------------------------
-- messages: the chat history for each robot
-- ---------------------------------------------------------------------
create table public.messages (
  id         uuid primary key default gen_random_uuid(),
  robot_id   uuid not null references public.robots (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  role       text not null check (role in ('user', 'assistant')),
  kind       text not null default 'chat' check (kind in ('chat', 'build', 'fix')),
  content    text not null default '',
  created_at timestamptz not null default now()
);
create index messages_robot_id_idx on public.messages (robot_id, created_at);
create index messages_user_id_idx  on public.messages (user_id);

-- ---------------------------------------------------------------------
-- screenshots: chart images uploaded with a robot (files live in Storage)
-- ---------------------------------------------------------------------
create table public.screenshots (
  id           uuid primary key default gen_random_uuid(),
  robot_id     uuid not null references public.robots (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  message_id   uuid references public.messages (id) on delete set null,
  storage_path text not null unique,
  mime_type    text not null check (mime_type in ('image/png', 'image/jpeg', 'image/webp')),
  size_bytes   integer not null check (size_bytes > 0 and size_bytes <= 5242880),  -- max 5 MB
  created_at   timestamptz not null default now()
);
create index screenshots_robot_id_idx on public.screenshots (robot_id);
create index screenshots_user_id_idx  on public.screenshots (user_id);

-- ---------------------------------------------------------------------
-- credit_transactions: the ledger. Every credit change is written here.
-- ---------------------------------------------------------------------
create table public.credit_transactions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  amount        integer not null check (amount <> 0),          -- + added, - spent
  reason        text not null,
  actor         text not null check (actor in ('system', 'admin')),
  actor_id      uuid references public.profiles (id) on delete set null,  -- which admin
  balance_after integer not null,
  robot_id      uuid references public.robots (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index credit_tx_user_id_idx    on public.credit_transactions (user_id, created_at desc);
create index credit_tx_created_at_idx on public.credit_transactions (created_at desc);
create index credit_tx_actor_id_idx   on public.credit_transactions (actor_id);
create index credit_tx_robot_id_idx   on public.credit_transactions (robot_id);

-- ---------------------------------------------------------------------
-- ai_requests: one row per AI call. Used for the 20-per-hour rate limit
-- and for automatic refunds if the AI call fails.
-- ---------------------------------------------------------------------
create table public.ai_requests (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  robot_id   uuid references public.robots (id) on delete set null,
  kind       text not null check (kind in ('chat', 'build', 'fix')),
  cost       integer not null default 0 check (cost >= 0),
  status     text not null default 'started' check (status in ('started', 'succeeded', 'failed', 'refunded')),
  error      text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index ai_requests_user_time_idx on public.ai_requests (user_id, created_at desc);
create index ai_requests_robot_id_idx  on public.ai_requests (robot_id);

-- ---------------------------------------------------------------------
-- payments: ready for Paystack / Flutterwave later (switched OFF now)
-- ---------------------------------------------------------------------
create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  provider     text not null check (provider in ('paystack', 'flutterwave', 'manual')),
  reference    text not null unique,
  amount       numeric(12, 2) not null check (amount >= 0),
  currency     text not null default 'NGN',
  credits      integer not null check (credits > 0),
  status       text not null default 'pending' check (status in ('pending', 'success', 'failed')),
  raw_event    jsonb,
  created_at   timestamptz not null default now(),
  completed_at timestamptz
);
create index payments_user_id_idx on public.payments (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- Keep updated_at fresh automatically
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_updated_at     before update on public.profiles     for each row execute function public.set_updated_at();
create trigger robots_updated_at       before update on public.robots       for each row execute function public.set_updated_at();
create trigger app_settings_updated_at before update on public.app_settings for each row execute function public.set_updated_at();
