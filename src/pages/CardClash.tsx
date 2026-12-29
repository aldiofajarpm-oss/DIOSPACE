import { useEffect } from 'react'
import { navigate } from '../lib/router'

// Card Clash adalah modul vanilla JS di public/card-clash, ditampilkan penuh lewat iframe.
export default function CardClash() {
  useEffect(() => {
    const onMessage = (e: MessageEvent) => { if (e.origin === location.origin && e.data === 'card-clash:back') navigate('/games') }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])
  return <iframe title="Card Clash" src="/card-clash/index.html" allow="autoplay" className="fixed inset-0 z-[55] h-dvh w-full border-0 bg-[#140b17]" />
}
