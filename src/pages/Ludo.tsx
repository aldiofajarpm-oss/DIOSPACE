import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { navigate } from '../lib/router'
import Avatar from '../components/Avatar'
import Badges, { loadStats } from '../components/Badges'
import type { Account } from '../lib/data'
import { botMove, COLORS, FINISH, HOME, move, moves, newGame, pass, playerKey, roll, SAFE, START, TRACK, type Color, type Game } from '../lib/ludo'

const HUE: Record<Color, { name: string; main: string; soft: string; line: string }> = {
  pink: { name: 'Pink', main: '#f48ca8', soft: '#ffc4d2', line: '#b9617a' },
  green: { name: 'Hijau', main: '#86cfa0', soft: '#c3ecd0', line: '#4f8d68' },
  blue: { name: 'Biru', main: '#86c5ee', soft: '#bce2fb', line: '#4f7fae' },
  yellow: { name: 'Kuning', main: '#f0c75e', soft: '#ffe7a8', line: '#a8842f' },
}
const YARD: Record<Color, [number, number]> = { pink: [0, 0], green: [8, 0], blue: [8, 8], yellow: [0, 8] }
const SLOTS = [[1.25, 1.35], [3.75, 1.35], [1.25, 3.65], [3.75, 3.65]]
const STAR = 'M0-.34L.09-.11.34-.1.15.06.21.31 0 .17-.21.31-.15.06-.34-.1-.09-.11Z'
const SPARK = 'M0-.3Q.05-.05.3 0 .05.05 0 .3-.05.05-.3 0-.05-.05 0-.3Z'

// Kepala hewan: kelinci (pink), katak (hijau), beruang (biru), anak ayam (kuning).
function Head({ color }: { color: Color }) {
  const { soft, line } = HUE[color]
  const s = { fill: soft, stroke: line, strokeWidth: 0.05 }
  return (
    <g>
      {color === 'pink' && [-0.14, 0.14].map((x) => <ellipse key={x} cx={x} cy={-0.3} rx={0.09} ry={0.24} {...s} />)}
      {color === 'blue' && [-0.22, 0.22].map((x) => <circle key={x} cx={x} cy={-0.18} r={0.12} {...s} />)}
      {color === 'green' && [-0.18, 0.18].map((x) => <circle key={x} cx={x} cy={-0.2} r={0.13} {...s} />)}
      {color === 'yellow' && <path d="M-.08-.24Q0-.46 .08-.24" {...s} />}
      <ellipse rx={0.32} ry={0.27} {...s} />
      {[-0.12, 0.12].map((x) => <circle key={x} cx={x} cy={-0.02} r={0.04} fill={line} />)}
      <path d="M-.06.09Q0 .15.06.09" fill="none" stroke={line} strokeWidth={0.035} />
    </g>
  )
}
const Pawn = ({ color }: { color: Color }) => (
  <g>
    <path d="M-.28.42Q-.2-.1 0-.1T.28.42Q0 .54-.28.42Z" fill={HUE[color].soft} stroke={HUE[color].line} strokeWidth={0.05} />
    <g transform="translate(0 -.14) scale(.82)"><Head color={color} /></g>
  </g>
)

