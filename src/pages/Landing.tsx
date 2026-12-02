import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { creditsLabel, usePublicSettings } from '../lib/settings'
import BuyCredits from '../components/BuyCredits'

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */

function SectionTitle({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-400">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
      {text && <p className="mt-4 text-zinc-400">{text}</p>}
    </div>
  )
}

function Icon({ d }: { d: string }) {
  return (
    <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-gold-400/25 bg-gold-400/10 text-gold-400">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={d} />
      </svg>
    </span>
  )
}

/** The fake chat + code window in the hero */
function HeroPreview() {
  return (
    <div className="relative min-w-0">
      <div className="absolute -inset-6 rounded-[2rem] bg-gold-400/10 blur-3xl" aria-hidden />
      <div className="relative overflow-hidden rounded-2xl border border-ink-700 bg-ink-900 shadow-2xl shadow-black/60">
        <div className="flex items-center gap-1.5 border-b border-ink-700 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-ink-600" />
          <span className="h-2.5 w-2.5 rounded-full bg-ink-600" />
          <span className="h-2.5 w-2.5 rounded-full bg-ink-600" />
          <span className="ml-3 text-xs text-zinc-500">New Robot</span>
        </div>
        <div className="space-y-3 p-4 text-[13px]">
          <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-gold-400 px-4 py-2.5 text-ink-950">
            Buy when the 20 EMA crosses above the 50 EMA on H1 and RSI is above 50. Sell the opposite. Risk 1% per trade.
          </div>
          <div className="max-w-[90%] rounded-2xl rounded-bl-md border border-ink-700 bg-ink-850 px-4 py-2.5 text-zinc-300">
            Got it. Two quick questions: <br />
            1. Stop loss? <span className="text-zinc-500">(suggested: 1.5 × ATR)</span><br />
            2. Take profit? <span className="text-zinc-500">(suggested: 2 × stop loss)</span>
          </div>
          <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-gold-400 px-4 py-2.5 text-ink-950">Use your suggestions 👍</div>
          <div className="overflow-hidden rounded-xl border border-ink-700 bg-[#0d0d12]">
            <div className="flex items-center justify-between border-b border-ink-700 px-3 py-2">
              <span className="font-mono text-[11px] text-zinc-400">EMA_Cross_RSI.mq5</span>
              <span className="rounded-md bg-gold-400 px-2 py-0.5 text-[11px] font-semibold text-ink-950">Download .mq5</span>
            </div>
            <pre className="overflow-hidden px-3 py-2 font-mono text-[11px] leading-5 text-zinc-400">
<span className="text-gold-300">#include</span> {'<Trade\\Trade.mqh>'}{'\n'}
<span className="text-gold-300">input group</span> <span className="text-emerald-300">"Risk Management"</span>{'\n'}
<span className="text-sky-300">input double</span> InpRiskPercent = 1.0; <span className="text-zinc-600">// Risk per trade (%)</span>{'\n'}
<span className="text-sky-300">input double</span> InpDailyLossPct = 3.0; <span className="text-zinc-600">// Daily loss limit (%)</span>{'\n'}
<span className="text-sky-300">input int</span>    InpMaxSpread = 25; <span className="text-zinc-600">// Max spread (points)</span>
            </pre>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Content                                                             */
/* ------------------------------------------------------------------ */

const STEPS = [
  { n: '01', title: 'Describe your strategy', text: 'Type your rules in plain words, or upload up to 5 chart screenshots. No coding needed.', d: 'M4 6h16M4 12h10M4 18h7' },
  { n: '02', title: 'AI builds your robot', text: 'The AI asks short questions if something is unclear, then writes a complete MQL5 Expert Advisor.', d: 'M12 3v3m0 12v3M3 12h3m12 0h3M6 6l2 2m8 8l2 2M6 18l2-2m8-8l2-2M12 9a3 3 0 110 6 3 3 0 010-6z' },
  { n: '03', title: 'Download the .mq5', text: 'Copy or download the file, put it in your MT5 Experts folder and compile with F7.', d: 'M12 4v11m0 0l-4-4m4 4l4-4M5 20h14' },
  { n: '04', title: 'Test on demo', text: 'Run it in the Strategy Tester and on a demo account first. Refine it by chatting again.', d: 'M4 19V5m0 14h16M8 15l3-4 3 2 5-6' },
]

const FEATURES = [
  { title: 'Risk management built in', text: 'Stop loss on every trade, risk % or fixed lot, daily loss limit, equity stop and max open trades.', d: 'M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z' },
  { title: 'Reads your chart screenshots', text: 'Upload charts with your indicators and drawings. The AI uses them to understand your setup.', d: 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5' },
  { title: 'Compile-ready code', text: 'One complete file using CTrade, a unique magic number and clean input groups in plain English.', d: 'M8 8l-4 4 4 4m8-8l4 4-4 4M14 5l-4 14' },
  { title: 'On-chart dashboard', text: 'See status, open trades, wins/losses and today’s profit/loss right on your chart.', d: 'M4 5h16v11H4zM8 20h8M12 16v4' },
  { title: 'Built-in error fixer', text: 'Got a MetaEditor error? Paste it in and get a corrected file back for fewer credits.', d: 'M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.5 2.5-2.4-.6-.6-2.4 2.5-2.5z' },
  { title: 'Smart broker checks', text: 'Spread filter and broker minimum stop-distance checks to avoid rejected orders.', d: 'M5 13l4 4L19 7' },
  { title: 'Your robot library', text: 'Every robot you build is saved in “My Robots”, ready to download again anytime.', d: 'M4 7h16M4 12h16M4 17h16' },
  { title: 'Chat to refine', text: 'Change the rules, add a trailing stop or trading hours: just ask, and get a new version.', d: 'M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z' },
]

const FAQ = [
  { q: 'Do I need to know how to code?', a: 'No. You describe your strategy in plain words (or with screenshots) and the AI writes the MQL5 code. You only need to copy the file into MetaTrader 5 and compile it with F7. Our install guide shows every click.' },
  { q: 'Will the robot make me money?', a: 'No one can promise that. A robot only follows the rules you give it, and many strategies lose money. Always test in the Strategy Tester and on a demo account first, and only trade money you can afford to lose.' },
  { q: 'Which platform does it work with?', a: 'MetaTrader 5 (MT5) only. The files are .mq5 Expert Advisors. MetaTrader 4 is not supported.' },
  { q: 'What if the code shows errors when I compile?', a: 'Paste the error messages from MetaEditor into “Fix an error”. The AI returns a corrected file. This costs fewer credits than a new build.' },
  { q: 'How do credits work?', a: 'Each new robot build and each error fix uses credits. The current prices are shown in the pricing section above. If the AI fails to answer, your credits are refunded automatically.' },
  { q: 'Who can see my strategy?', a: 'Other users can never see your data. The site administrator can view strategies, chats, screenshots and generated robots for support and quality checks. See the Privacy Policy for details.' },
  { q: 'Can I edit the robot myself?', a: 'Yes. You get the full source code. You can change it in MetaEditor, or ask the AI to change it for you.' },
]

/* ------------------------------------------------------------------ */

export default function Landing() {
  const { session } = useAuth()
  const { settings } = usePublicSettings()
  const ctaTo = session ? '/dashboard/new' : '/register'

  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(ellipse_at_top,rgba(232,184,74,0.16),transparent_62%)]" aria-hidden />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pb-20 pt-16 sm:pt-24 lg:grid-cols-[1.05fr_1fr]">
          <div className="min-w-0 text-center lg:text-left">
            <p className="mb-6 inline-block rounded-full border border-gold-400/30 bg-gold-400/10 px-4 py-1 text-xs font-medium text-gold-300">
              AI-built MetaTrader 5 Expert Advisors
            </p>
            <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-6xl">
              Describe your strategy.
              <br />
              <span className="bg-gradient-to-r from-gold-300 to-gold-500 bg-clip-text text-transparent">Download your robot.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-base text-zinc-400 sm:text-lg lg:mx-0">
              Explain your trading idea in plain words or upload chart screenshots. Chat with our AI and get a
              ready-to-compile MT5 Expert Advisor (.mq5) with risk management built in.
            </p>
            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
              <Link to={ctaTo} className="btn-gold px-8 py-3 text-base">
                {session ? 'Build a robot' : 'Build my first robot'}
              </Link>
              <a href="#how" className="btn-ghost px-8 py-3 text-base">How it works</a>
            </div>
            <p className="mt-5 text-xs text-zinc-500">No coding needed · Works with MetaTrader 5 · Always test on demo first</p>
          </div>
          <HeroPreview />
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how" className="scroll-mt-20 border-t border-ink-800 bg-ink-900/40 py-20">
        <div className="mx-auto max-w-6xl px-4">
          <SectionTitle eyebrow="How it works" title="From idea to robot in four steps" />
          <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <li key={s.n} className="card relative p-6">
                <span className="absolute right-5 top-5 font-display text-3xl font-extrabold text-ink-700">{s.n}</span>
                <Icon d={s.d} />
                <h3 className="mt-5 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-zinc-400">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-6xl px-4">
          <SectionTitle
            eyebrow="What every robot includes"
            title="Built like a pro would build it"
            text="Every Expert Advisor follows the same safety-first rules, even if you forget to ask."
          />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="card p-6 transition hover:border-gold-400/40">
                <Icon d={f.d} />
                <h3 className="mt-5 font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm text-zinc-400">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PRICING */}
      <section id="pricing" className="scroll-mt-20 border-t border-ink-800 bg-ink-900/40 py-20">
        <div className="mx-auto max-w-6xl px-4">
          <SectionTitle eyebrow="Pricing" title="Simple credits. Pay only for what you build." />
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            <div className="card relative border-gold-400/50 p-7 shadow-lg shadow-gold-400/5">
              <span className="absolute -top-3 left-7 rounded-full bg-gold-400 px-3 py-0.5 text-xs font-semibold text-ink-950">Main</span>
              <h3 className="text-lg font-semibold">New robot build</h3>
              <p className="mt-4 font-display text-4xl font-bold text-gold-400">{creditsLabel(settings.build_cost)}</p>
              <p className="mt-3 text-sm text-zinc-400">A complete, compile-ready Expert Advisor from your strategy.</p>
            </div>
            <div className="card p-7">
              <h3 className="text-lg font-semibold">Error fix</h3>
              <p className="mt-4 font-display text-4xl font-bold text-zinc-100">{creditsLabel(settings.fix_cost)}</p>
              <p className="mt-3 text-sm text-zinc-400">Paste MetaEditor errors and get a corrected file.</p>
            </div>
            <div className="card p-7">
              <h3 className="text-lg font-semibold">Chat questions</h3>
              <p className="mt-4 font-display text-4xl font-bold text-zinc-100">{creditsLabel(settings.chat_cost)}</p>
              <p className="mt-3 text-sm text-zinc-400">Follow-up messages that don’t build new code.</p>
            </div>
          </div>
          <ul className="mx-auto mt-8 flex max-w-3xl flex-wrap justify-center gap-x-8 gap-y-2 text-sm text-zinc-400">
            <li>✓ Automatic refund if the AI fails</li>
            <li>✓ Download your robots again anytime</li>
            {settings.starting_credits > 0 && <li>✓ {settings.starting_credits} free credits when you sign up</li>}
          </ul>
          <div className="mx-auto mt-10 max-w-xl">
            <BuyCredits settings={settings} />
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-3xl px-4">
          <SectionTitle eyebrow="FAQ" title="Questions, answered" />
          <div className="mt-10 space-y-3">
            {FAQ.map((f) => (
              <details key={f.q} className="card group p-0 open:border-gold-400/40">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-medium text-zinc-100 [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span className="text-xl leading-none text-gold-400 transition group-open:rotate-45">+</span>
                </summary>
                <p className="px-5 pb-5 text-sm leading-relaxed text-zinc-400">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 pb-20">
        <div className="mx-auto max-w-5xl overflow-hidden rounded-3xl border border-gold-400/30 bg-[radial-gradient(ellipse_at_top_left,rgba(232,184,74,0.18),transparent_60%)] bg-ink-900 p-10 text-center sm:p-14">
          <h2 className="text-3xl font-bold sm:text-4xl">Ready to build your first robot?</h2>
          <p className="mx-auto mt-4 max-w-xl text-zinc-400">Describe your strategy today. Test it on demo tonight.</p>
          <Link to={ctaTo} className="btn-gold mt-8 px-8 py-3 text-base">
            {session ? 'Go to builder' : 'Create free account'}
          </Link>
        </div>
      </section>
    </>
  )
}
