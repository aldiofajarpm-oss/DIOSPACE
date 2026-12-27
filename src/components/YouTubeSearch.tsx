import { useState, type FormEvent } from 'react'

type Result = { id: { videoId: string }; snippet: { title: string; channelTitle: string; thumbnails: { medium: { url: string } } } }
const text = (s: string) => new DOMParser().parseFromString(s, 'text/html').documentElement.textContent ?? s

export default function YouTubeSearch({ onPick }: { onPick: (url: string, title: string) => void }) {
  const key = import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Result[]>([])
  const [status, setStatus] = useState('')

  async function search(e: FormEvent) {
    e.preventDefault()
    setStatus('Mencari…')
    try {
      const params = new URLSearchParams({ part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: '8', q, key: key! })
      const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`)
      if (!res.ok) throw new Error()
      const items = (await res.json()).items as Result[]
      setResults(items)
      setStatus(items.length ? '' : 'Tidak ada hasil.')
    } catch {
      setStatus('Pencarian gagal. Cek API key atau kuota harian YouTube.')
    }
  }

  if (!key) return <p className="text-body-sm">Pencarian YouTube belum aktif. Isi VITE_YOUTUBE_API_KEY di .env.</p>
  return (
    <div className="flex flex-col gap-sm">
      <form onSubmit={search} className="flex gap-sm">
        <input type="search" required value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari di YouTube" aria-label="Cari di YouTube"
          className="flex-1 min-w-0 px-md py-sm rounded-full bg-white/10 border border-rose-300/30 placeholder:text-rose-200/60" />
        <button type="submit" className="px-md py-sm rounded-full bg-rose-500 text-white font-label text-label-lg">Cari</button>
      </form>
      {status && <p role="status" className="text-body-sm">{status}</p>}
      {results.map((r) => (
        <button key={r.id.videoId} type="button" className="flex gap-md items-center text-left"
          onClick={() => { setResults([]); onPick(`https://www.youtube.com/watch?v=${r.id.videoId}`, text(r.snippet.title)) }}>
          <img src={r.snippet.thumbnails.medium.url} alt="" className="w-32 aspect-video object-cover rounded-md shrink-0" />
          <span className="min-w-0">
            <span className="block font-label text-label-lg line-clamp-2">{text(r.snippet.title)}</span>
            <span className="block text-body-sm text-rose-200/70">{text(r.snippet.channelTitle)}</span>
          </span>
        </button>
      ))}
    </div>
  )
}
