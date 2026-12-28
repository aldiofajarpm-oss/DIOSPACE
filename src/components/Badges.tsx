import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Stats } from '../lib/ludo'

// Urutan = prioritas tampil; hanya dua teratas yang muncul di sebelah nama.
export const INFO: Record<string, string> = {
  raja_ludo: 'Menang 25 kali di game bareng pasangan.',
  couple_gamer: 'Main 10 kali bareng pasangan.',
  on_fire: 'Menang 3 kali berturut-turut.',
  tukang_makan: 'Makan 50 bidak lawan.',
  hoki: 'Dapat angka 6 dua kali berturut-turut.',
  menang_pertama: 'Menang 1 kali.',
}

export const BADGES: [string, string, (s: Stats) => boolean][] = [
  ['raja_ludo', 'Raja Ludo', (s) => s.couple_wins >= 25],
  ['couple_gamer', 'Couple Gamer', (s) => s.couple_games >= 10],
  ['on_fire', 'On Fire', (s) => s.best >= 3],
  ['tukang_makan', 'Tukang Makan', (s) => s.eaten >= 50],
  ['hoki', 'Hoki', (s) => s.lucky],
  ['menang_pertama', 'Menang Pertama', (s) => s.total_wins >= 1],
]

export default function Badges({ stats }: { stats?: Stats }) {
  if (!stats) return null
  // Belum memilih = dua teratas; sudah memilih = sesuai pilihan.
  const owned = BADGES.filter(([, , has]) => has(stats))
  return <>{owned.filter(([id]) => stats.shown?.includes(id) ?? true).slice(0, 2).map(([id, label]) => (
    <img key={id} src={`/badges/${id}.png`} alt={label} title={label} className="w-5 h-5 shrink-0" />
  ))}</>
}

export async function loadStats(spaceId: string) {
  const { data, error } = await supabase.from('ludo_streaks')
    .select('player, wins, total_wins, best, eaten, couple_games, couple_wins, lucky, shown').eq('space_id', spaceId)
  return { error, stats: Object.fromEntries((data ?? []).map(({ player, ...s }) => [player, s as Stats])) }
}

export function useStats(spaceId: string) {
  const [stats, setStats] = useState<Record<string, Stats>>({})
  useEffect(() => { void loadStats(spaceId).then((r) => setStats(r.stats)) }, [spaceId])
  return stats
}
