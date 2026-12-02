// Shown instead of crashing when the Supabase settings are missing.
export default function SetupMissing() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-12">
      <div className="card p-8">
        <h1 className="text-2xl font-bold text-gold-400">Almost there: connect Supabase</h1>
        <p className="mt-3 text-sm text-zinc-300">The website can't find its database settings yet.</p>
        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-zinc-300">
          <li>Copy the file <code className="text-gold-300">.env.example</code> and name the copy <code className="text-gold-300">.env</code></li>
          <li>Fill in <code className="text-gold-300">VITE_SUPABASE_URL</code> and <code className="text-gold-300">VITE_SUPABASE_ANON_KEY</code> from Supabase → Project Settings → API.</li>
          <li>Stop the dev server (Ctrl+C) and run <code className="text-gold-300">npm run dev</code> again.</li>
        </ol>
        <p className="mt-5 text-xs text-zinc-500">On Netlify: add the same two values under Site configuration → Environment variables, then redeploy.</p>
      </div>
    </div>
  )
}
