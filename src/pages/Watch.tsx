import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import type { Account } from '../lib/data'
import { useScreenShare } from '../lib/screen'
import { clock, filePlayer, fileUrl, positionAt, youtubeId, type Room } from '../lib/watch'

type Msg = { id: string; sender_id: string; body: string | null }
type Item = { id: string; title: string; source_url: string }
const COLS = 'id, source_url, playback_state, current_time_seconds, last_synced_at'

let api: Promise<any> | null = null
function loadYouTube() {
  const w = window as any
  if (w.YT?.Player) return Promise.resolve(w.YT)
  return (api ??= new Promise((resolve, reject) => {
    w.onYouTubeIframeAPIReady = () => resolve(w.YT)
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.onerror = () => { api = null; s.remove(); reject(new Error('YouTube tidak bisa dimuat. Cek koneksi.')) }
    document.head.appendChild(s)
  }))
}

export default function Watch({ account }: { account: Account }) {
  const [room, setRoom] = useState<Room | null>(null)
  const [queue, setQueue] = useState<Item[]>([])
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [blocked, setBlocked] = useState(false)
  const [messages, setMessages] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [hearts, setHearts] = useState<{ id: number; emoji: string; left: number }[]>([])
  const conversation = useRef('')
  const box = useRef<HTMLDivElement>(null)
  const player = useRef<any>(null)
  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const latest = useRef<Room | null>(null)
  const applied = useRef('')
  const videoId = useRef('')

  const loadChat = useCallback(async () => {
    if (!conversation.current) {
      const c = await supabase.from('conversations').select('id')
        .eq('space_id', account.spaceId!).eq('conversation_type', 'direct').single()
      if (c.error) return setError(c.error.message)
      conversation.current = c.data.id
    }
    const { data, error } = await supabase.from('messages').select('id, sender_id, body')
      .eq('conversation_id', conversation.current).is('deleted_at', null)
      .order('created_at', { ascending: false }).limit(20)
    if (error) setError(error.message)
    else setMessages((data as Msg[]).reverse())
  }, [account.spaceId])

  const float = useCallback((emoji: string) => {
    const id = Math.random()
    setHearts((h) => [...h.slice(-20), { id, emoji, left: 10 + Math.random() * 75 }])
    window.setTimeout(() => setHearts((h) => h.filter((x) => x.id !== id)), 2500)
  }, [])

  function react(emoji: string) {
    float(emoji)
    void channel.current?.send({ type: 'broadcast', event: 'reaction', payload: { emoji } })
  }

  async function send(e: FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body || !conversation.current) return
    const { error } = await supabase.from('messages')
      .insert({ conversation_id: conversation.current, sender_id: account.me.id, body })
    if (error) return setError(error.message)
    setText('')
    await loadChat()
    void channel.current?.send({ type: 'broadcast', event: 'message', payload: {} })
  }

  const yt = useRef<any>(null)
  const video = useRef<HTMLVideoElement>(null)
  const file = useRef(filePlayer(() => video.current!))
  const share = useScreenShare((payload) => void channel.current?.send({ type: 'broadcast', event: 'rtc', payload }))
  const screen = share.local ?? share.remote
  const screenVideo = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const v = screenVideo.current
    if (!v) return
    v.srcObject = screen
    v.muted = Boolean(share.local)
    if (screen) void v.play().catch(() => { v.muted = true; void v.play().catch(() => {}) })
  }, [screen, share.local])

  async function shareScreen() {
    if (!navigator.mediaDevices?.getDisplayMedia) return setError('HP/browser ini tidak bisa share screen. Pakai Chrome atau Edge di laptop.')
    try {
      await share.start()
      if (latest.current?.playback_state === 'playing') await push('paused', player.current?.getCurrentTime() ?? 0)
    } catch (e) {
      if ((e as Error).name !== 'NotAllowedError') setError((e as Error).message)
    }
  }

  const seq = useRef(0)
  const load = useCallback(async () => {
    const turn = ++seq.current
    const find = () => supabase.from('watch_rooms').select(COLS)
      .eq('space_id', account.spaceId!).eq('status', 'active')
      .order('created_at').limit(1).maybeSingle()
    let res = await find()
    if (!res.error && !res.data) {
      const made = await supabase.from('watch_rooms').insert({ space_id: account.spaceId!, created_by: account.me.id })
      if (made.error) return setError(made.error.message)
      res = await find()
    }
    if (res.error || !res.data) return setError(res.error?.message ?? 'Room tidak ditemukan')
    if (turn !== seq.current) return
    const next = res.data as Room
    latest.current = next
    setRoom(next)
    const q = await supabase.from('watch_queue').select('id, title, source_url')
      .eq('watch_room_id', next.id).order('created_at')
    if (q.error) setError(q.error.message)
    else setQueue(q.data as Item[])
  }, [account.spaceId, account.me.id])

  const notify = () => void channel.current?.send({ type: 'broadcast', event: 'watch', payload: {} })

  useEffect(() => {
    void load()
    void loadChat()
    // Cadangan kalau Realtime putus.
    const timer = window.setInterval(() => { void load(); void loadChat() }, 4000)
    const ch = supabase.channel(`space:${account.spaceId}`, { config: { private: true } })
      .on('broadcast', { event: 'watch' }, () => void load())
      .on('broadcast', { event: 'rtc' }, (m: any) => share.onSignal(m.payload))
      .on('broadcast', { event: 'message' }, () => void loadChat())
      .on('broadcast', { event: 'reaction' }, (m: any) => float(String(m.payload?.emoji).slice(0, 4)))
    channel.current = ch
    void supabase.realtime.setAuth().then(() => { if (channel.current === ch) ch.subscribe((status) => {
      // Kalau pasangan sedang share screen, minta disambungkan.
      if (status === 'SUBSCRIBED') void ch.send({ type: 'broadcast', event: 'rtc', payload: { type: 'join' } })
    }) })
    return () => {
      window.clearInterval(timer)
      channel.current = null
      void supabase.removeChannel(ch)
    }
  }, [account.spaceId, load, loadChat, float, share.onSignal])

  // Semua perubahan putar/jeda/geser lewat sini, supaya waktunya dicatat server.
  const push = useCallback(async (state: Room['playback_state'], at: number) => {
    const r = latest.current
    if (!r) return
    const { error } = await supabase.rpc('update_watch_state', {
      p_watch_room_id: r.id, p_playback_state: state, p_current_time_seconds: Math.max(0, at),
    })
    if (error) return setError(error.message)
    setError('')
    await load()
    notify()
  }, [load])

  useEffect(() => {
    let dead = false
    loadYouTube().then((YT) => {
      if (dead || !box.current) return
      const el = box.current.appendChild(document.createElement('div'))
      const p = new YT.Player(el, {
        width: '100%', height: '100%',
        playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0 },
        events: {
          onReady: () => { yt.current = p; setReady(true) },
          onStateChange: (e: { data: number }) => {
            if (e.data === 1) setBlocked(false)
            if (e.data === 0 && youtubeId(latest.current?.source_url ?? '') && latest.current?.playback_state === 'playing') void push('ended', p.getDuration())
          },
          onError: () => setError('Video ini tidak bisa diputar di sini (mungkin embed dimatikan).'),
        },
      })
    }).catch((e) => setError(e.message))
    return () => { dead = true; yt.current?.destroy(); yt.current = null }
  }, [push])

  // Terapkan state room ke pemutar.
  useEffect(() => {
    if (!room?.source_url) return
    const tube = youtubeId(room.source_url)
    const id = tube ?? fileUrl(room.source_url)
    if (!id || (tube && !ready)) return
    const p = tube ? yt.current : file.current
    if (player.current !== p) player.current?.pauseVideo()
    player.current = p
    const key = `${id}|${room.playback_state}|${room.last_synced_at}`
    const at = positionAt(room)
    const playing = room.playback_state === 'playing'
    const changed = applied.current !== key
    applied.current = key
    if (videoId.current !== id) {
      videoId.current = id
      if (playing) p.loadVideoById(id, at)
      else p.cueVideoById(id, at)
      return
    }
    // Tanpa perubahan baru, cukup koreksi kalau tertinggal jauh.
    const drift = Math.abs(p.getCurrentTime() - at)
    if (changed ? drift > 1 : playing && drift > 3) p.seekTo(at, true)
    if (playing) p.playVideo()
    else if (changed) p.pauseVideo()
  }, [room, ready])

  useEffect(() => {
    const t = window.setInterval(() => {
      const p = player.current
      if (!p?.getCurrentTime) return
      setTime(p.getCurrentTime() || 0)
      setDuration(p.getDuration() || 0)
      // Browser bisa menahan autoplay di perangkat penerima.
      const r = latest.current
      setBlocked(r?.playback_state === 'playing' && [-1, 2, 5].includes(p.getPlayerState()))
    }, 1000)
    return () => window.clearInterval(t)
  }, [])

  async function choose(source: string) {
    const r = latest.current
    if (!r) return
    share.stop()
    const { error } = await supabase.from('watch_rooms').update({ source_url: source, source_type: youtubeId(source) ? 'youtube' : 'external' }).eq('id', r.id)
    if (error) return setError(error.message)
    await push('playing', 0)
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    const id = youtubeId(url)
    const source = id ? `https://www.youtube.com/watch?v=${id}` : fileUrl(url)
    if (!source) return setError('Pakai link YouTube atau link video langsung (https, berakhiran .mp4 / .webm).')
    if (!room) return
    let title = id ? `Video YouTube (${id})` : source.split('?')[0].split('/').pop()!.slice(0, 200)
    if (id) try {
      const info = await (await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(source)}`)).json()
      if (info.title) title = String(info.title).slice(0, 200)
    } catch { /* pakai judul cadangan */ }
    const { error } = await supabase.from('watch_queue').insert({
      watch_room_id: room.id, added_by: account.me.id, source_type: id ? 'youtube' : 'external', source_url: source, title,
    })
    if (error) return setError(error.message)
    setUrl('')
    setError('')
    await choose(source)
  }

  async function remove(itemId: string) {
    const { error } = await supabase.from('watch_queue').delete().eq('id', itemId)
    if (error) return setError(error.message)
    await load()
    notify()
  }

  const playing = room?.playback_state === 'playing'
  const has = Boolean(room?.source_url)
  const now = () => player.current?.getCurrentTime() ?? 0
  const btn = 'px-md py-sm rounded-full bg-white/10 border border-rose-300/30 font-label text-label-lg disabled:opacity-40'

  return (
    <div className="relative flex-1 min-w-0 flex flex-col gap-md p-lg pb-3xl text-rose-50 bg-linear-to-b from-[#2a0a1e] via-[#4a1030] to-[#1a0612]">
      <style>{'@keyframes naik{from{transform:translateY(0);opacity:1}to{transform:translateY(-60vh);opacity:0}}'}</style>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-50">
        {hearts.map((h) => (
          <span key={h.id} className="heart absolute bottom-24 text-4xl" style={{ left: `${h.left}%`, animation: 'naik 2.5s ease-out forwards' }}>{h.emoji}</span>
        ))}
      </div>
      <h1 className="font-headline text-headline-md">Watch Together</h1>
      {error && <p role="alert" className="px-lg py-md rounded-md bg-warning-container text-on-warning-container">{error}</p>}
      <div className="relative aspect-video rounded-2xl overflow-hidden bg-black ring-1 ring-rose-300/40 shadow-[0_0_40px_rgba(244,114,182,0.35)]">
        <div ref={box} className={`absolute inset-0 [&>iframe]:w-full [&>iframe]:h-full ${youtubeId(room?.source_url ?? '') ? '' : 'invisible'}`} />
        <video ref={video} playsInline className={`absolute inset-0 w-full h-full ${fileUrl(room?.source_url ?? '') ? '' : 'hidden'}`}
          onEnded={() => { if (latest.current?.playback_state === 'playing') void push('ended', video.current!.duration) }}
          onError={() => setError('Video dari link ini tidak bisa diputar.')} />
        {/* Menahan sentuhan langsung ke YouTube agar tidak keluar dari sinkron. */}
        <div className="absolute inset-0" />
        {!has && <p className="absolute inset-0 flex items-center justify-center text-white">Tempel link video untuk mulai.</p>}
        {blocked && (
          <button type="button" onClick={() => player.current?.playVideo()}
            className="absolute inset-0 m-auto h-fit w-fit px-lg py-md rounded-md bg-white text-black">
            Ketuk untuk ikut nonton
          </button>
        )}
        <video ref={screenVideo} autoPlay playsInline controls={Boolean(share.remote)} aria-label="Layar yang dibagikan"
          className={`absolute inset-0 w-full h-full bg-black ${screen ? '' : 'hidden'}`} />
      </div>
      <button type="button" className={btn} onClick={() => (share.local ? share.stop() : void shareScreen())}>
        {share.local ? 'Berhenti share screen' : 'Share screen'}
      </button>
      <input className="accent-rose-400" type="range" aria-label="Geser video" min={0} max={duration || 0} step={1} value={time} disabled={!has}
        onChange={(e) => { const v = Number(e.target.value); setTime(v); player.current?.seekTo(v, true) }}
        onPointerUp={(e) => void push(playing ? 'playing' : 'paused', Number(e.currentTarget.value))}
        onKeyUp={(e) => void push(playing ? 'playing' : 'paused', Number(e.currentTarget.value))} />
      <div className="flex items-center gap-sm">
        <button type="button" className={btn} disabled={!has} onClick={() => void push(playing ? 'paused' : 'playing', room?.playback_state === 'ended' ? 0 : now())}>
          {playing ? 'Jeda' : 'Putar'}
        </button>
        <button type="button" className={btn} disabled={!has} onClick={() => void push(playing ? 'playing' : 'paused', now() - 10)}>-10s</button>
        <button type="button" className={btn} disabled={!has} onClick={() => void push(playing ? 'playing' : 'paused', now() + 10)}>+10s</button>
        <span className="ml-auto font-label text-label-sm">{clock(time)} / {clock(duration)}</span>
      </div>
      <form onSubmit={add} className="flex gap-sm">
        <input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Link YouTube atau .mp4"
          aria-label="Link video" className="flex-1 min-w-0 px-md py-sm rounded-md bg-white/10 border border-rose-300/30 placeholder:text-rose-200/60" />
        <button type="submit" className={btn}>Buka</button>
      </form>
      <ul className="flex flex-col gap-sm">
        {queue.map((item) => (
          <li key={item.id} className="flex items-center gap-sm p-md rounded-2xl bg-white/5 border border-rose-300/20">
            <span className="flex-1 min-w-0 truncate">{item.source_url === room?.source_url ? '▶ ' : ''}{item.title}</span>
            <button type="button" className={btn} onClick={() => void choose(item.source_url)}>Putar ini</button>
            <button type="button" className={btn} aria-label={`Hapus ${item.title}`} onClick={() => void remove(item.id)}>✕</button>
          </li>
        ))}
      </ul>
      <div className="flex justify-center gap-sm">
        {['❤️', '😘', '🥰', '😂', '🥺'].map((r) => (
          <button key={r} type="button" className={btn} aria-label={`Kirim ${r}`} onClick={() => react(r)}>{r}</button>
        ))}
      </div>
      <section aria-label="Obrolan" className="flex flex-col gap-sm p-md rounded-2xl bg-white/5 border border-rose-300/20">
        <div className="flex flex-col-reverse max-h-64 overflow-y-auto">
          <div className="flex flex-col gap-sm">
            {messages.map((m) => (
              <p key={m.id} className={`max-w-[80%] px-md py-sm rounded-2xl break-words ${m.sender_id === account.me.id ? 'self-end bg-rose-500/70' : 'self-start bg-white/10'}`}>{m.body}</p>
            ))}
          </div>
        </div>
        <form onSubmit={send} className="flex gap-sm">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={10000} placeholder="Tulis pesan…" aria-label="Pesan"
            className="flex-1 min-w-0 px-md py-sm rounded-full bg-white/10 border border-rose-300/30 placeholder:text-rose-200/60" />
          <button type="submit" className={btn}>Kirim</button>
        </form>
      </section>
    </div>
  )
}
