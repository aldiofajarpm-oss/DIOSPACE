import ActiveRooms from '../components/ActiveRooms'
import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { clearInvite, inviteLink, pendingInvite } from '../lib/invite'
import type { Account } from '../lib/data'

export default function Pair({ account, refresh }: { account: Account; refresh: () => Promise<void> }) {
  const [code, setCode] = useState(pendingInvite)
  const [link, setLink] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function createInvite() {
    setBusy(true); setMessage('')
    const { data, error } = await supabase.rpc('create_space_invite', {})
    if (error) setMessage(error.message)
    else { setLink(inviteLink(data[0].invite_token)); await refresh() }
    setBusy(false)
  }
  async function accept(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setMessage('')
    const token = code.trim().replace(/^.*#code=/, '')
    const { error } = await supabase.rpc('accept_space_invite', { p_token: token })
    if (error) setMessage(error.message)
    else { clearInvite(); await refresh() }
    setBusy(false)
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setMessage('Link disalin.') }
    catch { setMessage('Tidak bisa menyalin otomatis. Salin link secara manual.') }
  }

  async function share() {
    // Batal dari lembar bagikan bukan error.
    try { await navigator.share({ title: 'DIO SPACE', url: link }) } catch { /* dibatalkan */ }
  }

  const card = 'bg-surface border border-border-subtle rounded-lg p-xl flex flex-col gap-md'
  const primary = 'w-full px-lg py-md rounded-full bg-primary text-on-primary font-label text-label-lg disabled:opacity-60'
  const input = 'w-full px-md py-sm rounded-md bg-surface-elevated border border-border-subtle text-on-surface font-body text-body-md'
  return (
    <div className="min-h-dvh flex items-center justify-center p-lg">
      <div className="w-full max-w-[28rem] flex flex-col gap-lg">
        <h1 className="font-headline text-headline-lg text-on-surface">Hubungkan pasanganmu</h1>
        <ActiveRooms meId={account.me.id} />
        <section className={card}>
          <h2 className="font-title text-title-md">Undang pasangan</h2>
          <p className="font-body text-body-sm text-on-surface-muted">
            {account.spaceId ? 'Space kamu menunggu pasangan. Membuat link baru membatalkan link lama.' : 'Buat link sekali pakai, berlaku 72 jam.'}
          </p>
          <button type="button" onClick={createInvite} disabled={busy} className={primary}>Buat link undangan</button>
          {link && (
            <>
              <input readOnly value={link} aria-label="Link undangan" className={input} onFocus={(e) => e.target.select()} />
              {'share' in navigator && <button type="button" onClick={share} className={primary}>Bagikan ke pasangan</button>}
              <button type="button" onClick={copy} className="font-label text-label-lg text-on-surface underline">Salin link</button>
            </>
          )}
        </section>
        <form onSubmit={accept} className={card}>
          <h2 className="font-title text-title-md">Punya undangan?</h2>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Tempel link atau kode" aria-label="Kode undangan" className={input} />
          <button type="submit" disabled={busy || !code.trim()} className={primary}>Gabung</button>
        </form>
        {message && <p role="status" className="font-body text-body-sm text-on-surface">{message}</p>}
        <button type="button" onClick={() => supabase.auth.signOut()} className="font-label text-label-md text-on-surface-muted underline">
          Keluar ({account.me.display_name})
        </button>
      </div>
    </div>
  )
}
