import { useCallback, useEffect, useRef, useState } from 'react'

export type Signal = { type: 'join' | 'offer' | 'answer' | 'stop'; sid?: string; sdp?: RTCSessionDescriptionInit }

// Tunggu kandidat jaringan terkumpul, supaya cukup sekali kirim.
export const gathered = (pc: RTCPeerConnection) => new Promise<void>((done) => {
  if (pc.iceGatheringState === 'complete') return done()
  pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') done() })
  setTimeout(done, 3000)
})

export function useScreenShare(send: (s: Signal) => void) {
  const [local, setLocal] = useState<MediaStream | null>(null)
  const [remote, setRemote] = useState<MediaStream | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const peer = useRef<RTCPeerConnection | null>(null)
  const sid = useRef('')
  const out = useRef(send)
  out.current = send

  const close = () => { peer.current?.close(); peer.current = null; setRemote(null) }
  const connect = () => {
    close()
    return (peer.current = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }))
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
    out.current({ type: 'stop' })
  }, [])

  async function start(source?: MediaStream) {
    const s = source ?? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
    stop()
    stream.current = s
    setLocal(s)
    s.getVideoTracks()[0].addEventListener('ended', stop)
    await offer()
  }

  const receive = useRef(async (_: Signal) => {})
  receive.current = async (m) => {
    if (m.type === 'join') return offer()
    if (m.type === 'stop') { if (!stream.current) close(); return }
    if (m.type === 'offer' && !stream.current) {
      const pc = connect()
      pc.ontrack = (e) => setRemote(e.streams[0])
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') close() }
      await pc.setRemoteDescription(m.sdp!)
      await pc.setLocalDescription(await pc.createAnswer())
      await gathered(pc)
      if (peer.current === pc) out.current({ type: 'answer', sid: m.sid, sdp: pc.localDescription!.toJSON() })
    }
    if (m.type === 'answer' && m.sid === sid.current && peer.current?.signalingState === 'have-local-offer') {
      await peer.current.setRemoteDescription(m.sdp!)
    }
  }
  const onSignal = useCallback((m: Signal) => { void receive.current(m).catch(() => {}) }, [])

  useEffect(() => () => { stop(); peer.current?.close() }, [stop])

  return { local, remote, start, stop, onSignal }
}
