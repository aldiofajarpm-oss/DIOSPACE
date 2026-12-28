import { useCallback, useEffect, useState, type FormEvent } from 'react'
import ActiveRooms, { type ActiveRoom } from '../components/ActiveRooms'
import { supabase } from '../lib/supabase'
import type { Account } from '../lib/data'
import Watch from './Watch'

type Own = { id: string; visibility: 'publik' | 'privat' | null; room_by: string | null }
const WRONG: Record<string, string> = { wrong: 'Sandi salah.', wait: 'Terlalu banyak salah. Coba lagi 15 menit lagi.', closed: 'Ruangan sudah ditutup.' }

export default function Ruangan({ account }: { account: Account }) {
  const [own, setOwn] = useState<Own | null>(null)
  const [inside, setInside] = useState(false)
  const [step, setStep] = useState<'' | 'buat' | 'privat' | 'masuk'>('')
  const [pin, setPin] = useState('')
  const [note, setNote] = useState('')

  const load = useCallback(async () => {
    const find = () => supabase.from('watch_rooms').select('id, visibility, room_by')
      .eq('space_id', account.spaceId!).eq('status', 'active').order('created_at').limit(1).maybeSingle()
    let res = await find()
    if (!res.error && !res.data) {
      await supabase.from('watch_rooms').insert({ space_id: account.spaceId!, created_by: account.me.id })
      res = await find()
    }
    if (res.error) return setNote(`${res.error.message} (sudah jalankan supabase/migrations/006_ruangan_publik.sql?)`)
    setOwn(res.data as Own | null)
  }, [account.spaceId, account.me.id])
  useEffect(() => { if (!inside) void load() }, [load, inside])

  function go(next: typeof step) { setStep(next); setPin(''); setNote('') }

  async function open(isOpen: boolean, password: string | null) {
    if (!own) return
    const { error } = await supabase.rpc('open_room', { p_room: own.id, p_open: isOpen, p_pin: password })
    if (error) return setNote(error.message)
    go('')
    if (!isOpen) return void load()
    // Ajak pasangan lewat chat.
    const chat = await supabase.from('conversations').select('id').eq('space_id', account.spaceId!).eq('conversation_type', 'direct').single()
    if (chat.data) await supabase.from('messages').insert({ conversation_id: chat.data.id, sender_id: account.me.id, body: 'Aku udah di ruang nonton, sini masuk 🎬' })
    setInside(true)
  }

  function enterMine(room: ActiveRoom) {
    if (!room.has_pin || own?.room_by === account.me.id) return setInside(true)
    go('masuk')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (step === 'privat') return void open(true, pin)
    const res = await supabase.rpc('join_room', { p_room: own!.id, p_pin: pin })
    if (res.error) return setNote(res.error.message)
    if (res.data !== 'ok') return setNote(WRONG[res.data as string] ?? 'Gagal masuk.')
    go('')
    setInside(true)
  }

  if (inside) return <Watch account={account} onExit={() => setInside(false)} />

  const btn = 'px-lg py-md rounded-lg bg-surface border border-border-subtle font-title text-title-md disabled:opacity-50'
  return (
    <div className="w-full max-w-[32rem] mx-auto p-lg flex flex-col gap-lg">
      <h1 className="font-headline text-headline-md">Ruangan</h1>
      {step === '' && <button type="button" className={btn} disabled={!own} onClick={() => go('buat')}>Buat ruangan</button>}
      {step === 'buat' && (
        <div className="grid grid-cols-2 gap-sm">
          <button type="button" className={btn} onClick={() => void open(true, null)}>🌍 Publik</button>
          <button type="button" className={btn} onClick={() => go('privat')}>🔒 Privat</button>
        </div>
      )}
      {(step === 'privat' || step === 'masuk') && (
        <form onSubmit={submit} className="flex gap-sm">
          <input autoFocus value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" autoComplete="off"
            placeholder="Sandi 4 angka" aria-label="Sandi ruangan" className="flex-1 min-w-0 px-md rounded-lg bg-surface border border-border-subtle text-[16px]" />
          <button type="submit" className={btn} disabled={pin.length !== 4}>{step === 'privat' ? 'Buat' : 'Masuk'}</button>
        </form>
      )}
      {step !== '' && <button type="button" className="self-start underline" onClick={() => go('')}>Batal</button>}
      {note && <p role="alert" className="text-body-sm">{note}</p>}
      <ActiveRooms meId={account.me.id} onMine={enterMine} />
      {own?.visibility && <button type="button" className="self-start underline" onClick={() => void open(false, null)}>Tutup ruangan kita</button>}
      <a href="/call" className={`${btn} text-center`}>Video call</a>
    </div>
  )
}
