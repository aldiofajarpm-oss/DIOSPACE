import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import { gathered } from '../lib/screen'
import type { Account } from '../lib/data'

export type Signal = { type: 'join' | 'offer' | 'answer' | 'leave'; from: string; sdp?: RTCSessionDescriptionInit }

type Props = {
  account: Account
  compact?: boolean
  ready: boolean
  send: (payload: Signal) => void
  signal: MutableRefObject<(m: Signal) => void>
}

export default function CallPanel({ account, compact, ready, send: emit, signal }: Props) {
  const [inCall, setInCall] = useState(false)
  const [connected, setConnected] = useState(false)
  const [waiting, setWaiting] = useState(false) // pasangan sudah di panggilan
  const [mic, setMic] = useState(true)
  const [cam, setCam] = useState(true)
  const [error, setError] = useState('')
  const out = useRef(emit)
  out.current = emit
  const stream = useRef<MediaStream | null>(null)
  const peer = useRef<RTCPeerConnection | null>(null)
  const mine = useRef<HTMLVideoElement>(null)
  const theirs = useRef<HTMLVideoElement>(null)
  const alive = useRef(true)

  const send = (type: Signal['type'], sdp?: RTCSessionDescriptionInit) =>
    out.current({ type, from: account.me.id, sdp })

  function drop() {
    peer.current?.close()
    peer.current = null
    if (theirs.current) theirs.current.srcObject = null
    setConnected(false)
  }

  function connect() {
    drop()
    const pc = (peer.current = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }))
    stream.current!.getTracks().forEach((t) => pc.addTrack(t, stream.current!))
    pc.ontrack = (e) => { if (theirs.current) theirs.current.srcObject = e.streams[0] }
    pc.onconnectionstatechange = () => {
      if (peer.current !== pc) return
      setConnected(pc.connectionState === 'connected')
      if (pc.connectionState === 'failed') setError('Sambungan gagal. Coba tutup lalu gabung lagi, atau ganti jaringan.')
    }
    return pc
  }

  const receive = useRef(async (_: Signal) => {})
  receive.current = async (m) => {
    if (m.type === 'leave') { setWaiting(false); return drop() }
    if (m.type !== 'answer') setWaiting(true)
    if (!stream.current) return
    if (m.type === 'answer') {
      if (peer.current?.signalingState === 'have-local-offer') await peer.current.setRemoteDescription(m.sdp!)
      return
    }
    // Kalau dua-duanya menawarkan bersamaan, hanya satu tawaran yang dipakai.
    if (m.type === 'offer' && peer.current?.signalingState === 'have-local-offer' && account.me.id > m.from) return
    const pc = connect()
    if (m.type === 'join') await pc.setLocalDescription(await pc.createOffer())
    else {
      await pc.setRemoteDescription(m.sdp!)
      await pc.setLocalDescription(await pc.createAnswer())
    }
    await gathered(pc)
    if (peer.current === pc) send(m.type === 'join' ? 'offer' : 'answer', pc.localDescription!.toJSON())
  }

  function leave() {
    if (!stream.current) return
    send('leave')
    stream.current.getTracks().forEach((t) => t.stop())
    stream.current = null
    drop()
    setInCall(false)
  }
  const leaveRef = useRef(leave)
  leaveRef.current = leave

  signal.current = (m) => void receive.current(m).catch(() => setError('Sambungan gagal.'))
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false; leaveRef.current(); signal.current = () => {} }
  }, [signal])

  async function join() {
    setError('')
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: true })
      if (!alive.current) return s.getTracks().forEach((t) => t.stop())
      stream.current = s
      mine.current!.srcObject = s
      setMic(true); setCam(true); setInCall(true)
      send('join')
    } catch {
      setError('Kamera atau mikrofon tidak bisa dibuka. Cek izin di browser.')
    }
  }

  function toggle(kind: 'audio' | 'video', on: boolean) {
    stream.current?.getTracks().filter((t) => t.kind === kind).forEach((t) => { t.enabled = on })
    ;(kind === 'audio' ? setMic : setCam)(on)
  }

  const name = account.partner?.display_name || 'pasanganmu'
  const btn = compact ? 'px-md py-xs rounded-full bg-black/80 font-label text-label-md' : 'px-lg py-md rounded-full bg-surface-elevated border border-border-subtle font-label text-label-lg'

  return (
    <div className={compact
      ? `fixed right-2 bottom-24 z-[55] flex flex-col items-end gap-xs text-white ${inCall ? 'w-32' : 'w-auto'}`
      : 'w-full max-w-[32rem] mx-auto p-lg pb-3xl flex flex-col gap-md'}>
      {error && <p role="alert" className="p-md rounded-md bg-warning-container text-on-warning-container">{error}</p>}
      <div className={`relative aspect-[3/4] rounded-lg overflow-hidden bg-surface ${compact ? 'w-full shadow-lg' : ''} ${compact && !inCall ? 'hidden' : ''}`}>
        <video ref={theirs} autoPlay playsInline aria-label={`Video ${name}`} className="w-full h-full object-cover" />
        {!connected && (
          <p className={`absolute inset-0 flex items-center justify-center text-center ${compact ? 'p-sm text-body-sm' : 'p-xl'}`}>
            {inCall ? `Menunggu ${name} bergabung…` : waiting ? `${name} sudah menunggu` : `Video call sama ${name}`}
          </p>
        )}
        <video ref={mine} autoPlay playsInline muted aria-label="Video kamu"
          className={`absolute bottom-1 right-1 w-1/3 aspect-[3/4] object-cover rounded-md border border-border-subtle -scale-x-100 ${inCall ? '' : 'hidden'}`} />
      </div>
      <div className={`flex gap-xs ${compact ? 'flex-col items-end' : 'justify-center flex-wrap'}`}>
        {inCall ? (
          <>
            <button type="button" className={btn} onClick={() => toggle('audio', !mic)}>{mic ? 'Matikan mik' : 'Nyalakan mik'}</button>
            <button type="button" className={btn} onClick={() => toggle('video', !cam)}>{cam ? 'Matikan kamera' : 'Nyalakan kamera'}</button>
            <button type="button" className={`${compact ? 'px-md py-xs text-label-md' : 'px-lg py-md text-label-lg'} rounded-full bg-error text-white font-label`} onClick={leave}>Akhiri</button>
          </>
        ) : (
          <button type="button" disabled={!ready} className="px-xl py-md shadow-lg rounded-full bg-primary text-on-primary font-label text-label-lg disabled:opacity-40" onClick={() => void join()}>
            {waiting ? 'Gabung' : compact ? 'Video call' : 'Mulai panggilan'}
          </button>
        )}
      </div>
    </div>
  )
}
