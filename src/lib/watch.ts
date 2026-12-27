export type Room = {
  id: string
  source_url: string | null
  playback_state: 'playing' | 'paused' | 'buffering' | 'ended'
  current_time_seconds: number
  last_synced_at: string
  locked_by?: string | null
}

export function youtubeId(input: string): string | null {
  try {
    const u = new URL(input.trim())
    const host = u.hostname.replace(/^(www|m|music)\./, '')
    const parts = u.pathname.split('/')
    const id = host === 'youtu.be' ? parts[1]
      : host !== 'youtube.com' ? null
      : u.pathname === '/watch' ? u.searchParams.get('v')
      : ['shorts', 'embed', 'live'].includes(parts[1]) ? parts[2] : null
    return id && /^[\w-]{11}$/.test(id) ? id : null
  } catch { return null }
}

// Posisi yang seharusnya sekarang; selama diputar, waktu terus berjalan.
export function positionAt(room: Room, now = Date.now()) {
  const base = Number(room.current_time_seconds)
  if (room.playback_state !== 'playing') return base
  return base + Math.max(0, (now - Date.parse(room.last_synced_at)) / 1000)
}

export const clock = (s: number) => {
  const t = Math.max(0, Math.floor(s))
  const mm = String(Math.floor(t / 60) % 60).padStart(t >= 3600 ? 2 : 1, '0')
  return `${t >= 3600 ? Math.floor(t / 3600) + ':' : ''}${mm}:${String(t % 60).padStart(2, '0')}`
}

export function fileUrl(input: string): string | null {
  try {
    const u = new URL(input.trim())
    return u.protocol === 'https:' && /\.(mp4|webm|ogg|m4v|mov)$/i.test(u.pathname) ? u.href : null
  } catch { return null }
}

// Elemen <video> dibuat meniru pemutar YouTube, supaya logika sinkronnya sama.
export const filePlayer = (v: () => HTMLVideoElement) => ({
  getCurrentTime: () => v().currentTime,
  getDuration: () => v().duration || 0,
  getPlayerState: () => (v().paused ? 2 : 1),
  seekTo: (t: number) => { v().currentTime = t },
  playVideo: () => { void v().play().catch(() => {}) },
  pauseVideo: () => v().pause(),
  loadVideoById(src: string, t: number) { v().src = src; v().currentTime = t; this.playVideo() },
  cueVideoById(src: string, t: number) { v().src = src; v().currentTime = t },
})

export const BUCKET = 'dio-private-media'
export const uploadPath = (source: string) => (source.startsWith('upload:') ? source.slice(7) : null)
