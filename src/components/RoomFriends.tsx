import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import Avatar from './Avatar'
import type { Profile } from '../lib/data'
import type { Room } from '../lib/watch'

export type RoomView = Omit<Room, 'id'> & {
  now: string
  has_pin: boolean
  people: (Profile & { guest: boolean })[]
  messages: { id: number; sender_id: string; name: string | null; body: string }[]
}

export const roomError = (e: { code?: string; message: string }) =>
  e.code === 'PGRST202' ? 'Fitur tamu belum aktif. Jalankan supabase/migrations/004_tamu_ruangan.sql di Supabase.' : e.message

// Cek ruangan tiap 3 detik. view null = belum punya akses.
export function useRoomView(roomId: string | undefined, present: boolean) {
  const [view, setView] = useState<RoomView | null | undefined>(undefined)
  const [error, setError] = useState('')
  const reload = useCallback(async () => {
    if (!roomId) return
    const res = await supabase.rpc('room_view', { p_room: roomId, p_present: present })
    if (res.error) return setError(roomError(res.error))
    setError('')
    setView(res.data as RoomView | null)
  }, [roomId, present])
  useEffect(() => {
    void reload()
    const t = window.setInterval(() => void reload(), 3000)
    return () => window.clearInterval(t)
  }, [reload])
  return { view, error, reload }
}

export default function RoomFriends({ roomId, meId, view, reload }: { roomId: string; meId: string; view: RoomView; reload: () => Promise<unknown> }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  async function send(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    const res = await supabase.rpc('send_room_message', { p_room: roomId, p_body: text })
    if (res.error) return setError(roomError(res.error))
    setText('')
    setError('')
    await reload()
  }
  return (
    <section aria-label="Teman di ruangan" className="flex flex-col gap-sm p-md rounded-2xl bg-black/50 border border-rose-300/20">
      <p className="font-label text-label-lg">🟢 Aktif di ruangan: {view.people.length}</p>
      <ul className="flex gap-3xl overflow-x-auto px-xl">
        {view.people.map((p) => (
          <li key={p.id} className="flex w-24 shrink-0 flex-col items-center">
            <div className="flex h-28 items-center justify-center"><Avatar profile={p} className="w-12 h-12" /></div>
            <span className="max-w-full truncate font-label text-label-md">{p.id === meId ? 'Kamu' : p.display_name}</span>
          </li>
        ))}
      </ul>
      <p className="font-label text-label-md">Chat ruangan (terlihat oleh tamu)</p>
      <div className="flex flex-col-reverse max-h-48 overflow-y-auto">
        <div className="flex flex-col gap-sm">
          {view.messages.map((m) => (
            <p key={m.id} className={`max-w-[80%] px-md py-sm rounded-2xl break-words ${m.sender_id === meId ? 'self-end bg-rose-500/70' : 'self-start bg-white/10'}`}>
              {m.sender_id !== meId && <b className="block text-body-sm">{m.name}</b>}{m.body}
            </p>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="text-body-sm">{error}</p>}
      <form onSubmit={send} className="flex gap-sm">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Tulis di chat ruangan…" aria-label="Chat ruangan"
          className="flex-1 min-w-0 px-md py-sm rounded-full bg-white/10 border border-rose-300/30" />
        <button type="submit" className="px-md py-sm rounded-full bg-white/10 border border-rose-300/30 font-label text-label-lg">Kirim</button>
      </form>
    </section>
  )
}
