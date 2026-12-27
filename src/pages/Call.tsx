import { useEffect, useRef, useState } from 'react'
import CallPanel, { type Signal } from '../components/CallPanel'
import { supabase } from '../lib/supabase'
import type { Account } from '../lib/data'

export default function Call({ account }: { account: Account }) {
  const [ready, setReady] = useState(false)
  const signal = useRef<(m: Signal) => void>(() => {})
  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null)

  useEffect(() => {
    const ch = supabase.channel(`space:${account.spaceId}`, { config: { private: true } })
      .on('broadcast', { event: 'call' }, (m: any) => signal.current(m.payload))
    channel.current = ch
    void supabase.realtime.setAuth().then(() => {
      if (channel.current === ch) ch.subscribe((status) => setReady(status === 'SUBSCRIBED'))
    })
    return () => { channel.current = null; void supabase.removeChannel(ch) }
  }, [account.spaceId])

  return <CallPanel account={account} ready={ready} signal={signal}
    send={(payload) => void channel.current?.send({ type: 'broadcast', event: 'call', payload })} />
}
