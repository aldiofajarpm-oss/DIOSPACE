// Aturan Ludo: papan 13x13, lintasan 44 kotak, 4 kotak rumah per warna.
export const COLORS = ['pink', 'green', 'blue', 'yellow'] as const
export type Color = (typeof COLORS)[number]
export const START: Record<Color, number> = { pink: 1, green: 12, blue: 23, yellow: 34 }
export const SAFE = [1, 12, 23, 34, 7, 18, 29, 40]
export const FINISH = 47 // -1 = kandang, 0..42 = lintasan, 43..46 = jalur rumah
export type Game = {
  host: string; players: Partial<Record<Color, string>>; pieces: Record<Color, number[]>
  turn: Color; dice: number | null; last: number; winner: Color | null
  stats: Record<string, Stats>; six: Color | null
}
// wins = menang beruntun; couple_* hanya dari game bareng pasangan.
export type Stats = { wins: number; total_wins: number; best: number; eaten: number; couple_games: number; couple_wins: number; lucky: boolean; shown?: string[] | null }
const EMPTY: Stats = { wins: 0, total_wins: 0, best: 0, eaten: 0, couple_games: 0, couple_wins: 0, lucky: false }

export const playerKey = (players: Game['players'], c: Color) => (players[c] === 'bot' ? `bot-${c}` : players[c]!)

const line = (x: number, y: number, dx: number, dy: number, n: number) => Array.from({ length: n }, (_, i) => [x + dx * i, y + dy * i])
export const TRACK = [
  ...line(0, 5, 1, 0, 5), ...line(5, 4, 0, -1, 5), [6, 0], ...line(7, 0, 0, 1, 5), ...line(8, 5, 1, 0, 5), [12, 6],
  ...line(12, 7, -1, 0, 5), ...line(7, 8, 0, 1, 5), [6, 12], ...line(5, 12, 0, -1, 5), ...line(4, 7, -1, 0, 5), [0, 6],
]
export const HOME: Record<Color, number[][]> = {
  pink: line(1, 6, 1, 0, 4), green: line(6, 1, 0, 1, 4), blue: line(11, 6, -1, 0, 4), yellow: line(6, 11, 0, -1, 4),
}

export function newGame(host: string, players: Game['players'], stats: Game['stats'] = {}): Game {
  const pieces = { pink: [-1, -1, -1, -1], green: [-1, -1, -1, -1], blue: [-1, -1, -1, -1], yellow: [-1, -1, -1, -1] }
  return { host, players, pieces, turn: COLORS.find((c) => players[c])!, dice: null, last: 6, winner: null, stats, six: null }
}

const target = (p: number, d: number) => (p < 0 ? (d === 6 ? 0 : null) : p < FINISH && p + d <= FINISH ? p + d : null)
export const moves = (g: Game) => (g.dice === null || g.winner ? [] : [0, 1, 2, 3].filter((i) => target(g.pieces[g.turn][i], g.dice!) !== null))

function nextTurn(g: Game): Color {
  for (let i = 1; i <= 4; i++) {
    const c = COLORS[(COLORS.indexOf(g.turn) + i) % 4]
    if (g.players[c]) return c
  }
  return g.turn
}

export function roll(g: Game, d = 1 + Math.floor(Math.random() * 6)): Game {
  const key = playerKey(g.players, g.turn)
  const stats = d === 6 && g.six === g.turn && !g.stats[key]?.lucky ? { ...g.stats, [key]: { ...EMPTY, ...g.stats[key], lucky: true } } : g.stats
  return { ...g, dice: d, last: d, stats, six: d === 6 ? g.turn : null }
}
export const pass = (g: Game): Game => ({ ...g, dice: null, turn: g.dice === 6 ? g.turn : nextTurn(g) })

// Bidak lawan yang akan termakan kalau warna ini berhenti di progress p.
function victims(g: Game, color: Color, p: number): [Color, number][] {
  if (p < 0 || p > 42) return []
  const at = (START[color] + p) % 44
  if (SAFE.includes(at)) return []
  return COLORS.filter((c) => c !== color && g.players[c]).flatMap((c) =>
    g.pieces[c].flatMap((q, i): [Color, number][] => (q >= 0 && q <= 42 && (START[c] + q) % 44 === at ? [[c, i]] : [])))
}

export function move(g: Game, i: number): Game {
  if (!moves(g).includes(i)) return g
  const color = g.turn
  const to = target(g.pieces[color][i], g.dice!)!
  const eaten = victims(g, color, to)
  const pieces = structuredClone(g.pieces)
  pieces[color][i] = to
  for (const [c, j] of eaten) pieces[c][j] = -1
  const winner = pieces[color].every((p) => p === FINISH) ? color : null
  const again = g.dice === 6 || eaten.length > 0 || to === FINISH
  let stats = g.stats
  if (eaten.length || winner) {
    stats = { ...g.stats }
    const humans = new Set(Object.values(g.players).filter((p) => p !== 'bot'))
    const couple = humans.size > 1
    for (const c of COLORS) {
      if (!g.players[c]) continue
      const key = playerKey(g.players, c)
      const s = { ...EMPTY, ...stats[key] }
      if (c === color) s.eaten += eaten.length
      if (winner) {
        const won = c === winner
        s.wins = won ? s.wins + 1 : 0
        s.best = Math.max(s.best, s.wins)
        if (won) s.total_wins++
        if (couple && g.players[c] !== 'bot') { s.couple_games++; if (won) s.couple_wins++ }
      }
      stats[key] = s
    }
  }
  return { ...g, pieces, winner, stats, dice: null, turn: again ? color : nextTurn(g) }
}

function threatened(g: Game, color: Color, p: number) {
  if (p < 0 || p > 42) return false
  const at = (START[color] + p) % 44
  if (SAFE.includes(at)) return false
  return COLORS.some((c) => c !== color && g.players[c] && g.pieces[c].some((q) => {
    if (q < 0 || q > 42) return false
    const gap = (at - (START[c] + q) % 44 + 44) % 44
    return gap >= 1 && gap <= 6 && q + gap <= 42
  }))
}

// Bot: makan, finish, kabur, keluarkan bidak, lalu majukan yang terdepan.
export function botMove(g: Game): number {
  const score = (i: number) => {
    const from = g.pieces[g.turn][i]
    const to = target(from, g.dice!)!
    return victims(g, g.turn, to).length * 1000 + (to === FINISH ? 800 : 0) + (threatened(g, g.turn, from) ? 300 : 0)
      - (threatened(g, g.turn, to) ? 250 : 0) + (from < 0 ? 200 : 0) + to
  }
  return moves(g).sort((a, b) => score(b) - score(a))[0]
}
