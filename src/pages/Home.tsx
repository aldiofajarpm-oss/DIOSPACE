import { useEffect, useState } from 'react'
import Avatar from '../components/Avatar'
import type { Account } from '../lib/data'
import { supabase } from '../lib/supabase'
import { youtubeId } from '../lib/watch'

export default function Home({ account }: { account: Account }) {
  const [last, setLast] = useState('')
  useEffect(() => {
    void supabase.from('watch_rooms').select('source_url')
      .eq('space_id', account.spaceId!).eq('status', 'active')
      .order('created_at').limit(1).maybeSingle()
      .then(({ data }) => setLast(youtubeId(data?.source_url ?? '') ?? ''))
  }, [account.spaceId])
  const partner = account.partner!

  return (
    <div className="w-full max-w-[32rem] mx-auto p-lg flex flex-col gap-xl">
      <header className="flex flex-col items-center gap-md pt-xl text-center">
        <div className={`flex ${account.me.avatar_border || partner.avatar_border ? 'gap-[90px] py-xl' : '-space-x-3'}`}>
          <Avatar profile={account.me} className="w-16 h-16" />
          <Avatar profile={partner} className="w-16 h-16" />
        </div>
        <h1 className="font-headline text-headline-lg">{account.me.display_name || 'Kamu'} & {partner.display_name || 'pasanganmu'}</h1>
      </header>
      <a href="/watch" className="block rounded-lg overflow-hidden bg-surface border border-border-subtle">
        {last && <img src={`https://i.ytimg.com/vi/${last}/hqdefault.jpg`} alt="" className="w-full aspect-video object-cover" />}
        <span className="block p-lg text-center bg-primary text-on-primary font-title text-title-md">{last ? 'Lanjut nonton' : 'Nonton bareng'}</span>
      </a>
      <a href="/messages" className="p-lg rounded-lg bg-surface border border-border-subtle text-center font-title text-title-md">Kirim pesan</a>
    </div>
  )
}
