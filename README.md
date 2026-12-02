# MK Robot Builder

People describe a trading strategy, chat with an AI, and get a ready-to-use MetaTrader 5 Expert Advisor (`.mq5`).

| Part | Tool | Cost |
|---|---|---|
| Website | React + Vite + TypeScript + Tailwind, hosted on **Netlify** | Free |
| Database, login, file storage, server code | **Supabase** | Free |
| AI | **Anthropic Claude API**, called only from a Supabase Edge Function | Pay per use |
| Online payments (optional, OFF) | **Paystack** or **Flutterwave** | Per transaction |

## Build progress

- [x] **Phase 1**: project setup, database + security rules, register / login / forgot password
- [x] **Phase 2**: full landing page, user dashboard (credit bar, My Robots, robot page with Copy / Download .mq5, credit history, buy-credits contact, install guide)
- [x] **Phase 3**: AI robot builder: `ai-builder` Edge Function (streaming, auto-continue past the time limit), chat + Build robot, screenshots, error fixer, server-side credits with automatic refunds
- [x] **Phase 4**: admin panel at `/admin`: overview, users (search, edit, block, add/deduct credits), all robots (chat, screenshots, code), credit ledger with filters + CSV, settings (costs, model, system prompt), payments switch + contact details
- [x] **Phase 5**: online payment support, ready but switched OFF (credit packages, `payments-init`, Paystack + Flutterwave webhooks), go-live checklist

---

## Folder map

```
src/                         the website (React)
  pages/                     one file per page (dashboard/, admin/)
  components/                shared pieces (navbar, buttons, code viewer…)
  context/AuthContext.tsx    remembers who is logged in
  lib/                       Supabase connection, AI client, helpers
supabase/
  migrations/                ALL database SQL, run in order (000001 → 000006)
  functions/
    ai-builder/              talks to Claude (the only place the AI key is used)
    admin-users/             admin changes a user's login email
    payments-init/           starts an online payment (OFF until you switch it on)
    paystack-webhook/        Paystack tells us a payment succeeded
    flutterwave-webhook/     Flutterwave tells us a payment succeeded
    _shared/                 helpers used by the payment functions
  config.jsonc               Supabase CLI settings
  make_admin.sql             run by hand: make yourself admin / test credits
netlify.toml                 Netlify build settings + page redirect
.env.example                 template for your .env file
```

---

## Setup, step by step

### 0. Install the tools (once)
1. Install **Node.js 22 LTS** from https://nodejs.org.
2. Open PowerShell in this folder and install the packages:
   ```powershell
   npm install
   ```

> **Tip:** this project is inside OneDrive. OneDrive tries to sync the huge `node_modules` folder, which can make things slow. If it does, move the project to something like `C:\Projects\mk-robot-builder`.

### 1. Create a Supabase project
1. Go to https://supabase.com, sign up (free), click **New project**.
2. Name: `mk-robot-builder`. Choose a strong database password (save it somewhere safe). Pick the region closest to your users.
3. Wait ~2 minutes for it to be ready.

