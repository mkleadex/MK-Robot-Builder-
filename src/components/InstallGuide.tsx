const STEPS: { title: string; body: string }[] = [
  { title: 'Download your robot', body: 'Click "Download .mq5" to save the file on your computer.' },
  { title: 'Open the Experts folder', body: 'In MetaTrader 5 click File → Open Data Folder, then open MQL5 → Experts. Copy the .mq5 file into this folder.' },
  { title: 'Compile it', body: 'In MetaTrader 5 press F4 (or click the IDE button) to open MetaEditor. Open your file and press F7. You should see "0 errors". If you see errors, paste them into "Fix an error".' },
  { title: 'Find it in Navigator', body: 'Back in MetaTrader 5, open the Navigator (Ctrl+N). Right-click "Expert Advisors" → Refresh. Your robot appears in the list.' },
  { title: 'Attach it to a chart', body: 'Open the chart for the right symbol and timeframe, then drag the robot onto it. Check the Inputs tab and change settings if you want.' },
  { title: 'Allow Algo Trading', body: 'In the robot window tick "Allow Algo Trading" and click OK. Make sure the "Algo Trading" button in the top toolbar is green/ON.' },
  { title: 'Test on DEMO first', body: 'Run it in the Strategy Tester (Ctrl+R) and on a demo account for a while before ever using real money.' },
]

/** Step-by-step: how to install a .mq5 robot in MetaTrader 5. */
export default function InstallGuide({ compact = false }: { compact?: boolean }) {
  return (
    <ol className={`grid gap-3 ${compact ? '' : 'sm:grid-cols-2'}`}>
      {STEPS.map((s, i) => (
        <li key={s.title} className="flex gap-4 rounded-xl border border-ink-700 bg-ink-850 p-4">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold-400/15 font-display text-sm font-bold text-gold-400">
            {i + 1}
          </span>
          <div>
            <p className="font-semibold text-zinc-100">{s.title}</p>
            <p className="mt-1 text-sm text-zinc-400">{s.body}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}
