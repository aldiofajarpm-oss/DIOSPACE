import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { navigate } from '../lib/router'
import Avatar from '../components/Avatar'
import ThrowDice, { type DieMsg } from '../components/ThrowDice'
import Badges, { loadStats } from '../components/Badges'
import type { Account } from '../lib/data'
import { botMove, COLORS, FINISH, HOME, move, moves, newGame, pass, playerKey, roll, SAFE, START, TRACK, type Color, type Game } from '../lib/ludo'
import { isMuted, setMuted, sfx, unlock, useLudoFx, type Burst } from '../lib/ludoFx'

const SPARK = 'M0-.3Q.05-.05.3 0 .05.05 0 .3-.05.05-.3 0-.05-.05 0-.3Z'
const HUE: Record<Color, { name: string; main: string; pawn: string }> = {
  pink: { name: 'Pink', main: '#f48ca8', pawn: 'kelinci_pink' },
  yellow: { name: 'Kuning', main: '#f0c75e', pawn: 'kucing_kuning' },
  blue: { name: 'Biru', main: '#86c5ee', pawn: 'beruang_biru' },
  green: { name: 'Mint', main: '#86cfa0', pawn: 'kodok_mint' },
}
const DIRS = ['depan', 'belakang', 'kanan', 'kiri'] as const
const sprite = (c: Color, d: (typeof DIRS)[number] = 'depan') => `/ludo/${HUE[c].pawn}/${d}.png`

// Pusat tiap kolom/baris grid 13x13, dalam piksel papan 1024 (jaraknya tidak rata di tengah).
const AXIS = [96, 168, 239, 311, 382, 440, 512, 583, 642, 713, 784, 856, 927]
const AXIS_Y = [92, 163, 235, 307, 379, 440, 512, 583, 645, 716, 788, 860, 932]
// Lubang bulat 2x2 di tiap markas: [x kiri, x kanan, y atas, y bawah].
const YARD: Record<Color, number[]> = {
  pink: [148, 286, 144, 279], yellow: [743, 877, 144, 279], blue: [742, 876, 747, 882], green: [147, 286, 747, 882],
}
const pct = (v: number) => (v / 1024) * 100

// c, r = petak grid (untuk arah hadap); x, y = persen papan.
function spot(color: Color, i: number, p: number) {
  if (p < 0) {
    const [l, r, t, b] = YARD[color]
    return { c: -1, r: -1, x: pct(i % 2 ? r : l), y: pct(i < 2 ? t : b) }
  }
  if (p >= FINISH) return { c: 6, r: 6, x: pct(512 + (COLORS.indexOf(color) - 1.5) * 34), y: pct(528) }
  const [c, r] = p <= 42 ? TRACK[(START[color] + p) % 44] : HOME[color][p - 43]
  return { c, r, x: pct(AXIS[c]), y: pct(AXIS_Y[r]) }
}

// Putar posisi searah jarum jam sebanyak turn x 90 derajat.
function turned<T extends { x: number; y: number }>(s: T, turn: number): T {
  let { x, y } = s
  for (let k = 0; k < turn; k++) [x, y] = [100 - y, x]
  return { ...s, x, y }
}

// Arah dari petak sebelumnya ke petak sekarang (returning = sedang mundur ke markas).
function facing(color: Color, i: number, p: number, returning: boolean, turn: number) {
  if (p < 0) return 'depan'
  const to = turned(spot(color, i, p), turn), from = turned(spot(color, i, returning ? p + 1 : p - 1), turn)
  if (from.c < 0) return 'depan'
  return to.x - from.x > 1 ? 'kanan' : from.x - to.x > 1 ? 'kiri' : to.y > from.y ? 'depan' : 'belakang'
}

