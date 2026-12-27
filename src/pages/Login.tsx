import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { pendingInvite } from '../lib/invite'

export default function Login() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(
    () => new URLSearchParams(window.location.search).get('error_description') ?? '',
  )
  async function signIn() {
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } },
    })
    if (error) { setError(error.message); setBusy(false) }
  }
  return (
    <div className="min-h-dvh flex items-center justify-center p-xl">
      <div className="w-full max-w-[24rem] flex flex-col items-center gap-lg text-center">
        <div className="w-20 h-20 rounded-lg bg-primary text-on-primary flex items-center justify-center">
          <span className="material-symbols-outlined" style={{ fontSize: 44, fontVariationSettings: "'FILL' 1" }} aria-hidden="true">play_arrow</span>
        </div>
        <h1 className="font-headline text-display-lg-mobile text-on-surface">DIO SPACE</h1>
        <p className="font-body text-body-md text-on-surface-muted">
          {pendingInvite() ? 'Kamu diundang pasanganmu. Masuk untuk menerima undangan.' : 'Closer, Even Apart.'}
        </p>
        <button type="button" onClick={signIn} disabled={busy} className="w-full mt-xl px-lg py-lg rounded-full bg-primary text-on-primary font-label text-label-lg disabled:opacity-60">
          {busy ? 'Membuka Google…' : 'Masuk dengan Google'}
        </button>
        {error && <p role="alert" className="font-body text-body-sm text-error">{error}</p>}
      </div>
    </div>
  )
}
