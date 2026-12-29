import { useEffect, useRef, useState } from 'react'
import { COLORS, FINISH, type Color, type Game } from './ludo'

// Suara dibuat langsung dengan Web Audio, jadi tidak perlu file mp3.
let ctx: AudioContext | null = null
let muted = false
try { muted = localStorage.getItem('ludo-mute') === '1' } catch { /* abaikan */ }
export const isMuted = () => muted
export function setMuted(m: boolean) { muted = m; try { localStorage.setItem('ludo-mute', m ? '1' : '0') } catch { /* abaikan */ } }
export function unlock() { ctx ??= new AudioContext(); if (ctx.state !== 'running') void ctx.resume() }

function tone(f: number, at = 0, dur = 0.1, type: OscillatorType = 'sine', to = f, vol = 0.18) {
  if (muted || !ctx) return
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(g).connect(ctx.destination)
  o.start(t)
  o.stop(t + dur)
}
// Benturan plastik/kayu: derau sangat pendek lewat filter, plus sedikit bunyi badan dadu.
function clack(at: number, vol: number) {
  if (muted || !ctx) return
  const t = ctx.currentTime + at, len = Math.floor(ctx.sampleRate * .035)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate), data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 4
  const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain()
  src.buffer = buf
  band.type = 'bandpass'
  band.frequency.value = 2200 + Math.random() * 1400
  band.Q.value = 1.4
  g.gain.value = vol * 1.4
  src.connect(band).connect(g).connect(ctx.destination)
  src.start(t)
  tone(330 + Math.random() * 120, at, .03, 'triangle', 180, vol * .2)
}
export const sfx = {
  bounce: () => clack(0, .5),
  // Dikocok di tangan (rapat), lalu jatuh di meja (makin jarang dan pelan).
  dice: () => {
    [0, .05, .11, .15, .21, .27, .31, .38].forEach((at) => clack(at + Math.random() * .02, .25 + Math.random() * .2))
    ;[[.52, .9], [.71, .6], [.84, .4], [.92, .25], [.97, .15]].forEach(([at, v]) => clack(at, v))
  },
  six: () => [784, 1047, 1319].forEach((f, i) => tone(f, i * .08, .15, 'triangle')),
  step: (p: number) => tone(420 + (p % 8) * 45, 0, .09, 'triangle', 620 + (p % 8) * 45),
  out: () => tone(260, 0, .3, 'sine', 900),
  eat: () => { tone(700, 0, .45, 'sawtooth', 70); tone(120, 0, .2, 'square', 50) },
  finish: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .09, .2, 'triangle')),
  win: () => [523, 523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i * .14, .25, 'square', f, .1)),
}

export type Burst = { id: number; color: Color; i: number; p: number }

// Menahan tampilan supaya dadu berputar dulu, lalu bidak jalan satu kotak per langkah.
export function useLudoFx(game: Game | null) {
  const [settled, setSettled] = useState<Game | null>(null)
  const [shown, setShown] = useState<Game['pieces'] | null>(null)
  const [face, setFace] = useState(6)
  const [burst, setBurst] = useState<Burst | null>(null)
  const returning = useRef(new Set<string>())
  const rolling = Boolean(game && game.dice !== null && settled !== game)

  useEffect(() => {
    if (!game || game.dice === null) return
    sfx.dice()
    const spin = window.setInterval(() => setFace(1 + Math.floor(Math.random() * 6)), 80)
    const stop = window.setTimeout(() => {
      window.clearInterval(spin)
      setSettled(game)
      if (game.dice === 6) sfx.six()
    }, 1100)
    return () => { window.clearInterval(spin); window.clearTimeout(stop) }
  }, [game])

  let next: { color: Color; i: number; from: number; to: number } | null = null
  if (game && shown) {
    const diff = COLORS.flatMap((color) => [0, 1, 2, 3].map((i) => ({ color, i, from: shown[color][i], to: game.pieces[color][i] }))).filter((d) => d.from !== d.to)
    // Yang maju jalan dulu, baru bidak yang termakan pulang.
    next = diff.find((d) => d.to > d.from) ?? diff[0] ?? null
  }
  const walking = Boolean(next)

  useEffect(() => {
    if (!game) { if (shown) setShown(null); return }
    if (!shown) { setShown(game.pieces); return }
    if (!next || rolling) return
    const { color, i, from, to } = next
    const key = color + i, forward = to > from
    if (!forward && !returning.current.has(key)) {
      returning.current.add(key)
      sfx.eat()
      setBurst({ id: Date.now(), color, i, p: from })
    }
    const t = window.setTimeout(() => {
      const p = forward ? (from < 0 ? 0 : from + 1) : from - 1
      const copy = structuredClone(shown)
      copy[color][i] = p
      setShown(copy)
      if (p === to) returning.current.delete(key)
      if (!forward) { if (p % 3 === 0) sfx.step(p); return }
      if (from < 0) sfx.out()
      else sfx.step(p)
      if (p === FINISH) { sfx.finish(); setBurst({ id: Date.now(), color, i, p }) }
    }, forward ? 240 : 40)
    return () => window.clearTimeout(t)
  }, [game, shown, rolling])

  const won = Boolean(game?.winner) && !walking
  useEffect(() => { if (won) sfx.win() }, [won])

  return { pieces: shown ?? game?.pieces, rolling, busy: rolling || walking, face: rolling ? face : game?.last ?? 6, burst, won }
}