function Board({ turn, game, pieces, burst, can, onPick }: { turn: number; game: Game; pieces: Game['pieces']; burst: Burst | null; can: number[]; onPick: (i: number) => void }) {
  const tokens = COLORS.filter((c) => game.players[c]).flatMap((color) => pieces[color].map((p, i) => ({ color, i, p, ...turned(spot(color, i, p), turn) })))
  const at = burst && turned(spot(burst.color, burst.i, burst.p), turn)
  const board = { src: '/ludo/ludo_board_pastel_1024.png', srcSet: '/ludo/ludo_board_pastel_512.png 512w, /ludo/ludo_board_pastel_1024.png 1024w', sizes: '(max-width: 448px) 100vw, 448px', alt: '', draggable: false }
  return (
    <div className="relative aspect-square w-full select-none" role="group" aria-label="Papan Ludo">
      <img {...board} className="absolute inset-0 h-full w-full" style={{ transform: `rotate(${turn * 90}deg)` }} />
      {/* Hati di tengah tetap tegak walau papan diputar. */}
      <img {...board} className="absolute inset-0 h-full w-full" style={{ clipPath: 'inset(42%)' }} />
      {tokens.map((t) => {
        const active = t.color === game.turn && can.includes(t.i)
        const same = tokens.filter((o) => o.x === t.x && o.y === t.y)
        const shift = (same.indexOf(t) - (same.length - 1) / 2) * 2.2
        // Target < posisi tampil = bidak termakan dan sedang pulang.
        const returning = game.pieces[t.color][t.i] < t.p
        return (
          <button key={t.color + t.i} type="button" disabled={!active} aria-label={`Bidak ${HUE[t.color].name} ${t.i + 1}`} onClick={() => onPick(t.i)}
            className={`absolute aspect-square w-[10%] -translate-x-1/2 -translate-y-[82%] ${active ? 'cursor-pointer' : 'pointer-events-none'}`}
            style={{ left: `${t.x + shift}%`, top: `${t.y}%`, zIndex: Math.round(t.y) + (active ? 100 : 0), transition: 'left .22s, top .22s' }}>
            {active && <span className="absolute inset-x-[8%] bottom-[-4%] h-[40%] animate-pulse rounded-[50%] border-2 border-white bg-white/60" />}
            <span key={t.p} className="ludo-hop relative block h-full w-full">
              <img src={sprite(t.color, facing(t.color, t.i, t.p, returning, turn))} alt="" draggable={false} className="h-full w-full" style={{ filter: 'drop-shadow(0 3px 2px rgb(30 20 60 / .45))' }} />
            </span>
          </button>
        )
      })}
      {burst && at && (
        <div key={burst.id} className="pointer-events-none absolute z-[200] aspect-square w-[14%] -translate-x-1/2 -translate-y-1/2" style={{ left: `${at.x}%`, top: `${at.y}%` }}>
          <svg viewBox="-1 -1 2 2" className="ludo-burst h-full w-full overflow-visible">
            <circle r={0.5} fill="none" stroke="#fff" strokeWidth={0.1} />
            {Array.from({ length: 8 }, (_, k) => <path key={k} d={SPARK} transform={`rotate(${k * 45}) translate(0 -.75)`} fill={k % 2 ? '#fff' : HUE[burst.color].main} />)}
          </svg>
        </div>
      )}
    </div>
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
  const [die, setDie] = useState<DieMsg | null>(null)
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
        else if (payload.die) setDie(payload.die)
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
  const fx = useLudoFx(setup ? null : game)
  const [mute, setMute] = useState(isMuted)
  // Preload papan & semua arah supaya tidak kedip saat bidak berbelok.
  useEffect(() => {
    for (const src of COLORS.flatMap((c) => DIRS.map((d) => sprite(c, d)))) new Image().src = src
  }, [])
  const rollDice = () => { if (game && mine && !fx.busy && game.dice === null && !game.winner) commit(roll(game)) }

  // Bot jalan sendiri; langkah yang cuma satu pilihan dijalankan otomatis.
  useEffect(() => {
    if (!game || !driving || fx.busy) return
    const list = moves(game)
    const auto = game.dice === null ? (owner === 'bot' ? () => roll(game) : null)
      : !list.length ? () => pass(game)
      : owner === 'bot' ? () => move(game, botMove(game))
      : new Set(list.map((i) => game.pieces[game.turn][i])).size === 1 ? () => move(game, list[0]) : null
    if (!auto) return
    const t = window.setTimeout(() => commit(auto()), 600)
    return () => window.clearTimeout(t)
  }, [game, driving, owner, commit, fx.busy])

  function start() {
    const players: Game['players'] = { [color]: me }
    const opposite = COLORS[(COLORS.indexOf(color) + 2) % 4]
    if (together) players[opposite] = partner.id
    if (bots) for (const c of COLORS) players[c] ??= 'bot'
    commit(newGame(me, players, { ...saved, ...game?.stats }))
  }

  const label = (c: Color) => game!.players[c] === me ? account.me.display_name || 'Kamu' : game!.players[c] === 'bot' ? `Bot ${HUE[c].name}` : partner.display_name || 'Pasangan'
  // corner: 0 kiri atas, 1 kanan atas, 2 kanan bawah, 3 kiri bawah. Warnaku selalu di kiri bawah.
  const mineColor = game && COLORS.find((c) => game.players[c] === me)
  const turnBoard = mineColor ? (3 - COLORS.indexOf(mineColor) + 4) % 4 : 0
  function card(corner: number): ReactNode {
    const c = COLORS[(corner - turnBoard + 4) % 4]
    if (!game!.players[c]) return <div key={c} />
    const turn = game!.turn === c, right = corner === 1 || corner === 2
    const stats = game!.stats?.[playerKey(game!.players, c)]
    const wins = stats?.wins ?? 0
    return (
      <div key={c} className={`flex min-w-0 max-w-full items-center gap-1.5 rounded-xl border-2 px-1.5 py-0.5 ${right ? 'flex-row-reverse justify-self-end' : 'justify-self-start'} ${turn ? 'bg-white/20' : 'bg-white/10'}`} style={{ borderColor: turn ? HUE[c].main : 'transparent' }}>
        {game!.players[c] === 'bot'
          ? <img src={sprite(c)} alt="" className="h-7 w-7 shrink-0 rounded-full bg-white/90" />
          : <span className="flex h-10 w-10 shrink-0 items-center justify-center"><Avatar profile={game!.players[c] === me ? account.me : partner} className="w-6 h-6" /></span>}
        <p className="flex min-w-0 items-center gap-1 text-xs font-semibold text-[#ffeacb]">
          <span className="truncate">{label(c)}</span>{game!.players[c] !== 'bot' && <Badges stats={stats} />}<span className="text-pink-300">♥{game!.pieces[c].filter((p) => p === FINISH).length}</span>{wins >= 3 && <span className="text-orange-300">🔥{wins}</span>}
        </p>
      </div>
    )
  }
  const icon = 'w-11 h-11 rounded-full bg-white/10 border border-white/20 flex items-center justify-center'
  const chip = (on: boolean) => `flex-1 rounded-2xl border-2 px-3 py-3 ${on ? 'border-pink-300 bg-white/15' : 'border-white/15'}`

  return (
    <div onPointerDown={unlock} onKeyDown={unlock} className="fixed inset-0 z-[55] overflow-y-auto text-white bg-linear-to-b from-[#1d1c3c] via-[#3a2d5c] to-[#6b4f80]" style={{ fontFamily: 'Fredoka, sans-serif' }}>
      <div className="mx-auto flex min-h-full w-full max-w-[28rem] flex-col gap-3 p-4">
        <header className="flex items-center gap-2">
          <button type="button" aria-label="Keluar game" className={icon} onClick={() => navigate('/watch')}>💗</button>
          <div className="flex-1 text-center">
            <p className="inline-block rounded-full border border-violet-300/70 px-3 text-xs text-[#ffc9a8]">✦ DIO SPACE</p>
            <h1 className="text-3xl font-bold text-[#ffeacb]">Ludo Bareng</h1>
          </div>
          <button type="button" aria-label={mute ? 'Nyalakan suara' : 'Matikan suara'} className={icon} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) { unlock(); sfx.six() } }}>{mute ? '🔇' : '🔊'}</button>
          <button type="button" aria-label="Pengaturan game" className={icon} onClick={() => setSetup(true)}>⚙️</button>
          <button type="button" aria-label="Chat" className={icon} onClick={() => navigate('/messages')}>💬</button>
        </header>

        {setup || !game ? (
          <div className="my-auto flex flex-col gap-4">
            <button type="button" className="rounded-2xl border-2 border-white/20 bg-white/10 py-3 font-semibold" onClick={() => navigate('/games/cards')}>🃏 Main Card Clash</button>
            <p className="text-center">Pilih warna</p>
            <div className="flex gap-2">
              {COLORS.map((c) => (
                <button key={c} type="button" aria-pressed={color === c} className={chip(color === c)} onClick={() => setColor(c)}>
                  <img src={sprite(c)} alt="" className="w-full" />{HUE[c].name}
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
            <div className="grid grid-cols-2 items-center gap-2">{[0, 1].map(card)}</div>
            <Board turn={turnBoard} game={game} pieces={fx.pieces!} burst={fx.burst} can={mine && !fx.busy ? can : []} onPick={(i) => commit(move(game, i))} />
            <div className="grid grid-cols-2 items-center gap-2">{[3, 2].map(card)}</div>
            <p role="status" className="text-center text-sm text-white/80">{game.winner ? '' : mine ? 'Giliranmu' : `Awas, giliran ${label(game.turn)}!`}</p>
            <div className="flex flex-col items-center gap-2">
                <ThrowDice rolling={fx.rolling} remote={die} onRoll={rollDice} send={(m) => send({ die: m })}
                  canThrow={mine && !fx.busy && game.dice === null && !game.winner}><Dice n={fx.face} /></ThrowDice>
                <button type="button" disabled={!mine || fx.busy || game.dice !== null || Boolean(game.winner)} onClick={rollDice}
                  className="rounded-full bg-[#f48ca8] px-5 py-2 font-semibold shadow-lg disabled:opacity-50">🎲 Kocok Dadu</button>
              </div>
            {fx.won && Array.from({ length: 36 }, (_, k) => <span key={k} aria-hidden="true" className="ludo-confetti pointer-events-none fixed top-0 h-3 w-2" style={{ left: `${(k * 37) % 100}%`, background: HUE[COLORS[k % 4]].main, animationDelay: `${(k % 12) * -0.22}s` }} />)}
            {fx.won && game.winner && <p role="status" className="text-center text-xl font-bold">🎉 {label(game.winner)} menang!</p>}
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
