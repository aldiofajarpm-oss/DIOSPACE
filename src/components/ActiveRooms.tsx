import { useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { navigate } from '../lib/router'
import Avatar from './Avatar'
import type { Profile } from '../lib/data'

export type ActiveRoom = { id: string; mine: boolean; joined: boolean; has_pin: boolean; is_public: boolean; active: number; owners: Profile[] }

export function Contact({ profile, title, note, badges, onClick }: { profile: Profile; title: string; note?: string; badges?: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick} className="w-full flex items-center gap-md px-md text-left border-b border-border-subtle last:border-b-0">
      <span className="flex w-24 h-24 shrink-0 items-center justify-center"><Avatar profile={profile} className="w-11 h-11" /></span>
      <span className="flex-1 min-w-0">
        <span className="flex flex-wrap items-center gap-1 font-title text-title-md"><span className="max-w-full truncate">{title}</span>{badges}</span>
        {note && <span className="block truncate font-body text-body-sm text-on-surface-muted">{note}</span>}
      </span>
      {onClick && <span aria-hidden="true">›</span>}
    </button>
  )
}

export default function ActiveRooms({ meId, onMine }: { meId: string; onMine?: (room: ActiveRoom) => void }) {
  const [rooms, setRooms] = useState<ActiveRoom[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    const load = () => void supabase.rpc('active_rooms').then(({ data, error }) => {
      setError(!error ? '' : error.code === 'PGRST202' ? 'Jalankan supabase/migrations/006_ruangan_publik.sql di Supabase.' : error.message)
      if (!error) setRooms(data as ActiveRoom[])
    })
    load()
    const t = window.setInterval(load, 5000)
    return () => window.clearInterval(t)
  }, [])
  return (
    <section aria-label="Ruangan aktif" className="flex flex-col gap-sm">
      <h2 className="font-title text-title-md">Ruangan aktif</h2>
      <div className="rounded-lg bg-surface border border-border-subtle">
        {error ? <p role="alert" className="p-lg text-body-sm">{error}</p>
          : !rooms.length ? <p className="p-lg text-body-sm text-on-surface-muted">Belum ada ruangan yang aktif.</p>
          : rooms.map((r) => {
            const face = r.owners.find((o) => o.id !== meId) ?? r.owners[0]
            return <Contact key={r.id} profile={face}
              title={r.mine ? 'Ruangan kita' : r.owners.map((o) => o.display_name || '?').join(' & ')}
              note={`🟢 ${r.active} sedang menonton${r.has_pin ? ' · 🔒 privat' : ' · publik'}`}
              onClick={() => (r.mine && onMine ? onMine(r) : navigate(r.mine ? '/watch' : `/room/${r.id}`))} />
          })}
      </div>
    </section>
  )
}
