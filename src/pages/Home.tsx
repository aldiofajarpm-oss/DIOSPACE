import { useEffect, useState } from 'react'
import ActiveRooms, { Contact } from '../components/ActiveRooms'
import type { Account } from '../lib/data'
import Badges, { useStats } from '../components/Badges'
import { supabase } from '../lib/supabase'
import { youtubeId } from '../lib/watch'
import { navigate } from '../lib/router'

export default function Home({ account }: { account: Account }) {
  const [last, setLast] = useState('')
  useEffect(() => {
    void supabase.from('watch_rooms').select('source_url')
      .eq('space_id', account.spaceId!).eq('status', 'active')
      .order('created_at').limit(1).maybeSingle()
      .then(({ data }) => setLast(youtubeId(data?.source_url ?? '') ?? ''))
  }, [account.spaceId])
  const partner = account.partner!
  const stats = useStats(account.spaceId!)

  return (
    <div className="w-full max-w-[32rem] mx-auto p-lg flex flex-col gap-lg">
      <h1 className="font-headline text-headline-md">Kontak</h1>
      <div className="rounded-lg bg-surface border border-border-subtle">
        <Contact profile={partner} badges={<Badges stats={stats[partner.id]} />} title={partner.display_name || 'Pasanganmu'} onClick={() => navigate('/messages')} />
        <Contact profile={account.me} badges={<Badges stats={stats[account.me.id]} />} title={account.me.display_name || 'Kamu'} onClick={() => navigate('/settings')} />
      </div>
      <ActiveRooms meId={account.me.id} />
      <a href="/watch" className="flex items-center gap-md p-md rounded-lg bg-surface border border-border-subtle font-title text-title-md">
        {last && <img src={`https://i.ytimg.com/vi/${last}/hqdefault.jpg`} alt="" className="w-24 aspect-video rounded-md object-cover" />}
        <span className="flex-1">{last ? 'Lanjut nonton' : 'Nonton bareng'}</span>
      </a>
    </div>
  )
}