### 2. Create the database (run the migrations)
1. In Supabase, open **SQL Editor** → **New query**.
2. Open `supabase/migrations/20261202000001_tables.sql` in a text editor, copy everything, paste, click **Run**. You should see "Success".
3. Do the same, **in this order**, for:
   `..._000002_security.sql` → `..._000003_credits_and_storage.sql` → `..._000004_default_settings.sql` → `..._000005_admin_panel.sql` → `..._000006_payments.sql`.
   (Already ran some earlier? Just run the ones you haven't, in order. Never run one twice.)
4. Check: **Table Editor** shows `profiles`, `robots`, `messages`, `screenshots`, `credit_transactions`, `ai_requests`, `app_settings`, `payments`. **Storage** shows a private bucket called `screenshots`.

### 3. Auth settings in Supabase
1. **Authentication → URL Configuration**
   - *Site URL*: `http://localhost:5173` for now (change it to your Netlify URL when you go live).
   - *Redirect URLs*: add `http://localhost:5173/**` (later also `https://YOUR-SITE.netlify.app/**`).
2. **Authentication → Sign In / Providers → Email**: keep **Confirm email** ON.
3. Supabase's free built-in email sender only sends a few emails per hour: fine for testing, not for real users (see the go-live checklist).

### 4. Connect the website to Supabase
1. In Supabase click **Project Settings → API** (or the **Connect** button). Copy the **Project URL** and the **anon public** key.
2. Copy `.env.example` to a new file called `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```
3. Open `.env` and paste your two values. **Never** put the `service_role` key, the Anthropic key or a payment secret key in this file.

### 5. Run the website on your computer
```powershell
npm run dev
```
Open http://localhost:5173. (If you see "Almost there: connect Supabase", your `.env` values are missing or wrong; fix them and restart `npm run dev`.)

### 6. Make yourself admin
1. On the website, **register** with your own email and confirm it from your inbox.
2. In Supabase **SQL Editor**, run (with your email):
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```
   (Also in `supabase/make_admin.sql`.)
3. Log out and back in. You'll see an **Admin** link in the menu.

### 7. Deploy the server functions
You don't need Docker. In PowerShell, in this folder:

1. Log the CLI in to your Supabase account (opens your browser once):
   ```powershell
   npx supabase login
   ```
2. Connect this folder to your project. `YOUR_REF` is the part of your Project URL before `.supabase.co`:
   ```powershell
   npx supabase link --project-ref YOUR_REF
   ```
3. Deploy the AI builder:
   ```powershell
   npx supabase functions deploy ai-builder --no-verify-jwt --use-api
   ```
4. Deploy the admin helper (lets the admin change a user's login email):
   ```powershell
   npx supabase functions deploy admin-users --no-verify-jwt --use-api
   ```

`--no-verify-jwt` is safe: every function checks the login token (or the webhook signature) itself.
Now **New Robot** on your site says **"AI builder not configured yet"**. That's correct until step 8.

### 8. Add the Anthropic API key (when you have it)
1. Create a key at https://platform.claude.com (Settings → API keys) and add some credit to the account.
2. Save it **only** inside Supabase:
   ```powershell
   npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-your-key
   ```
   or in the dashboard: **Edge Functions → Secrets → Add new secret**.
3. Refresh the website. The "not configured" message disappears and building works. No redeploy needed.

**Time limit:** Supabase's free plan stops a function after 150 seconds. The builder saves its progress after 120 seconds and continues in a new part automatically, so long robots still finish. On a paid Supabase plan (400 seconds) you can let each part run longer:
```powershell
npx supabase secrets set AI_TIME_LIMIT_SECONDS=360
```
**Logs:** if something goes wrong, see Supabase → **Edge Functions → (function) → Logs**.

### 9. Deploy the website to Netlify
1. Put the project on GitHub (the `.gitignore` already keeps `.env` out).
2. On https://app.netlify.com: **Add new site → Import an existing project → GitHub** → pick the repo. Build settings come from `netlify.toml` automatically.
3. **Site configuration → Environment variables**: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (same values as your `.env`). Then **Deploys → Trigger deploy**.
4. Back in Supabase **Authentication → URL Configuration**: set Site URL to your Netlify URL and add `https://YOUR-SITE.netlify.app/**` to Redirect URLs.

---

## Going live: online payments (optional, later)

Online payment is **built but switched OFF**. While it's off, users see your WhatsApp/phone and you add credits by hand (Admin → Users → Add credits). Switch it on only when you're ready:

1. **Create a Paystack or Flutterwave business account** and get the **TEST** secret key first (`sk_test_...` for Paystack, `FLWSECK_TEST-...` for Flutterwave).
2. **Save the secrets in Supabase** (never in `.env` or Netlify):
   ```powershell
   npx supabase secrets set SITE_URL=https://YOUR-SITE.netlify.app
   ```
   For Paystack:
   ```powershell
   npx supabase secrets set PAYSTACK_SECRET_KEY=sk_test_xxx
   ```
   For Flutterwave (the hash is any long random text you make up; enter the same text in the Flutterwave dashboard in step 4):
   ```powershell
   npx supabase secrets set FLW_SECRET_KEY=FLWSECK_TEST-xxx FLW_SECRET_HASH=make-up-a-long-random-text
   ```
3. **Deploy the payment functions:**
   ```powershell
   npx supabase functions deploy payments-init --no-verify-jwt --use-api
   ```
   ```powershell
   npx supabase functions deploy paystack-webhook --no-verify-jwt --use-api
   ```
   ```powershell
   npx supabase functions deploy flutterwave-webhook --no-verify-jwt --use-api
   ```
4. **Set the webhook URL** in the provider's dashboard:
   - Paystack → Settings → API Keys & Webhooks → *Test Webhook URL*: `https://YOUR_REF.supabase.co/functions/v1/paystack-webhook`
   - Flutterwave → Settings → Webhooks: URL `https://YOUR_REF.supabase.co/functions/v1/flutterwave-webhook`, *Secret hash* = your `FLW_SECRET_HASH`.
5. **Admin → Payments:** set the currency and credit packages (e.g. 120 credits for ₦5,000), choose the provider, switch **ON**, save.
6. **Test with a test card** (the provider's docs list test cards). After paying you return to Credits, see "Payment received!", and the balance and ledger show "Online payment (…)". Also check Admin → Payments.
7. When everything works: replace the test key with the **live** key (`secrets set` again), set the **Live** webhook URL in the provider dashboard, and test once with a small real payment.

How it stays safe: the price always comes from the database (not the browser); the webhook checks the provider's signature **and** asks the provider's API again for the real amount; and each payment adds credits **only once**, even if the webhook arrives twice. Underpayments are marked failed and not credited.

---

## Go-live checklist

Work through this before telling real users about the site.

**Accounts and keys**
- [ ] Anthropic: API key saved as a Supabase secret (step 8). In the Claude Console, set a **monthly spend limit** and turn on usage alerts so a mistake can't run up a big bill.
- [ ] No secret anywhere in the code or on Netlify: only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are public. Search the project for `sk-` and `service_role` to be sure.
- [ ] Supabase database password saved in a password manager.

**Email and login**
- [ ] Custom SMTP set up (Supabase → Authentication → Emails → SMTP), e.g. Resend or Brevo with your own domain, so sign-up and password-reset emails arrive reliably.
- [ ] Site URL and Redirect URLs point to your real domain (step 9).
- [ ] Test the full flow on the live site: register → confirm email → log in → forgot password.

**Your domain (recommended)**
- [ ] Buy a domain and add it in Netlify → Domain management (HTTPS is automatic). Update Supabase Site URL / Redirect URLs and `SITE_URL` to it.

**Settings (Admin)**
- [ ] Admin → Settings: build / fix / chat costs, free credits for new users, rate limit, model (`claude-sonnet-5-5`).
- [ ] Admin → Payments: WhatsApp number, phone, message (e.g. your price per credit and bank details process).
- [ ] Do one full test build on the live site and compile the robot in MetaEditor.

**Legal**
- [ ] Have a lawyer in your country review **Terms**, **Privacy Policy** and **Risk Disclaimer** (`src/pages/Legal.tsx`). They are a template, not legal advice. Add your business name and contact email.
- [ ] Check what your country requires for selling digital services and for financial-trading-related products.

**Safety and backups**
- [ ] Supabase → Advisors (Security & Performance): fix anything marked as an error.
- [ ] Know where backups are: the free plan has limited backups, so export important data now and then (Admin → Credit transactions → Export CSV; Supabase → Database → Backups). Consider the Pro plan once you have paying users.
- [ ] Free-plan projects pause after a week with no activity. Open the site regularly, or upgrade once you have users.

**After launch**
- [ ] Check Admin → Overview and Edge Function logs regularly for failed builds.
- [ ] Watch your Anthropic usage vs. the credits you sell, and adjust prices in Admin → Settings if needed.

---

## Test checklists

### Phase 5 (payments, while OFF)
1. Run migration `000006_payments.sql`.
2. Admin → Payments: a **Credit packages** section with 3 example packages and a currency. Edit them and save; the preview on the right updates.
3. With the switch **OFF**, users only see your contact details under Credits → Buy credits. Nothing else changes.
4. (Later, in test mode) follow "Going live: online payments" above.

### Phase 4 (admin panel)
1. Log in as admin and open **Admin**.
2. **Overview:** numbers for users, robots, credits used today and this month.
3. **Users:** search by email or phone. Open a user: change phone, change email (they log in with the new one), set **Blocked** (they can't use the AI; you can't block yourself), **Add** and **Deduct** credits with a reason. Deducting more than they have is refused.
4. **Robots:** all robots; type an email with "@" to see one user's robots. Open one: chat, screenshots, AI requests, code with Download.
5. **Credit transactions:** filters and **Export CSV**.
6. **Settings:** change the build cost, save, and check the landing page and the Build button. Change it back.
7. As a normal user, open `/admin` directly: you are sent back to the dashboard.

### Phase 3 (AI builder)
1. **Before adding the key:** New Robot shows "AI builder not configured yet", buttons disabled, nothing crashes.
2. Give yourself credits (Admin → Users → Add credits), add the API key, refresh.
3. **Chat:** a vague strategy + **Send** → the AI asks short questions; credits don't change (chat is free by default).
4. **Build:** **Build robot** → "Planning…", code streams live, then the full file with **Copy** / **Download .mq5**; balance −10; history shows "Robot build".
5. **Screenshots:** PNG/JPG/WEBP up to 5 MB, max 5 per robot; a 6th image or a .gif gives a clear error.
6. **Refund:** set a wrong key (`npx supabase secrets set ANTHROPIC_API_KEY=wrong`), press Build → error, credits come back ("Refund: AI request failed"). Set the real key back.
7. **Fix an error:** paste MetaEditor errors on the Fix page → corrected file, 2 credits used.
8. Ask for something unrelated (a poem) → polite refusal.

### Phases 1 and 2 (site, login, dashboard)
1. Home page: all sections, dark theme with gold, works on a phone. Footer links open Terms, Privacy, Risk Disclaimer.
2. **Register** with empty fields / mismatched passwords / box not ticked → clear errors. Register properly → confirm email → Dashboard.
3. Wrong password → "Wrong email or password." **Forgot password** → email → set a new password.
4. Dashboard tabs: Overview, New Robot, Fix an error, My Robots, Credits, Install guide.

---

## How the security works (in plain words)

- **Row Level Security** is ON for every table: the database checks every request. Users see only their own rows; admins see everything.
- Users **cannot change their own credits or role**: the database refuses, even with hacking tools.
- Credits change only inside database functions that run as **one transaction** and always write the `credit_transactions` ledger: AI use (`start_ai_request` / `finish_ai_request`, automatic refunds on failure), admin changes (`admin_adjust_credits`, reason required), and online payments (`complete_payment`, once per payment).
- The AI key and payment keys live only in Supabase secrets. The browser never sees them.
- Max **20 AI requests per user per hour** (editable). Blocked users can't use the AI or start payments.
- The `screenshots` bucket is **private** (max 5 MB, png/jpg/webp). Only the owner and admins can view the images, through links that expire.
