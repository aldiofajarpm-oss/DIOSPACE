import { navigate } from '../lib/router'

const GAMES = [
  { to: '/games/ludo', name: 'Ludo Bareng', note: '2–4 pemain, online bareng pasangan', art: ['/ludo/kelinci_pink/depan.png', '/ludo/beruang_biru/depan.png'], bg: 'from-[#3d3566] to-[#8a5f8f]', img: 'h-32' },
  { to: '/games/cards', name: 'Card Clash', note: '2 pemain, lawan bot atau gantian di 1 HP', art: ['/card-clash/img/rose_7.webp', '/card-clash/img/wild_wild.webp', '/card-clash/img/gold_8.webp'], bg: 'from-[#140b17] to-[#5b3158]', img: 'h-28 rounded-lg -mx-1 shadow-xl' },
]

export default function Games() {
  return (
    <div className="w-full max-w-[32rem] mx-auto p-lg flex flex-col gap-lg">
      <h1 className="font-headline text-headline-md">Games</h1>
      {GAMES.map((g) => (
        <button key={g.to} type="button" onClick={() => navigate(g.to)} className="overflow-hidden rounded-lg border border-border-subtle bg-surface text-left">
          <span className={`flex h-40 items-center justify-center bg-linear-to-br ${g.bg}`}>
            {g.art.map((src) => <img key={src} src={src} alt="" className={g.img} />)}
          </span>
          <span className="block p-md">
            <span className="block font-title text-title-md">{g.name}</span>
            <span className="block text-body-sm text-on-surface-muted">{g.note}</span>
          </span>
        </button>
      ))}
    </div>
  )
}
