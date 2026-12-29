import { useEffect, useRef } from 'react'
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
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin) return
      if (e.data === 'card-clash:back') navigate('/games')
      if (e.data === 'card-clash:ready') frame.current?.contentWindow?.postMessage({ type: 'profiles', p1: card(account.me, 'Kamu'), p2: card(account.partner!, 'Pasangan') }, location.origin)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [account])
  return <iframe ref={frame} title="Card Clash" src="/card-clash/index.html" allow="autoplay" className="fixed inset-0 z-[55] h-dvh w-full border-0 bg-[#140b17]" />
}
