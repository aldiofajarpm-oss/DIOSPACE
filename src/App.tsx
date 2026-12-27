import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isConfigured, supabase } from './lib/supabase'
import { loadAccount, type Account } from './lib/data'
import { handleLinkClick, navigate, usePath } from './lib/router'
import { clearInvite } from './lib/invite'
import Shell from './components/Shell'
import Preview from './components/Preview'
import Login from './pages/Login'
import Pair from './pages/Pair'
import Settings from './pages/Settings'
import Chat from './pages/Chat'
import Home from './pages/preview/Home'
import Watch from './pages/preview/Watch'
import Call from './pages/preview/Call'
import Memories from './pages/preview/Memories'

const PAGES: Record<string, () => React.JSX.Element> = {
  '/': Home, '/watch': Watch, '/call': Call, '/memories': Memories,
}
const Center = ({ children }: { children: React.ReactNode }) => (
  <div className="min-h-screen flex flex-col items-center justify-center gap-md p-lg text-center font-body text-body-md">{children}</div>
)

export default function App() {
  const path = usePath()
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [account, setAccount] = useState<Account | null>(null)
  const [error, setError] = useState('')
  const userId = session?.user.id
  const currentUser = useRef(userId)
  currentUser.current = userId

  useEffect(() => {
    if (!isConfigured) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const refresh = useCallback(async () => {
    if (!userId) return
    try {
      const next = await loadAccount(userId)
      // Ignore a late answer for an account that has since signed out.
      if (currentUser.current !== userId) return
      setAccount(next)
      setError('')
    } catch (e) {
      setError((e as Error).message)
    }
  }, [userId])

  useEffect(() => { setAccount(null); void refresh() }, [refresh])

  // While unpaired, check for the partner; once paired, notice an unpair.
  const paired = Boolean(account?.partner)
  useEffect(() => {
    if (!userId) return
    const id = window.setInterval(() => void refresh(), paired ? 15000 : 4000)
    return () => window.clearInterval(id)
  }, [userId, paired, refresh])

  useEffect(() => { if (paired) clearInvite() }, [paired])
  useEffect(() => { if (paired && path === '/pair') navigate('/') }, [paired, path])

  if (!isConfigured) return <Center>Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY (lihat .env.example).</Center>
  if (session === undefined) return <Center>Memuat…</Center>
  if (!session) return <Login />
  if (!account || account.me.id !== userId) {
    return (
      <Center>
        {error || 'Memuat akun…'}
        {error && <button type="button" onClick={() => void refresh()} className="underline">Coba lagi</button>}
      </Center>
    )
  }
  if (!account.partner) return <Pair account={account} refresh={refresh} />

  const Page = PAGES[path] ?? Home
  return (
    <div onClick={handleLinkClick}>
      <Shell account={account} path={path}>
        {path === '/settings'
          ? <Settings account={account} email={session.user.email ?? ''} refresh={refresh} />
          : path === '/messages'
            ? <Chat account={account} />
            : <Preview><Page /></Preview>}
      </Shell>
    </div>
  )
}
