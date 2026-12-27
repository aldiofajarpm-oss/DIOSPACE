import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import type { Account } from '../lib/data'
import CallPanel, { type Signal as CallSignal } from '../components/CallPanel'
import Avatar from '../components/Avatar'
import YouTubeSearch from '../components/YouTubeSearch'
import { useScreenShare } from '../lib/screen'
import { BUCKET, uploadPath, clock, filePlayer, fileUrl, positionAt, youtubeId, type Room } from '../lib/watch'

type Msg = { id: string; sender_id: string; body: string | null }
const CARDS = [
  'Momen apa yang bikin kamu pertama kali yakin sama aku?',
  'Hal kecil dari aku yang paling kamu kangenin?',
  'Kalau besok kita bisa ketemu, mau ngapain seharian?',
  'Lagu apa yang ngingetin kamu sama kita?',
  'Apa yang lagi pengen kamu dengar dari aku?',
  'Tempat mana yang paling pengen kamu datangi bareng?',
  'Kapan terakhir kali aku bikin kamu senyum?',
  'Satu hal yang mau kamu perbaiki bareng tahun depan?',
]
const WALLS = [['normal', 'Normal'], ['peluk', 'Peluk'], ['stiker', 'Stiker'], ['awan', 'Awan']]
type Item = { id: string; title: string; source_url: string }
const BASE_COLS = 'id, source_url, playback_state, current_time_seconds, last_synced_at'
const COLS = `${BASE_COLS}, locked_by`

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
  const [dim, setDim] = useState(false)
  const [inRoom, setInRoom] = useState(false)
  const [partnerIn, setPartnerIn] = useState(false)
  const [wall, setWall] = useState(() => {
    try {
      const saved = localStorage.getItem('duo-wall')
      return WALLS.some(([id]) => id === saved) ? saved! : 'normal'
    } catch { return 'normal' }
  })
  const inside = useRef(false)
  const seen = useRef(0)
  const [card, setCard] = useState<number | null>(null)
  const [signed, setSigned] = useState({ source: '', url: '' })
  const [uploading, setUploading] = useState(false)
  const [online, setOnline] = useState(false)
  const callSignal = useRef<(m: CallSignal) => void>(() => {})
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

  function draw() {
    let next = Math.floor(Math.random() * (CARDS.length - 1))
    if (card !== null && next >= card) next++
    setCard(next)
    void channel.current?.send({ type: 'broadcast', event: 'card', payload: { index: next } })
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

  const applyWall = useCallback((name: string) => {
    if (!WALLS.some(([id]) => id === name)) return
    setWall(name)
    try { localStorage.setItem('duo-wall', name) } catch { /* tidak apa-apa */ }
  }, [])
  function pickWall(name: string) {
    applyWall(name)
    void channel.current?.send({ type: 'broadcast', event: 'wall', payload: { name } })
  }

  // Kabari pasangan tiap 4 detik selama ada di ruangan.
  const here = (value: boolean) => void channel.current?.send({ type: 'broadcast', event: 'here', payload: { value } })
  useEffect(() => {
    const t = window.setInterval(() => {
      if (inside.current) here(true)
      if (Date.now() - seen.current > 10000) setPartnerIn(false)
    }, 4000)
    return () => window.clearInterval(t)
  }, [])
  const lockedBy = room?.locked_by ?? null
  const lockedByMe = lockedBy === account.me.id
  const lockedOut = !inRoom && lockedBy !== null && !lockedByMe

  async function setLock(on: boolean) {
    const r = latest.current
    if (!r) return
    const { error } = await supabase.from('watch_rooms').update({ locked_by: on ? account.me.id : null }).eq('id', r.id)
    if (error) return setError(['PGRST204', '42703'].includes(error.code)
      ? 'Kunci belum aktif. Jalankan SQL 003_bingkai_dan_kunci.sql di Supabase.' : error.message)
    setError('')
    await load()
    notify()
  }

  // Kunci dilepas kalau pengunci pindah halaman.
  useEffect(() => () => {
    const r = latest.current
    if (r?.locked_by === account.me.id) void supabase.from('watch_rooms').update({ locked_by: null }).eq('id', r.id).then(() => {})
  }, [account.me.id])

  function toggleRoom() {
    if (lockedOut) return
    if (inRoom && lockedByMe) void setLock(false)
    inside.current = !inRoom
    setInRoom(!inRoom)
    here(!inRoom)
  }
  async function invite() {
    if (!conversation.current) return
    const { error } = await supabase.from('messages')
      .insert({ conversation_id: conversation.current, sender_id: account.me.id, body: 'Aku udah di ruang nonton, sini masuk 🎬' })
    if (error) return setError(error.message)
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

  // Video dari HP dialirkan langsung ke pasangan, tanpa upload.
  const localVideo = useRef<HTMLVideoElement>(null)
  const [localUrl, setLocalUrl] = useState('')
  const sharing = Boolean(share.local)
  const wasSharing = useRef(false)
  useEffect(() => {
    if (wasSharing.current && !sharing) setLocalUrl('')
    wasSharing.current = sharing
  }, [sharing])
  useEffect(() => () => { if (localUrl) URL.revokeObjectURL(localUrl) }, [localUrl])

  async function playLocal(f: File) {
    const v = localVideo.current as any
    const capture = v?.captureStream ?? v?.mozCaptureStream
    if (!capture) return setError('Browser ini belum bisa mengalirkan video. Pakai Chrome di Android atau laptop.')
    share.stop()
    wasSharing.current = false // supaya video baru tidak ikut terhapus saat ganti video
    setError('')
    const next = URL.createObjectURL(f)
    setLocalUrl(next)
    v.src = next
    try {
      await v.play()
      await share.start(capture.call(v) as MediaStream)
      if (latest.current?.playback_state === 'playing') await push('paused', player.current?.getCurrentTime() ?? 0)
    } catch {
      setLocalUrl('')
      setError('Video ini tidak bisa diputar di browser. Coba file MP4 (H.264).')
    }
  }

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
    const find = (cols: string = COLS) => supabase.from('watch_rooms').select(cols)
      .eq('space_id', account.spaceId!).eq('status', 'active')
      .order('created_at').limit(1).maybeSingle()
    let cols: string = COLS
    let res = await find()
    // Kolom kunci belum ada kalau SQL 003 belum dijalankan.
    if (res.error?.code === '42703') res = await find((cols = BASE_COLS))
    if (!res.error && !res.data) {
      const made = await supabase.from('watch_rooms').insert({ space_id: account.spaceId!, created_by: account.me.id })
      if (made.error) return setError(made.error.message)
      res = await find(cols)
    }
    if (res.error || !res.data) return setError(res.error?.message ?? 'Room tidak ditemukan')
    if (turn !== seq.current) return
    const next = res.data as unknown as Room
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
      .on('broadcast', { event: 'card' }, (m: any) => setCard(Number(m.payload?.index)))
      .on('broadcast', { event: 'wall' }, (m: any) => applyWall(String(m.payload?.name)))
      .on('broadcast', { event: 'here' }, (m: any) => {
        const value = Boolean(m.payload?.value)
        seen.current = value ? Date.now() : 0
        setPartnerIn(value)
      })
      .on('broadcast', { event: 'call' }, (m: any) => callSignal.current(m.payload))
      .on('broadcast', { event: 'rtc' }, (m: any) => share.onSignal(m.payload))
      .on('broadcast', { event: 'message' }, () => void loadChat())
      .on('broadcast', { event: 'reaction' }, (m: any) => float(String(m.payload?.emoji).slice(0, 4)))
    channel.current = ch
    void supabase.realtime.setAuth().then(() => { if (channel.current === ch) ch.subscribe((status) => {
      // Kalau pasangan sedang share screen, minta disambungkan.
      setOnline(status === 'SUBSCRIBED')
      if (status === 'SUBSCRIBED') void ch.send({ type: 'broadcast', event: 'rtc', payload: { type: 'join' } })
    }) })
    return () => {
      window.clearInterval(timer)
      channel.current = null
      void supabase.removeChannel(ch)
    }
  }, [account.spaceId, load, loadChat, float, share.onSignal, applyWall])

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

  // Video upload bersifat privat, jadi diputar lewat link sementara.
  useEffect(() => {
    const source = room?.source_url ?? ''
    const path = uploadPath(source)
    if (!path) return
    void supabase.storage.from(BUCKET).createSignedUrl(path, 6 * 3600).then(({ data, error }) => {
      if (error) setError('Video upload tidak bisa dibuka.')
      else setSigned({ source, url: data.signedUrl })
    })
  }, [room?.source_url])

  async function upload(f: File) {
    if (!room) return
    const ext = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' }[f.type]
    if (!ext) return setError('Format harus MP4, WebM, atau MOV.')
    if (f.size > 50 * 1024 * 1024) return setError('Di atas 50 MB tidak bisa diupload di paket gratis. Pakai "Putar dari HP".')
    setUploading(true)
    setError('')
    const path = `${account.spaceId}/${account.me.id}/${crypto.randomUUID()}.${ext}`
    const { error } = await supabase.storage.from(BUCKET).upload(path, f, { contentType: f.type })
    if (error) setError(`Upload gagal: ${error.message}`)
    else await open(`upload:${path}`, f.name.slice(0, 200))
    setUploading(false)
  }

  // Terapkan state room ke pemutar.
  useEffect(() => {
    if (!room?.source_url) return
    const tube = youtubeId(room.source_url)
    const id = tube ?? fileUrl(room.source_url) ?? (signed.source === room.source_url ? signed.url : null)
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
  }, [room, ready, signed])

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
    const { error } = await supabase.from('watch_rooms').update({ source_url: source, source_type: youtubeId(source) ? 'youtube' : uploadPath(source) ? 'upload' : 'external' }).eq('id', r.id)
    if (error) return setError(error.message)
    await push('playing', 0)
  }

  const stage = useRef<HTMLDivElement>(null)
  const [big, setBig] = useState(false)
  useEffect(() => {
    const exit = () => { if (!document.fullscreenElement) setBig(false) }
    document.addEventListener('fullscreenchange', exit)
    return () => document.removeEventListener('fullscreenchange', exit)
  }, [])
  function resize() {
    // iPhone tidak punya fullscreen untuk elemen, jadi tampilan penuh CSS tetap dipakai.
    if (big && document.fullscreenElement) void document.exitFullscreen()
    else if (!big) void document.documentElement.requestFullscreen?.()?.catch(() => {})
    setBig(!big)
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    const id = youtubeId(url)
    const source = id ? `https://www.youtube.com/watch?v=${id}` : fileUrl(url)
    if (!source) return setError('Pakai link YouTube atau link video langsung (https, berakhiran .mp4 / .webm).')
    let title = id ? `Video YouTube (${id})` : source.split('?')[0].split('/').pop()!.slice(0, 200)
    if (id) try {
      const info = await (await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(source)}`)).json()
      if (info.title) title = String(info.title).slice(0, 200)
    } catch { /* pakai judul cadangan */ }
    await open(source, title)
    setUrl('')
  }

  async function open(source: string, title: string) {
    if (!room) return
    const id = youtubeId(source)
    const { error } = await supabase.from('watch_queue').insert({
      watch_room_id: room.id, added_by: account.me.id, source_type: id ? 'youtube' : uploadPath(source) ? 'upload' : 'external', source_url: source, title,
    })
    if (error) return setError(error.message)
    setError('')
    await choose(source)
  }

  async function remove(itemId: string) {
    const source = queue.find((i) => i.id === itemId)?.source_url ?? ''
    const path = uploadPath(source)
    // Hanya pengunggah yang boleh menghapus, supaya filenya tidak tertinggal.
    if (path && path.split('/')[1] !== account.me.id) return setError('Hanya yang mengunggah yang bisa menghapus video ini.')
    if (path) {
      const gone = await supabase.storage.from(BUCKET).remove([path])
      if (gone.error) return setError(gone.error.message)
      if (latest.current?.source_url === source) {
        player.current?.pauseVideo()
        video.current?.removeAttribute('src')
        await supabase.from('watch_rooms').update({ source_url: null }).eq('id', latest.current.id)
      }
    }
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
    <div className={`${inRoom ? 'fixed inset-0 z-[55] overflow-y-auto [&>*]:shrink-0 bg-cover bg-center px-lg' : 'relative flex-1 min-w-0 p-lg'} ${!inRoom || wall === 'normal' ? 'bg-linear-to-b from-[#2a0a1e] via-[#4a1030] to-[#1a0612]' : ''} flex flex-col gap-md pb-3xl text-rose-50`}
      style={inRoom && wall !== 'normal' ? { backgroundImage: `url(${import.meta.env.BASE_URL}wallpapers/${wall}.jpg)` } : undefined}>
      <style>{'@keyframes naik{from{transform:translateY(0);opacity:1}to{transform:translateY(-60vh);opacity:0}}'}</style>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-[60]">
        {hearts.map((h) => (
          <span key={h.id} className="heart absolute bottom-24 text-4xl" style={{ left: `${h.left}%`, animation: 'naik 2.5s ease-out forwards' }}>{h.emoji}</span>
        ))}
      </div>
      <div className="-order-3 flex items-center gap-sm">
        <h1 className="flex-1 font-headline text-headline-md">{inRoom ? 'Ruang Nonton' : 'Watch Together'}</h1>
        <button type="button" className="px-md py-sm rounded-full bg-black/40 border border-rose-300/30 font-label text-label-lg" disabled={lockedOut} onClick={toggleRoom}>{inRoom ? 'Keluar' : lockedOut ? '🔒 Terkunci' : 'Masuk ruangan'}</button>
      </div>
      <div role="status" className="-order-3 flex items-center gap-sm text-body-sm">
        <span className="flex-1">{partnerIn ? '🟢 Pasanganmu ada di ruangan' : '⚪ Pasanganmu belum masuk'}</span>
        {inRoom && !partnerIn && <button type="button" className="underline" onClick={() => void invite()}>Ajak masuk</button>}
      </div>
      {lockedOut && <p role="status" className="-order-3 text-body-sm">{account.partner?.display_name || 'Pasanganmu'} mengunci ruangan ini.</p>}
      {inRoom && <section aria-label="Orang di ruangan" className="-order-3 flex flex-col items-center gap-sm">
        <div className="flex items-center gap-sm self-stretch">
          <p className="flex-1 font-label text-label-lg">{partnerIn ? 2 : 1} orang di ruangan</p>
          <button type="button" aria-pressed={lockedBy !== null} disabled={!room || (lockedBy !== null && !lockedByMe)} onClick={() => void setLock(!lockedByMe)}
            className="px-md py-sm rounded-full bg-black/40 border border-rose-300/30 font-label text-label-md disabled:opacity-50">
            {lockedByMe ? '🔒 Buka kunci' : lockedBy ? '🔒 Dikunci pasangan' : '🔓 Kunci ruangan'}
          </button>
        </div>
        <ul className="flex justify-center gap-3xl">
          {[account.me, ...(partnerIn && account.partner ? [account.partner] : [])].map((p) => (
            <li key={p.id} className="flex w-32 flex-col items-center">
              <div className="flex h-28 items-center justify-center"><Avatar profile={p} className="w-12 h-12" /></div>
              <span className="max-w-full truncate font-label text-label-md">{p.id === account.me.id ? 'Kamu' : p.display_name}</span>
            </li>
          ))}
        </ul>
      </section>}
      {inRoom && <div className="-order-3 flex gap-sm overflow-x-auto" aria-label="Latar ruangan">
        {WALLS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={wall === id} onClick={() => pickWall(id)}
            className={`shrink-0 px-md py-sm rounded-full bg-black/40 border font-label text-label-md ${wall === id ? 'border-rose-300' : 'border-transparent'}`}>{label}</button>
        ))}
      </div>}
      {error && <p role="alert" className="px-lg py-md rounded-md bg-warning-container text-on-warning-container">{error}</p>}
      {share.failed && <p role="alert" className="px-lg py-md rounded-md bg-warning-container text-on-warning-container">Video tidak bisa tersambung ke pasangan. Coba ganti jaringan (Wi-Fi atau data seluler), lalu pilih videonya lagi.</p>}
      {dim && <div aria-hidden="true" className="fixed inset-0 z-40 bg-black/80 pointer-events-none" />}
      <CallPanel compact account={account} ready={online} signal={callSignal}
        send={(payload) => void channel.current?.send({ type: 'broadcast', event: 'call', payload })} />
      <div ref={stage} className={big ? 'fixed inset-0 z-50 bg-black' : `${inRoom ? '-order-4 sticky top-0 z-[46] -mx-lg' : '-order-2 relative z-[45] rounded-2xl'} aspect-video overflow-hidden bg-black ring-1 ring-rose-300/40 shadow-[0_0_40px_rgba(244,114,182,0.35)]`}>
        <div ref={box} className={`absolute inset-0 [&>iframe]:w-full [&>iframe]:h-full ${youtubeId(room?.source_url ?? '') ? '' : 'invisible'}`} />
        <video ref={video} playsInline className={`absolute inset-0 w-full h-full ${fileUrl(room?.source_url ?? '') || uploadPath(room?.source_url ?? '') ? '' : 'hidden'}`}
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
          className={`absolute inset-0 w-full h-full bg-black ${screen && !localUrl ? '' : 'hidden'}`} />
        <video ref={localVideo} controls playsInline aria-label="Video dari perangkat"
          className={`absolute inset-0 w-full h-full bg-black ${localUrl ? '' : 'hidden'}`} />
        <button type="button" onClick={resize} className="absolute top-2 right-2 z-10 px-md py-sm rounded-full bg-black/60 text-white font-label text-label-md">
          {big ? 'Kecilkan' : 'Perbesar'}
        </button>
      </div>
      <div className="relative z-[45] flex justify-center gap-sm">
        <button type="button" className={btn} aria-pressed={dim} onClick={() => setDim(!dim)}>{dim ? 'Nyalakan lampu' : 'Redupkan lampu'}</button>
        <button type="button" className={btn} onClick={draw}>Kartu pertanyaan</button>
      </div>
      {card !== null && CARDS[card] && (
        <div role="status" className="relative z-[45] p-lg rounded-2xl bg-rose-950 border border-rose-300/30 text-center">
          <p className="font-title text-title-md">{CARDS[card]}</p>
          <button type="button" className="mt-sm underline text-body-sm" onClick={() => setCard(null)}>Tutup</button>
        </div>
      )}
      <button type="button" className={btn} onClick={() => (share.local ? share.stop() : void shareScreen())}>
        {share.local ? 'Berhenti berbagi' : 'Share screen'}
      </button>
      <label className={`${btn} text-center cursor-pointer`}>
        Putar dari HP (tanpa upload)
        <input type="file" accept="video/*" className="sr-only" aria-label="Putar dari HP"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void playLocal(f) }} />
      </label>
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
      <YouTubeSearch onPick={(source, title) => void open(source, title)} />
      <form onSubmit={add} className="flex gap-sm">
        <input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Link YouTube atau .mp4"
          aria-label="Link video" className="flex-1 min-w-0 px-md py-sm rounded-md bg-white/10 border border-rose-300/30 placeholder:text-rose-200/60" />
        <button type="submit" className={btn}>Buka</button>
      </form>
      <label className={`${btn} text-center cursor-pointer`}>
        {uploading ? 'Mengunggah…' : 'Upload video'}
        <input type="file" aria-label="Upload video" accept="video/mp4,video/webm,video/quicktime" className="sr-only" disabled={uploading}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f) }} />
      </label>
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
      <section aria-label="Obrolan" className={`${inRoom ? '-order-1 bg-black/50' : 'bg-white/5'} flex flex-col gap-sm p-md rounded-2xl border border-rose-300/20`}>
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
