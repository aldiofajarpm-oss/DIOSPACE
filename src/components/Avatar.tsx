import type { Profile } from '../lib/data'

// scale = lebar gambar bingkai dibanding diameter foto (dihitung dari lubang tengahnya).
export const BORDERS: Record<string, { label: string; scale: number }> = {
  biru: { label: 'Sayap Biru', scale: 2.06 },
  pink: { label: 'Sayap Pink', scale: 2.17 },
}

export default function Avatar({ profile, className = 'w-9 h-9' }: { profile: Profile; className?: string }) {
  const name = profile.display_name || '?'
  const border = BORDERS[profile.avatar_border ?? '']
  return (
    <div className={`${className} relative shrink-0`}>
      <div className="w-full h-full rounded-full bg-surface-elevated border border-border-subtle overflow-hidden flex items-center justify-center font-label text-label-lg text-on-surface">
        {profile.avatar_url
          ? <img src={profile.avatar_url} alt={name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          : name.slice(0, 1).toUpperCase()}
      </div>
      {border && (
        <img src={`/borders/${profile.avatar_border}.webp?v=2`} alt="" aria-hidden="true" style={{ width: `${border.scale * 100}%` }}
          className="pointer-events-none absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2" />
      )}
    </div>
  )
}
