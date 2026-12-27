import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import Avatar from '../components/Avatar'
import { supabase } from '../lib/supabase'
import type { Account } from '../lib/data'

type Message = { id: string; sender_id: string; body: string | null; created_at: string }

export default function Chat({ account }: { account: Account }) {
  const [conversationId, setConversationId] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const bottom = useRef<HTMLDivElement>(null)

  useEffect(() => {
    supabase.from('conversations').select('id')
      .eq('space_id', account.spaceId!).eq('conversation_type', 'direct').single()
      .then(({ data, error }) => {
        if (error) setError(error.message)
        else setConversationId(data.id)
      })
  }, [account.spaceId])

  const load = useCallback(async () => {
    if (!conversationId) return
    const { data, error } = await supabase.from('messages')
      .select('id, sender_id, body, created_at')
      .eq('conversation_id', conversationId).is('deleted_at', null)
      .order('created_at', { ascending: false }).limit(100)
    if (error) setError(error.message)
    else { setMessages(data.reverse()); setError('') }
  }, [conversationId])

  useEffect(() => {
    void load()
    // Cadangan kalau Realtime putus.
    const timer = window.setInterval(() => void load(), 5000)
    const ch = supabase.channel(`space:${account.spaceId}`, { config: { private: true } })
      .on('broadcast', { event: 'message' }, () => void load())
    channel.current = ch
    void supabase.realtime.setAuth().then(() => {
      if (channel.current === ch) ch.subscribe()
    })
    return () => {
      window.clearInterval(timer)
      channel.current = null
      void supabase.removeChannel(ch)
    }
  }, [account.spaceId, load])

  const lastId = messages[messages.length - 1]?.id
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }) }, [lastId])

  async function send(e: FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body || !conversationId || busy) return
    setBusy(true)
    const { error } = await supabase.from('messages')
      .insert({ conversation_id: conversationId, sender_id: account.me.id, body })
    if (error) setError(error.message)
    else {
      setText('')
      await load()
      void channel.current?.send({ type: 'broadcast', event: 'message', payload: {} })
    }
    setBusy(false)
  }

  const partnerName = account.partner?.display_name || 'pasanganmu'
  const day = (iso: string) => new Date(iso).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="flex-1 flex flex-col justify-end p-lg pb-3xl">
      {messages.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center gap-md text-center py-3xl">
          {account.partner && <div className="py-xl"><Avatar profile={account.partner} className="w-16 h-16" /></div>}
          <p className="font-title text-title-md text-on-surface">{partnerName}</p>
          <p className="font-body text-body-md text-on-surface-muted">Belum ada pesan. Sapa dulu 👋</p>
        </div>
      )}
      {messages.map((m, i) => {
        const mine = m.sender_id === account.me.id
        const newDay = i === 0 || day(messages[i - 1].created_at) !== day(m.created_at)
        const next = messages[i + 1]
        const lastInGroup = !next || next.sender_id !== m.sender_id || day(next.created_at) !== day(m.created_at)
        return (
          <Fragment key={m.id}>
            {newDay && (
              <p className="self-center my-md px-md py-xs rounded-full bg-surface font-label text-label-sm text-on-surface-muted">{day(m.created_at)}</p>
            )}
            <div className={`flex flex-col max-w-[80%] ${mine ? 'self-end items-end' : 'self-start items-start'} ${lastInGroup ? 'mb-md' : 'mb-xs'}`}>
              <div className={`px-md py-sm rounded-lg ${mine ? 'bg-primary text-on-primary' : 'bg-surface-elevated text-on-surface'} ${lastInGroup ? (mine ? 'rounded-br-sm' : 'rounded-bl-sm') : ''}`}>
                <p className="font-body text-body-lg whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>
                <p className="text-right font-label text-[10px] opacity-70">
                  {new Date(m.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>
          </Fragment>
        )
      })}
      {/* scroll-mb menjaga pesan terakhir tidak ketutup kolom ketik */}
      <div ref={bottom} className="scroll-mb-[10rem]" />

      <form onSubmit={send} className="fixed bottom-16 left-0 right-0 z-20 flex flex-col gap-xs px-md py-sm bg-surface border-t border-border-subtle">
        {error && <p role="alert" className="font-body text-body-sm text-error">{error}</p>}
        <div className="flex items-center gap-sm">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={10000} placeholder="Tulis pesan…" aria-label="Tulis pesan" enterKeyHint="send"
            className="flex-1 min-w-0 h-11 px-lg rounded-full bg-surface-elevated border border-border-subtle text-on-surface font-body text-[16px]" />
          <button type="submit" aria-label="Kirim" onPointerDown={(e) => e.preventDefault()} disabled={busy || !text.trim() || !conversationId}
            className="w-11 h-11 shrink-0 rounded-full bg-primary text-on-primary flex items-center justify-center disabled:opacity-50">
            <span className="material-symbols-outlined" style={{ fontSize: 20 }} aria-hidden="true">send</span>
          </button>
        </div>
      </form>
    </div>
  )
}
