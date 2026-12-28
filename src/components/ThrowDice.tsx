import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { sfx, unlock } from '../lib/ludoFx'

// x, y = pecahan layar (0..1), supaya sama di HP yang ukurannya beda. vx, vy = per milidetik.
export type DieMsg = { type: 'drag' | 'throw' | 'off'; x: number; y: number; vx: number; vy: number }
type Props = { children: ReactNode; rolling: boolean; canThrow: boolean; remote: DieMsg | null; onRoll: () => void; send: (m: DieMsg) => void }

const TAU = 380, FLIGHT = 1100, EDGE = 0.1
// Lipat posisi supaya memantul di tepi; bounce = sudah berapa kali kena tepi.
function fold(p: number) {
  const span = 1 - EDGE * 2, n = Math.floor((p - EDGE) / span), r = p - EDGE - n * span
  return { p: EDGE + (n % 2 ? span - r : r), bounce: Math.abs(n) }
}

export default function ThrowDice({ children, rolling, canThrow, remote, onRoll, send }: Props) {
  const [die, setDie] = useState<DieMsg | null>(null)
  const el = useRef<HTMLDivElement>(null)
  const trail = useRef<{ x: number; y: number; t: number }[]>([])
  const sent = useRef(0)

  useEffect(() => { if (remote) setDie(remote.type === 'off' ? null : remote) }, [remote])

  useEffect(() => {
    if (!die) return
    const place = (x: number, y: number) => { if (el.current) el.current.style.transform = `translate(${x * innerWidth - 40}px, ${y * innerHeight - 40}px)` }
    if (die.type === 'drag') {
      place(die.x, die.y)
      // Kalau pesan "lepas" dari pasangan hilang, dadu tidak nyangkut.
      const lost = window.setTimeout(() => setDie(null), 8000)
      return () => window.clearTimeout(lost)
    }
    let frame = 0, hits = 0
    const start = performance.now()
    const tick = (now: number) => {
      const d = TAU * (1 - Math.exp(-Math.min(now - start, FLIGHT) / TAU))
      const x = fold(die.x + die.vx * d), y = fold(die.y + die.vy * d)
      place(x.p, y.p)
      if (x.bounce + y.bounce > hits) { hits = x.bounce + y.bounce; sfx.bounce() }
      if (now - start < FLIGHT) frame = requestAnimationFrame(tick)
    }
    tick(start)
    const hide = window.setTimeout(() => setDie(null), FLIGHT + 700)
    return () => { cancelAnimationFrame(frame); window.clearTimeout(hide) }
  }, [die])

  const point = (e: PointerEvent) => ({ x: e.clientX / innerWidth, y: e.clientY / innerHeight, t: e.timeStamp })
  const emit = (m: DieMsg) => { setDie(m.type === 'off' ? null : m); send(m) }

  function down(e: PointerEvent<HTMLButtonElement>) {
    if (!canThrow) return
    unlock()
    e.currentTarget.setPointerCapture(e.pointerId)
    trail.current = [point(e)]
  }
  function drag(e: PointerEvent) {
    const first = trail.current[0]
    if (!first) return
    const p = point(e)
    trail.current = [...trail.current.filter((q) => p.t - q.t < 100), p]
    const msg: DieMsg = { type: 'drag', x: p.x, y: p.y, vx: 0, vy: 0 }
    setDie(msg)
    if (p.t - sent.current > 100) { sent.current = p.t; send(msg) }
  }
  function up(e: PointerEvent) {
    if (!trail.current.length) return
    const p = point(e), from = trail.current.find((q) => p.t - q.t < 100) ?? p
    trail.current = []
    if (!canThrow) { emit({ type: 'off', x: 0, y: 0, vx: 0, vy: 0 }); return }
    const dt = Math.max(p.t - from.t, 16), cap = (v: number) => Math.max(-0.006, Math.min(0.006, v))
    const vx = cap((p.x - from.x) / dt), vy = cap((p.y - from.y) / dt)
    if (Math.hypot(vx, vy) > 0.0003) emit({ type: 'throw', x: p.x, y: p.y, vx, vy })
    else emit({ type: 'off', x: 0, y: 0, vx: 0, vy: 0 })
    onRoll() // ketuk biasa juga mengocok
  }
  const cancel = () => { if (trail.current.length) { trail.current = []; emit({ type: 'off', x: 0, y: 0, vx: 0, vy: 0 }) } }

  return (
    <>
      <button type="button" aria-label="Kocok atau lempar dadu" className="touch-none select-none" style={{ touchAction: 'none' }}
        onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={cancel}
        onClick={(e) => { if (e.detail === 0 && canThrow) onRoll() }}>
        <div className={die ? 'opacity-20' : rolling ? 'ludo-roll' : ''}>{children}</div>
      </button>
      {die && (
        <div ref={el} className="pointer-events-none fixed left-0 top-0 z-[70] drop-shadow-2xl" style={{ transition: die.type === 'drag' && !trail.current.length ? 'transform .1s linear' : 'none' }}>
          <div className={rolling && die.type === 'throw' ? 'ludo-roll' : ''}>{children}</div>
        </div>
      )}
    </>
  )
}
