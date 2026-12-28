import { applyTheme, savedTheme, THEMES } from '../lib/theme'
import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import type { Account } from '../lib/data'
import Avatar, { BORDERS } from '../components/Avatar'

export default function Settings({ account, email, refresh }: { account: Account; email: string; refresh: () => Promise<void> }) {
  const [name, setName] = useState(account.me.display_name ?? '')
  const [message, setMessage] = useState('')
  const partner = account.partner!
  const [borderNote, setBorderNote] = useState('')
  const [theme, setTheme] = useState(savedTheme)

  async function save(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.from('profiles').update({ display_name: name.trim() }).eq('id', account.me.id)
    setMessage(error ? error.message : 'Tersimpan.')
    if (!error) await refresh()
  }
  async function pickBorder(border: string | null) {
    const { error } = await supabase.from('profiles').update({ avatar_border: border }).eq('id', account.me.id)
    // PGRST204 / 42703: kolom avatar_border belum ada di database.
    setBorderNote(!error ? 'Bingkai tersimpan.'
      : ['PGRST204', '42703'].includes(error.code) ? 'Bingkai belum aktif. Jalankan supabase/migrations/003_bingkai_dan_kunci.sql di Supabase SQL Editor.'
      : `Gagal menyimpan bingkai: ${error.message}`)
    if (!error) await refresh()
  }
  async function unpair() {
    if (!window.confirm(`Putuskan hubungan dengan ${partner.display_name}? Riwayat disimpan sebagai arsip dan tidak bisa dibuka lagi dari aplikasi.`)) return
    const { error } = await supabase.rpc('leave_space')
    if (error) setMessage(error.message)
    else await refresh()
  }

  const card = 'bg-surface border border-border-subtle rounded-md p-lg md:p-xl flex flex-col gap-lg'
  const input = 'w-full px-md py-sm rounded-md bg-surface-elevated border border-border-subtle text-on-surface font-body text-body-md'
  return (
    <>
      <div className="p-lg md:p-2xl flex flex-col gap-xl w-full max-w-7xl">
        <h1 className="font-headline text-headline-lg">Settings</h1>
        <form onSubmit={save} className={card}>
          <h2 className="font-headline text-headline-md">Account profile</h2>
          <div className="flex items-center gap-md">
            <Avatar profile={account.me} className="w-12 h-12" />
            <span className="font-body text-body-sm text-on-surface-muted truncate">{email}</span>
          </div>
          <label className="flex flex-col gap-xs font-label text-label-md">
            Display name
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} className={input} />
          </label>
          <button type="submit" disabled={!name.trim()} className="self-start px-lg py-sm rounded-md bg-primary text-on-primary font-label text-label-lg">Simpan</button>
        </form>
        <section className={card}>
          <h2 className="font-headline text-headline-md">Tema aplikasi</h2>
          <div className="grid grid-cols-4 gap-sm">
            {THEMES.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={theme === id} onClick={() => { applyTheme(id); setTheme(id) }}
                className="flex min-w-0 flex-col items-center gap-xs p-xs rounded-md border border-transparent aria-pressed:border-primary">
                {id ? <img src={`/wallpapers/${id}.jpg`} alt="" className="w-full aspect-[9/16] rounded-sm object-cover" />
                  : <span className="w-full aspect-[9/16] rounded-sm bg-[#111215]" />}
                <span className="font-label text-label-md">{label}</span>
              </button>
            ))}
          </div>
        </section>
        <section className={card}>
          <h2 className="font-headline text-headline-md">Bingkai avatar</h2>
          {borderNote && <p role="status" className="font-body text-body-sm">{borderNote}</p>}
          <div className="grid grid-cols-3">
            {[null, ...Object.keys(BORDERS)].map((id) => (
              <button key={id ?? 'polos'} type="button" aria-pressed={(account.me.avatar_border ?? null) === id}
                onClick={() => void pickBorder(id)} className="flex min-w-0 flex-col items-center gap-sm py-sm rounded-md border border-transparent aria-pressed:border-primary">
                <span className="flex h-28 items-center justify-center"><Avatar profile={{ ...account.me, avatar_border: id }} className="w-11 h-11" /></span>
                <span className="font-label text-label-md">{id ? BORDERS[id].label : 'Polos'}</span>
              </button>
            ))}
          </div>
        </section>
        <section className={card}>
          <h2 className="font-headline text-headline-md">Partner connection</h2>
          <div className="flex items-center gap-md p-lg rounded-md bg-surface-elevated border border-border-subtle">
            <Avatar profile={partner} className="w-12 h-12" />
            <div className="flex flex-col gap-xs min-w-0">
              <span className="font-title text-title-md truncate">{partner.display_name}</span>
              <span className="font-body text-body-sm text-on-surface-muted">Terhubung sejak {new Date(partner.joinedAt).toLocaleDateString('id-ID', { dateStyle: 'medium' })}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-md">
            <button type="button" onClick={unpair} className="px-lg py-sm rounded-md bg-error text-on-error font-label text-label-lg">Unpair account</button>
            <button type="button" onClick={() => supabase.auth.signOut()} className="px-lg py-sm rounded-md bg-surface-elevated border border-border-subtle font-label text-label-lg">Keluar</button>
          </div>
        </section>
        {message && <p role="status" className="font-body text-body-sm">{message}</p>}
      </div>
    </>
  )
}
