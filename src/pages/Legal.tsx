import type { ReactNode } from 'react'

// NOTE: These texts are a starting template, not legal advice.
// Have a lawyer in your country review them before you go live.

const UPDATED = '2 December 2026'

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="mt-2 text-sm text-zinc-500">Last updated: {UPDATED}</p>
      <div className="mt-8 space-y-6 text-sm leading-relaxed text-zinc-300 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">
        {children}
      </div>
    </article>
  )
}

export function Terms() {
  return (
    <LegalPage title="Terms of Service">
      <p>By creating an account or using MK Robot Builder ("the Service") you agree to these Terms. If you do not agree, do not use the Service.</p>
      <h2>1. What the Service does</h2>
      <p>The Service uses artificial intelligence to generate MetaTrader 5 Expert Advisor source code (.mq5 files) based on the strategy you describe. Generated code may contain mistakes. You are responsible for reviewing, compiling and testing it before use.</p>
      <h2>2. Not financial advice</h2>
      <p>Nothing on the Service is investment, financial or trading advice. We do not tell you what or when to trade. Read our Risk Disclaimer.</p>
      <h2>3. Your account</h2>
      <ul>
        <li>You must give a real email and phone number and keep your password safe.</li>
        <li>You must be at least 18 years old and allowed to trade in your country.</li>
        <li>We may block accounts that abuse the Service, try to bypass credit limits or break these Terms.</li>
      </ul>
      <h2>4. Credits</h2>
      <p>Building robots, fixing errors and some chat messages use credits. Prices in credits are shown in your dashboard and may change. Credits are deducted when a request starts and refunded automatically if the AI request fails. Credits have no cash value and are non-refundable except where required by law.</p>
      <h2>5. Acceptable use</h2>
      <p>You may only use the Service to design and fix trading robots. Do not upload illegal content, content you do not have the right to share, or attempt to attack, overload or reverse-engineer the Service.</p>
      <h2>6. Ownership of generated code</h2>
      <p>You may use, change and run the robots generated for you. You are responsible for how you use them.</p>
      <h2>7. No warranty and limitation of liability</h2>
      <p>The Service is provided "as is". To the maximum extent allowed by law, we are not liable for any trading losses, lost profits, or damages from using the Service or any generated robot.</p>
      <h2>8. Changes</h2>
      <p>We may update these Terms. Continued use after changes means you accept the new Terms.</p>
    </LegalPage>
  )
}

export function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <h2>1. What we collect</h2>
      <ul>
        <li>Account details: your email address, phone number and encrypted password.</li>
        <li>Everything you submit to build robots: strategy descriptions, chat messages and prompts, uploaded chart screenshots, pasted compile errors, and the robots (.mq5 code) generated for you.</li>
        <li>Credit balance and credit transaction history, and payment records if online payments are enabled.</li>
        <li>Basic technical data such as request times, used for security and rate limiting.</li>
      </ul>
      <h2>2. Who can see your data</h2>
      <p className="rounded-xl border border-gold-400/40 bg-gold-400/10 p-4 text-gold-100">
        <strong>Important:</strong> The administrator of MK Robot Builder can view your strategies, prompts and chat history,
        uploaded screenshots, generated robots, and your account and credit details. This is used for support,
        quality checks, fraud prevention and improving the Service. Do not submit anything you want to keep secret from the administrator.
      </p>
      <p>Other users cannot see your data.</p>
      <h2>3. Service providers</h2>
      <p>To run the Service, your data is processed by: Supabase (database, login and file storage), Netlify (website hosting), and Anthropic (the AI that reads your messages and screenshots to write the code). If online payments are switched on, Paystack or Flutterwave will process payment details; we never see your card number.</p>
      <h2>4. How we use your data</h2>
      <p>To create your account, build and store your robots, manage credits, prevent abuse, and contact you about your account. We do not sell your personal data.</p>
      <h2>5. Security</h2>
      <p>Data is protected with access rules so each user can only access their own records. Screenshots are kept in private storage and shown only through short-lived secure links.</p>
      <h2>6. Keeping and deleting data</h2>
      <p>We keep your data while your account is active. You can ask the administrator to delete your account and data at any time.</p>
      <h2>7. Contact</h2>
      <p>For privacy questions, contact the administrator using the contact details shown in your dashboard.</p>
    </LegalPage>
  )
}

export function RiskDisclaimer() {
  return (
    <LegalPage title="Risk Disclaimer">
      <p className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-red-100">
        <strong>Trading is risky. You can lose some or all of the money you trade with. No profit is promised.</strong>
      </p>
      <ul>
        <li>Trading forex, CFDs, indices, commodities, crypto and other leveraged products carries a high level of risk and is not suitable for everyone.</li>
        <li>Robots built with MK Robot Builder are tools that follow the rules you give them. They do not guarantee profit, and they can and do lose money.</li>
        <li>AI-generated code can contain errors. A robot may behave differently from what you expected.</li>
        <li>Backtest and Strategy Tester results, past performance and demo results do not guarantee future results. Live conditions (spread, slippage, broker execution, internet or VPS problems) can change results.</li>
        <li><strong>Always test every robot in the MT5 Strategy Tester and on a DEMO account first</strong>, for long enough to understand how it behaves, before using real money.</li>
        <li>Only trade with money you can afford to lose. Consider getting advice from an independent, licensed financial adviser.</li>
        <li>MK Robot Builder is not a broker, does not hold your funds, and does not give investment advice. You alone are responsible for your trading decisions and results.</li>
      </ul>
    </LegalPage>
  )
}
