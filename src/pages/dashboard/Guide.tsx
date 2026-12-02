import InstallGuide from '../../components/InstallGuide'
import { Alert } from '../../components/ui'

export default function Guide() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Install guide</h1>
        <p className="mt-1 text-sm text-zinc-400">How to put your robot into MetaTrader 5 (desktop, Windows). Takes about 2 minutes.</p>
      </div>
      <InstallGuide />
      <Alert kind="info">
        <strong>Tips:</strong> MetaTrader 5 on phones can't run robots: use the desktop app or a VPS. If the robot doesn't trade,
        check the "Experts" and "Journal" tabs at the bottom of MT5 for messages, and make sure the Algo Trading button is ON.
      </Alert>
      <Alert>
        Trading is risky and no profit is guaranteed. Always test every robot in the Strategy Tester and on a demo account first.
      </Alert>
    </div>
  )
}