function Board({ game, can, onPick }: { game: Game; can: number[]; onPick: (i: number) => void }) {
  const tokens = COLORS.filter((c) => game.players[c]).flatMap((color) => game.pieces[color].map((p, i) => {
    const [yx, yy] = YARD[color]
    const at = p < 0 ? [yx + SLOTS[i][0] - 0.5, yy + SLOTS[i][1] - 0.5]
      : p <= 42 ? TRACK[(START[color] + p) % 44] : p < FINISH ? HOME[color][p - 43] : [6 + (COLORS.indexOf(color) - 1.5) * 0.45, 6.2]
    return { color, i, p, x: at[0] + 0.5, y: at[1] + 0.5 }
  }))
  const active = (t: (typeof tokens)[number]) => t.color === game.turn && can.includes(t.i)
  return (
    <svg viewBox="-.45 -.45 13.9 13.9" className="w-full rounded-3xl" role="group" aria-label="Papan Ludo">
      <rect x={-0.38} y={-0.38} width={13.76} height={13.76} rx={0.8} fill="#3d3566" stroke="url(#rim)" strokeWidth={0.1} />
      <defs><linearGradient id="rim" x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#ffe2a8" /><stop offset=".4" stopColor="#d9a7e8" /><stop offset=".7" stopColor="#a8ecd8" /><stop offset="1" stopColor="#f7b2c8" />
      </linearGradient></defs>
      {COLORS.map((c) => {
        const [x, y] = YARD[c]
        const on = Boolean(game.players[c])
        return (
          <g key={c} transform={`translate(${x} ${y})`}>
            <rect x={0.08} y={0.08} width={4.84} height={4.84} rx={0.5} fill={on ? HUE[c].soft : '#4a4272'} stroke={on ? HUE[c].main : '#6c629a'} strokeWidth={0.1} />
            {on ? <>
              {SLOTS.map(([sx, sy]) => <circle key={`${sx}${sy}`} cx={sx} cy={sy} r={0.62} fill={HUE[c].main} opacity={0.45} />)}
              <g transform="translate(2.5 2.6) scale(1.6)"><Head color={c} /></g>
            </> : [[1.1, 1.3], [3.8, 1], [1.2, 3.9], [3.7, 3.6]].map(([sx, sy]) => <path key={`${sx}${sy}`} d={SPARK} transform={`translate(${sx} ${sy})`} fill="#8a80b8" />)}
          </g>
        )
      })}
      {TRACK.map(([x, y], n) => {
        const owner = COLORS.find((c) => START[c] === n)
        return (
          <g key={n} transform={`translate(${x + 0.5} ${y + 0.5})`}>
            <rect x={-0.46} y={-0.46} width={0.92} height={0.92} rx={0.18} fill={owner ? HUE[owner].main : '#fdf0d9'} />
            {SAFE.includes(n) && <path d={STAR} fill={owner ? '#fff6e6' : '#e8b97c'} />}
          </g>
        )
      })}
      {COLORS.flatMap((c) => HOME[c].map(([x, y]) => <rect key={`${x}-${y}`} x={x + 0.04} y={y + 0.04} width={0.92} height={0.92} rx={0.18} fill={HUE[c].soft} />))}
      <g transform="translate(6.5 6.5)">
        <path d="M0 1.2C-.5.8-1.3.2-1.3-.45-1.3-1.2-.35-1.35 0-.7.35-1.35 1.3-1.2 1.3-.45 1.3.2.5.8 0 1.2Z" fill="#ffb3b3" stroke="#ffd6c9" strokeWidth={0.1} />
        <path d="M0 .45C-.2.3-.5.05-.5-.2-.5-.5-.12-.55 0-.28.12-.55.5-.5.5-.2.5.05.2.3 0 .45Z" fill="#f2708c" />
      </g>
      {tokens.map((t) => {
        const same = tokens.filter((o) => o.x === t.x && o.y === t.y)
        const shift = (same.indexOf(t) - (same.length - 1) / 2) * 0.28
        return (
          <g key={t.color + t.i} transform={`translate(${t.x + shift} ${t.y - 0.08})`} role={active(t) ? 'button' : undefined} tabIndex={active(t) ? 0 : undefined}
            aria-label={`Bidak ${HUE[t.color].name} ${t.i + 1}`} onClick={() => active(t) && onPick(t.i)} onKeyDown={(e) => e.key === 'Enter' && active(t) && onPick(t.i)}
            className={active(t) ? 'cursor-pointer' : 'pointer-events-none'}>
            {active(t) && <circle cy={0.1} r={0.6} fill="#fff" opacity={0.6} className="animate-pulse" />}
            <Pawn color={t.color} />
          </g>
        )
      })}
    </svg>
  )
}

const DOTS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
const Dice = ({ n }: { n: number }) => (
  <div aria-label={`Dadu ${n}`} role="img" className="grid grid-cols-3 w-20 h-20 p-2 rounded-2xl bg-[#fff3e0] border-2 border-[#f0c4b0] shadow-lg">
    {Array.from({ length: 9 }, (_, i) => <span key={i} className={`m-auto w-3 h-3 rounded-full ${DOTS[n].includes(i) ? 'bg-[#e8798f]' : ''}`} />)}
  </div>
)

