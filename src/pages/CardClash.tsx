import { useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { navigate } from '../lib/router'
import { BORDERS } from '../components/Avatar'
import type { Account, Profile } from '../lib/data'

const card = (p: Profile, fallback: string) => ({
  name: p.display_name || fallback, photo: p.avatar_url,
  border: BORDERS[p.avatar_border ?? ''] ? `/borders/${p.avatar_border}.webp?v=4` : null,
  scale: BORDERS[p.avatar_border ?? '']?.scale ?? 1,
})

// Card Clash adalah modul vanilla JS di public/card-clash, ditampilkan penuh lewat iframe.
export default function CardClash({ account }: { account: Account }) {
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    const post = (data: object) => frame.current?.contentWindow?.postMessage(data, location.origin)
    // Channel privat yang sama dengan Ludo; hanya dua anggota ruang yang bisa masuk.
    const ch = supabase.channel(`space:${account.spaceId}`, { config: { private: true } })
      .on('broadcast', { event: 'cardclash' }, ({ payload }) => post({ type: 'net', payload }))
    let alive = true
    void supabase.realtime.setAuth().then(() => { if (alive) ch.subscribe() })
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return
      if (e.data === 'card-clash:back') navigate('/games')
      if (e.data === 'card-clash:ready') post({ type: 'profiles', p1: card(account.me, 'Kamu'), p2: card(account.partner!, 'Pasangan'), ids: { me: account.me.id, partner: account.partner!.id } })
      // Ping berikutnya akan mengulang kalau channel belum tersambung.
      if (e.data?.type === 'card-clash:net' && ch.state === 'joined') void ch.send({ type: 'broadcast', event: 'cardclash', payload: e.data.payload })
    }
    window.addEventListener('message', onMessage)
    return () => { alive = false; window.removeEventListener('message', onMessage); void supabase.removeChannel(ch) }
  }, [account])
  return <iframe ref={frame} title="Card Clash" src="/card-clash/index.html" allow="autoplay" className="fixed inset-0 z-[55] h-dvh w-full border-0 bg-[#140b17]" />
}
