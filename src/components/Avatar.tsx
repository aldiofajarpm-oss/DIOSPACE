import type { Profile } from '../lib/data'

export default function Avatar({ profile, className = 'w-9 h-9' }: { profile: Profile; className?: string }) {
  const name = profile.display_name || '?'
  return (
    <div className={`${className} rounded-full bg-surface-elevated border border-border-subtle overflow-hidden shrink-0 flex items-center justify-center font-label text-label-lg text-on-surface`}>
      {profile.avatar_url
        ? <img src={profile.avatar_url} alt={name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
        : name.slice(0, 1).toUpperCase()}
    </div>
  )
}