export default function Ludo({ account }: { account: Account }) {
  const me = account.me.id
  const partner = account.partner!
  const [game, setGame] = useState<Game | null>(null)
  const [color, setColor] = useState<Color>('blue')
  const [bots, setBots] = useState(true)
  const [together, setTogether] = useState(false)
  const [setup, setSetup] = useState(true)
  const [float, setFloat] = useState('')
  const [saved, setSaved] = useState<Game['stats'] | null>(null)
  const [note, setNote] = useState('')
  const current = useRef<Game | null>(null)
  const channel = useRef<ReturnType<typeof supabase.channel> | null>(null)

  const send = (payload: object) => void channel.current?.send({ type: 'broadcast', event: 'ludo', payload })
  const apply = useCallback((g: Game) => {
    current.current = g
    setGame(g)
    setSetup(false)
  }, [])
  const commit = useCallback((g: Game) => {
    const changed = g.stats !== current.current?.stats
    apply(g)
    send({ game: g })
    if (!changed) return
    // Hanya perangkat yang menjalankan langkah itu yang menyimpan.
    const rows = COLORS.filter((c) => g.players[c]).map((c) => playerKey(g.players, c))
      .filter((player) => g.stats[player]).map((player) => ({ space_id: account.spaceId!, player, ...g.stats[player], shown: undefined }))
    void supabase.from('ludo_streaks').upsert(rows).then(({ error }) => { if (error) setNote(`Streak gagal disimpan: ${error.message}`) })
  }, [apply, account.spaceId])

  useEffect(() => {
    void loadStats(account.spaceId!).then(({ error, stats }) => {
      if (error) setNote('Badge belum aktif. Jalankan migrasi 007 dan 008 di Supabase.')
      setSaved(stats)
    })
  }, [account.spaceId])

  useEffect(() => {
    const ch = supabase.channel(`space:${account.spaceId}`, { config: { private: true } })
      .on('broadcast', { event: 'ludo' }, ({ payload }: any) => {
        if (payload.game) apply(payload.game)
        else if (payload.ask && current.current?.players && Object.values(current.current.players).includes(partner.id)) send({ game: current.current })
        else if (payload.say) setFloat(String(payload.say).slice(0, 20))
      })
    channel.current = ch
    void supabase.realtime.setAuth().then(() => {
      if (channel.current === ch) ch.subscribe((s) => { if (s === 'SUBSCRIBED') send({ ask: true }) })
    })
    return () => { channel.current = null; void supabase.removeChannel(ch) }
  }, [account.spaceId, partner.id, apply])

  useEffect(() => {
    if (!float) return
    const t = window.setTimeout(() => setFloat(''), 2000)
    return () => window.clearTimeout(t)
  }, [float])

  const owner = game ? game.players[game.turn] : undefined
  const mine = owner === me
  const driving = Boolean(game && !game.winner && (mine || (owner === 'bot' && game.host === me)))
  const can = game ? moves(game) : []

  // Bot jalan sendiri; langkah yang cuma satu pilihan dijalankan otomatis.
  useEffect(() => {
    if (!game || !driving) return
    const list = moves(game)
    const auto = game.dice === null ? (owner === 'bot' ? () => roll(game) : null)
      : !list.length ? () => pass(game)
      : owner === 'bot' ? () => move(game, botMove(game))
      : new Set(list.map((i) => game.pieces[game.turn][i])).size === 1 ? () => move(game, list[0]) : null
    if (!auto) return
    const t = window.setTimeout(() => commit(auto()), 900)
    return () => window.clearTimeout(t)
  }, [game, driving, owner, commit])

  function start() {
    const players: Game['players'] = { [color]: me }
    const opposite = COLORS[(COLORS.indexOf(color) + 2) % 4]
    if (together) players[opposite] = partner.id
    if (bots) for (const c of COLORS) players[c] ??= 'bot'
    commit(newGame(me, players, { ...saved, ...game?.stats }))
  }

  const label = (c: Color) => game!.players[c] === me ? account.me.display_name || 'Kamu' : game!.players[c] === 'bot' ? `Bot ${HUE[c].name}` : partner.display_name || 'Pasangan'
  function card(c: Color): ReactNode {
    const turn = game!.turn === c
    const stats = game!.stats?.[playerKey(game!.players, c)]
    const wins = stats?.wins ?? 0
    return (
      <div key={c} className="flex min-w-0 items-center gap-2 rounded-2xl bg-white/10 border-2 px-3 py-2" style={{ borderColor: turn ? HUE[c].main : 'transparent' }}>
        {game!.players[c] === 'bot'
          ? <svg viewBox="-.5 -.6 1 1.1" className="w-10 h-10 shrink-0 rounded-full bg-white/90" aria-hidden="true"><Head color={c} /></svg>
          : <span className="flex w-20 h-20 shrink-0 items-center justify-center"><Avatar profile={game!.players[c] === me ? account.me : partner} className="w-9 h-9" /></span>}
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-1 font-semibold text-[#ffeacb]"><span className="max-w-full truncate">{label(c)}</span>{game!.players[c] !== 'bot' && <Badges stats={stats} />}<span className="text-pink-300">♥{game!.pieces[c].filter((p) => p === FINISH).length}</span></p>
          {wins >= 3 && <p className="text-sm font-bold text-orange-300">🔥{wins}x Win</p>}
          <p className="truncate text-xs text-white/70">{turn ? (mine ? 'Giliranmu' : `Awas, giliran ${label(c)}!`) : 'Menunggu'}</p>
        </div>
      </div>
    )
  }
  const icon = 'w-11 h-11 rounded-full bg-white/10 border border-white/20 flex items-center justify-center'
  const chip = (on: boolean) => `flex-1 rounded-2xl border-2 px-3 py-3 ${on ? 'border-pink-300 bg-white/15' : 'border-white/15'}`
  const mineColor = game && COLORS.find((c) => game.players[c] === me)

  return (
    <div className="fixed inset-0 z-[55] overflow-y-auto text-white bg-linear-to-b from-[#1d1c3c] via-[#3a2d5c] to-[#6b4f80]" style={{ fontFamily: 'Fredoka, sans-serif' }}>
      <div className="mx-auto flex min-h-full w-full max-w-[28rem] flex-col gap-3 p-4">
        <header className="flex items-center gap-2">
          <button type="button" aria-label="Keluar game" className={icon} onClick={() => navigate('/watch')}>💗</button>
          <div className="flex-1 text-center">
            <p className="inline-block rounded-full border border-violet-300/70 px-3 text-xs text-[#ffc9a8]">✦ DIO SPACE</p>
            <h1 className="text-3xl font-bold text-[#ffeacb]">Ludo Bareng</h1>
          </div>
          <button type="button" aria-label="Pengaturan game" className={icon} onClick={() => setSetup(true)}>⚙️</button>
          <button type="button" aria-label="Chat" className={icon} onClick={() => navigate('/messages')}>💬</button>
        </header>

        {setup || !game ? (
          <div className="my-auto flex flex-col gap-4">
            <p className="text-center">Pilih warna</p>
            <div className="flex gap-2">
              {COLORS.map((c) => (
                <button key={c} type="button" aria-pressed={color === c} className={chip(color === c)} onClick={() => setColor(c)}>
                  <svg viewBox="-.5 -.6 1 1.2" className="w-full" aria-hidden="true"><Pawn color={c} /></svg>{HUE[c].name}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" aria-pressed={bots} className={chip(bots)} onClick={() => setBots(!bots)}>🤖 {bots ? 'Pakai bot' : 'Tanpa bot'}</button>
              <button type="button" aria-pressed={together} className={chip(together)} onClick={() => setTogether(!together)}>💞 {together ? 'Bareng pasangan' : 'Sendiri'}</button>
            </div>
            <button type="button" disabled={(!bots && !together) || !saved} onClick={start} className="rounded-full bg-[#f48ca8] py-3 text-lg font-semibold disabled:opacity-50">Mulai</button>
            {together && <p className="text-center text-sm text-white/70">Pasanganmu buka Games juga untuk ikut.</p>}
            {game && <button type="button" className="underline" onClick={() => setSetup(false)}>Kembali ke permainan</button>}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 [&>*:only-child]:col-span-2">{COLORS.filter((c) => game.players[c] && c !== mineColor).map(card)}</div>
            <Board game={game} can={mine ? can : []} onPick={(i) => commit(move(game, i))} />
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">{mineColor && card(mineColor)}</div>
              <div className="flex flex-col items-center gap-2">
                <Dice n={game.last} />
                <button type="button" disabled={!mine || game.dice !== null || Boolean(game.winner)} onClick={() => commit(roll(game))}
                  className="rounded-full bg-[#f48ca8] px-5 py-2 font-semibold shadow-lg disabled:opacity-50">🎲 Kocok Dadu</button>
              </div>
            </div>
            {game.winner && <p role="status" className="text-center text-xl font-bold">🎉 {label(game.winner)} menang!</p>}
            <div className="mt-auto flex justify-center gap-2">
              {['😍', '👋', '🐵', '🥰', 'Semangat! ♡'].map((s) => (
                <button key={s} type="button" className="h-11 min-w-11 rounded-xl bg-white/10 border border-white/20 px-2" onClick={() => { setFloat(s); send({ say: s }) }}>{s}</button>
              ))}
            </div>
          </>
        )}
        {note && <p role="alert" className="text-center text-sm text-orange-200">{note}</p>}
        {float && <p role="status" className="pointer-events-none fixed inset-x-0 top-1/3 text-center text-5xl drop-shadow-lg">{float}</p>}
      </div>
    </div>
  )
}
