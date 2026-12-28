import { useEffect, useRef, useState, type FormEvent } from 'react'

type Video = {
  id: string
  snippet: { title: string; channelTitle: string; publishedAt: string; thumbnails: { high?: { url: string }; medium: { url: string } } }
  contentDetails: { duration: string }
  statistics: { viewCount?: string }
  status?: { embeddable: boolean }
}

// Kategori: [nama, id kategori YouTube]
const CATS: [string, string][] = [['Semua', ''], ['Musik', '10'], ['Game', '20'], ['Hiburan', '24'], ['Komedi', '23']]
const API = 'https://www.googleapis.com/youtube/v3/'
const text = (s: string) => new DOMParser().parseFromString(s, 'text/html').documentElement.textContent ?? s

const length = (iso: string) => {
  const [, h, m, s] = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/) ?? []
  if (!h && !m && !s) return ''
  return [h, h ? (m ?? '0').padStart(2, '0') : m ?? '0', (s ?? '0').padStart(2, '0')].filter(Boolean).join(':')
}
const views = (n?: string) => n ? `${new Intl.NumberFormat('id-ID', { notation: 'compact' }).format(Number(n))} x ditonton` : ''
const ago = (date: string) => {
  const days = Math.floor((Date.now() - Date.parse(date)) / 86400_000)
  return days < 1 ? 'hari ini' : days < 30 ? `${days} hari lalu` : days < 365 ? `${Math.floor(days / 30)} bulan lalu` : `${Math.floor(days / 365)} tahun lalu`
}

export default function YouTubeSearch({ onPick }: { onPick: (url: string, title: string) => void }) {
  const key = import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [videos, setVideos] = useState<Video[]>([])
  const [status, setStatus] = useState('')
  const cache = useRef(new Map<string, Video[]>())
  const latest = useRef(0)

  async function get(path: string, params: Record<string, string>) {
    const res = await fetch(`${API}${path}?${new URLSearchParams({ ...params, key: key! })}`)
    if (!res.ok) throw new Error()
    return (await res.json()).items
  }

  async function show(cacheKey: string, load: () => Promise<Video[]>) {
    const turn = ++latest.current
    setStatus('Memuat…')
    setVideos([])
    try {
      const items = cache.current.get(cacheKey) ?? await load()
      cache.current.set(cacheKey, items)
      if (turn !== latest.current) return
      setVideos(items)
      setStatus(items.length ? '' : 'Tidak ada hasil.')
    } catch {
      if (turn === latest.current) setStatus('Gagal memuat. Cek API key atau kuota harian YouTube.')
    }
  }

  const detail = { part: 'snippet,contentDetails,statistics,status' }
  const popular = (id: string) => {
    setCat(id)
    setQ('')
    void show(`cat:${id}`, async () => ((await get('videos', { ...detail, chart: 'mostPopular', regionCode: 'ID', maxResults: '24', ...(id && { videoCategoryId: id }) })) as Video[])
      .filter((v) => v.status?.embeddable !== false))
  }

  function search(e: FormEvent) {
    e.preventDefault()
    setCat('-')
    void show(`q:${q}`, async () => {
      const found = await get('search', { part: 'id', type: 'video', videoEmbeddable: 'true', maxResults: '20', regionCode: 'ID', q })
      const ids = found.map((r: { id: { videoId: string } }) => r.id.videoId).join(',')
      return ids ? await get('videos', { ...detail, id: ids }) : []
    })
  }

  useEffect(() => {
    if (open && !videos.length) popular('')
  }, [open])

  if (!key) return <p className="text-body-sm">Pencarian YouTube belum aktif. Isi VITE_YOUTUBE_API_KEY lalu redeploy.</p>
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex items-center justify-center gap-sm py-sm rounded-full bg-white/10 border border-rose-300/30 font-label text-label-lg">
        <span aria-hidden="true" className="flex h-5 w-7 items-center justify-center rounded-sm bg-rose-500 text-white text-[10px]">▶</span>
        Jelajahi video
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="Jelajahi video" className="fixed inset-0 z-[60] flex flex-col bg-[#0f0f0f] text-white">
          <header className="flex items-center gap-sm p-sm">
            <button type="button" onClick={() => setOpen(false)} aria-label="Tutup" className="w-10 h-10 shrink-0 text-2xl">←</button>
            <form onSubmit={search} className="flex flex-1 min-w-0">
              <input type="search" required value={q} onChange={(e) => setQ(e.target.value)} placeholder="Telusuri" aria-label="Telusuri video"
                className="flex-1 min-w-0 h-10 px-md rounded-l-full bg-[#121212] border border-white/15" />
              <button type="submit" className="h-10 px-md rounded-r-full bg-white/10 border border-white/15 text-sm">Cari</button>
            </form>
          </header>
          <nav aria-label="Kategori" className="flex shrink-0 gap-sm overflow-x-auto px-sm pb-sm">
            {CATS.map(([label, id]) => (
              <button key={label} type="button" aria-pressed={cat === id} onClick={() => popular(id)}
                className="shrink-0 px-md py-xs rounded-md bg-white/10 text-sm aria-pressed:bg-white aria-pressed:text-black">{label}</button>
            ))}
          </nav>
          <main className="flex-1 overflow-y-auto pb-3xl">
            {status && <p role="status" className="p-lg text-center text-sm">{status}</p>}
            <div className="grid gap-lg md:grid-cols-3 md:p-md">
              {videos.map((v) => (
                <button key={v.id} type="button" className="block text-left"
                  onClick={() => { setOpen(false); onPick(`https://www.youtube.com/watch?v=${v.id}`, text(v.snippet.title)) }}>
                  <span className="relative block">
                    <img src={(v.snippet.thumbnails.high ?? v.snippet.thumbnails.medium).url} alt="" loading="lazy" className="w-full aspect-video object-cover md:rounded-md" />
                    <span className="absolute right-2 bottom-2 px-1 rounded-sm bg-black/80 text-xs">{length(v.contentDetails.duration)}</span>
                  </span>
                  <span className="flex gap-md p-md">
                    <span aria-hidden="true" className="flex w-9 h-9 shrink-0 items-center justify-center rounded-full bg-white/15">{v.snippet.channelTitle.slice(0, 1)}</span>
                    <span className="min-w-0">
                      <span className="block line-clamp-2 text-[15px] leading-snug">{v.snippet.title}</span>
                      <span className="block mt-1 text-xs text-white/60">{[v.snippet.channelTitle, views(v.statistics.viewCount), ago(v.snippet.publishedAt)].filter(Boolean).join(' · ')}</span>
                    </span>
                  </span>
                </button>
              ))}
            </div>
            {videos.length > 0 && <p className="text-center text-xs text-white/40">Video dari YouTube</p>}
          </main>
        </div>
      )}
    </>
  )
}
