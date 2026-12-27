import { useCallback, useEffect, useRef, useState } from 'react'

export type Signal = { type: 'join' | 'offer' | 'answer' | 'stop'; sid?: string; sdp?: RTCSessionDescriptionInit }

// STUN saja sering gagal di jaringan seluler. TURN (relay) dipakai kalau diisi di env.
const turn = import.meta.env.VITE_TURN_URL as string | undefined
export const rtcConfig: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    ...(turn ? [{
      urls: turn.split(',').map((u) => u.trim()),
      username: import.meta.env.VITE_TURN_USERNAME as string,
      credential: import.meta.env.VITE_TURN_CREDENTIAL as string,
    }] : []),
  ],
}

// Tunggu kandidat jaringan terkumpul, supaya cukup sekali kirim.
export const gathered = (pc: RTCPeerConnection) => new Promise<void>((done) => {
  if (pc.iceGatheringState === 'complete') return done()
  pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') done() })
  setTimeout(done, 3000)
})

// Video beresolusi besar bikin HP tidak kuat encode, jadi diperkecil ke sekitar 480p.
async function lighten(pc: RTCPeerConnection) {
  for (const sender of pc.getSenders()) {
    if (sender.track?.kind !== 'video') continue
    const { width, height } = sender.track.getSettings()
    const p = sender.getParameters()
    if (!p.encodings?.length) continue
    p.encodings[0].maxBitrate = 1_500_000
    if (width && height) p.encodings[0].scaleResolutionDownBy = Math.max(1, Math.min(width, height) / 480)
    await sender.setParameters(p).catch(() => {})
  }
}

export function useScreenShare(send: (s: Signal) => void) {
  const [local, setLocal] = useState<MediaStream | null>(null)
  const [remote, setRemote] = useState<MediaStream | null>(null)
  const [failed, setFailed] = useState(false)
  const stream = useRef<MediaStream | null>(null)
  const peer = useRef<RTCPeerConnection | null>(null)
  const sid = useRef('')
  const fromFile = useRef(false)
  const out = useRef(send)
  out.current = send

  const close = () => { peer.current?.close(); peer.current = null; setRemote(null) }
  const connect = () => {
    close()
    setFailed(false)
    const pc = (peer.current = new RTCPeerConnection(rtcConfig))
    pc.onconnectionstatechange = () => {
      if (peer.current !== pc || pc.connectionState !== 'failed') return
      setFailed(true)
      close()
    }
    return pc
  }

  async function offer() {
    const s = stream.current
    if (!s) return
    const pc = connect()
    const id = (sid.current = String(Math.random()))
    s.getTracks().forEach((t) => pc.addTrack(t, s))
    await pc.setLocalDescription(await pc.createOffer())
    await gathered(pc)
    if (peer.current === pc) out.current({ type: 'offer', sid: id, sdp: pc.localDescription!.toJSON() })
  }

  const stop = useCallback(() => {
    if (!stream.current) return
    stream.current.getTracks().forEach((t) => t.stop())
    stream.current = null
    setLocal(null)
    close()
    setFailed(false)
    out.current({ type: 'stop' })
  }, [])

  async function start(source?: MediaStream) {
    const s = source ?? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
    stop()
    stream.current = s
    fromFile.current = Boolean(source)
    setLocal(s)
    s.getVideoTracks()[0].addEventListener('ended', stop)
    await offer()
  }

  const receive = useRef(async (_: Signal) => {})
  receive.current = async (m) => {
    if (m.type === 'join') return offer()
    if (m.type === 'stop') { if (!stream.current) { close(); setFailed(false) } return }
    if (m.type === 'offer' && !stream.current) {
      const pc = connect()
      pc.ontrack = (e) => setRemote(e.streams[0])
      await pc.setRemoteDescription(m.sdp!)
      await pc.setLocalDescription(await pc.createAnswer())
      await gathered(pc)
      if (peer.current === pc) out.current({ type: 'answer', sid: m.sid, sdp: pc.localDescription!.toJSON() })
    }
    if (m.type === 'answer' && m.sid === sid.current && peer.current?.signalingState === 'have-local-offer') {
      const pc = peer.current
      await pc.setRemoteDescription(m.sdp!)
      // Hanya untuk video dari perangkat; share screen tetap tajam.
      if (fromFile.current) await lighten(pc)
    }
  }
  const onSignal = useCallback((m: Signal) => { void receive.current(m).catch(() => {}) }, [])

  useEffect(() => () => { stop(); peer.current?.close() }, [stop])

  return { local, remote, failed, start, stop, onSignal }
}
