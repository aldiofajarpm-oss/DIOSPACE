import { supabase } from './supabase'
import { rtcConfig } from './screen'

const base = rtcConfig.iceServers ?? []

// Kalau gagal, sambungan tetap dicoba langsung (STUN).
export async function loadTurn() {
  try {
    const { data } = await supabase.auth.getSession()
    if (!data.session) return
    const res = await fetch('/api/turn', { headers: { Authorization: `Bearer ${data.session.access_token}` } })
    if (!res.ok) return console.warn('TURN tidak aktif:', res.status)
    const { iceServers } = await res.json()
    // Port 53 diblokir browser dan cuma memperlambat.
    const list: RTCIceServer[] = [iceServers].flat().map((s: RTCIceServer) => ({ ...s, urls: [s.urls].flat().filter((u) => !/:53(\?|$)/.test(u)) }))
    rtcConfig.iceServers = [...base, ...list]
  } catch (e) {
    console.warn('TURN tidak aktif:', e)
  }
}
