import { useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { navigate } from '../lib/router'
import RoomFriends, { roomError, useRoomView } from '../components/RoomFriends'
import { loadYouTube } from './Watch'
import { fileUrl, positionAt, youtubeId } from '../lib/watch'
import type { Profile } from '../lib/data'

const MESSAGES: Record<string, string> = {
  wrong: 'Sandi salah.',
  wait: 'Terlalu banyak salah. Coba lagi 15 menit lagi.',
  closed: 'Ruangan ini sedang tidak menerima tamu.',
}

export default function Guest({ roomId, me }: { roomId: string; me: Profile }) {
  const { view, error, reload } = useRoomView(roomId, true)
  const [pin, setPin] = useState('')
  const [note, setNote] = useState('')
  const [tapped, setTapped] = useState(false)
  const [ready, setReady] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const yt = useRef<any>(null)
  const loaded = useRef('')
  const inside = Boolean(view)
  const source = view?.source_url ?? ''
  const tube = youtubeId(source)
  const file = fileUrl(source)

  useEffect(() => {
    if (!inside) return
    let dead = false
    loadYouTube().then((YT) => {
      if (dead || !box.current) return
      const el = box.current.appendChild(document.createElement('div'))
      const p = new YT.Player(el, {
        width: '100%', height: '100%', playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0 },
        events: { onReady: () => { yt.current = p; setReady(true) } },
      })
    }).catch((e) => setNote(e.message))
    return () => { dead = true; yt.current?.destroy?.(); yt.current = null; loaded.current = ''; setReady(false) }
  }, [inside])

  // Tamu hanya mengikuti: posisi dan jeda diambil dari ruangan.
  useEffect(() => {
    if (!view) return
    const playing = view.playback_state === 'playing'
    const at = positionAt({ ...view, id: roomId }, Date.parse(view.now))
    const v = video.current
    if (!tube) yt.current?.pauseVideo()
    if (!file) v?.pause()
    if (tube && ready) {
      const p = yt.current
      if (loaded.current !== tube) {
        loaded.current = tube
        if (playing) p.loadVideoById(tube, at)
        else p.cueVideoById(tube, at)
      } else {
        if (Math.abs(p.getCurrentTime() - at) > 3) p.seekTo(at, true)
        if (playing) p.playVideo()
        else p.pauseVideo()
      }
    } else if (file && v) {
      if (v.src !== file) v.src = file
      if (Math.abs(v.currentTime - at) > 3) v.currentTime = at
      if (playing) void v.play().catch(() => {})
      else v.pause()
    }
  }, [view, ready, tube, file, roomId])

  // Ruangan publik langsung masuk tanpa sandi.
  const closed = view === null
  useEffect(() => {
    if (!closed) return
    void supabase.rpc('join_room', { p_room: roomId, p_pin: '' }).then(({ data }) => { if (data === 'ok') void reload() })
  }, [closed, roomId, reload])

  async function join(e: FormEvent) {
    e.preventDefault()
    const res = await supabase.rpc('join_room', { p_room: roomId, p_pin: pin })
    if (res.error) return setNote(roomError(res.error))
    setPin('')
    setNote(MESSAGES[res.data as string] ?? '')
    await reload()
  }

  return (
    <div className="min-h-dvh flex flex-col gap-md p-lg bg-linear-to-b from-[#2a0a1e] via-[#4a1030] to-[#1a0612] text-rose-50">
      <div className="flex items-center gap-sm">
        <h1 className="flex-1 font-headline text-headline-md">Ruang Nonton</h1>
        <button type="button" className="underline" onClick={() => { try { localStorage.removeItem('duo-room') } catch { /* abaikan */ } navigate('/') }}>Keluar</button>
      </div>
      {(note || error) && <p role="alert">{note || error}</p>}
      {view === undefined && !error && <p>Memuat…</p>}
      {view === null && (
        <form onSubmit={join} className="flex flex-col items-center gap-md py-3xl">
          <label htmlFor="pin">Masukkan sandi 4 angka</label>
          <input id="pin" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" autoComplete="off"
            className="w-40 text-center text-3xl tracking-widest py-md rounded-md bg-white/10 border border-rose-300/30" />
          <button type="submit" disabled={pin.length !== 4} className="px-xl py-md rounded-full bg-rose-500 disabled:opacity-50">Masuk</button>
        </form>
      )}
      {view && <>
        <div className="-mx-lg relative aspect-video bg-black">
          <div ref={box} className={`absolute inset-0 [&>iframe]:w-full [&>iframe]:h-full ${tube ? '' : 'invisible'}`} />
          <video ref={video} playsInline className={`absolute inset-0 w-full h-full ${file ? '' : 'hidden'}`} />
          <div className="absolute inset-0" />
          {!tube && !file && <p className="absolute inset-0 flex items-center justify-center text-center p-lg">
            {source ? 'Video dari HP atau upload pribadi tidak bisa dilihat tamu.' : 'Belum ada video.'}
          </p>}
          {!tapped && (tube || file) && (
            <button type="button" onClick={() => { setTapped(true); if (tube) yt.current?.playVideo(); else void video.current?.play().catch(() => {}) }}
              className="absolute inset-0 m-auto h-fit w-fit px-lg py-md rounded-md bg-white text-black">Ketuk untuk ikut nonton</button>
          )}
        </div>
        <RoomFriends roomId={roomId} meId={me.id} view={view} reload={reload} />
      </>}
    </div>
  )
}
