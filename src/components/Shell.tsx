import type { ReactNode } from 'react'
import type { Account } from '../lib/data'
import Avatar from './Avatar'

const NAV = [
  { to: '/', icon: 'home', label: 'Home', short: 'Home' },
  { to: '/watch', icon: 'smart_display', label: 'Watch Together', short: 'Watch' },
  { to: '/messages', icon: 'chat_bubble', label: 'Messages', short: 'Messages' },
  { to: '/memories', icon: 'photo_library', label: 'Memories', short: 'Memories' },
  { to: '/settings', icon: 'settings', label: 'Settings', short: 'Settings' },
]
const Icon = ({ name, active, size = 20 }: { name: string; active?: boolean; size?: number }) => (
  <span className={`material-symbols-outlined ${active ? 'text-primary' : ''}`} style={{ fontSize: size, fontVariationSettings: active ? "'FILL' 1" : undefined }} aria-hidden="true">{name}</span>
)

export default function Shell({ account, path, children }: { account: Account; path: string; children: ReactNode }) {
  const partner = account.partner!
  const callLink = (
    <a href="/call" aria-label="Start video call" className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-surface-elevated border border-border-subtle hover:bg-border-subtle shrink-0">
      <Icon name="videocam" size={18} />
    </a>
  )
  const brand = (
    <a href="/" className="flex items-center gap-md">
      <div className="w-8 h-8 rounded-sm bg-primary flex items-center justify-center shrink-0">
        <span className="material-symbols-outlined text-on-primary" style={{ fontSize: 18, fontVariationSettings: "'FILL' 1" }} aria-hidden="true">play_arrow</span>
      </div>
      <div className="flex flex-col">
        <span className="font-headline text-title-md text-on-surface">DIO SPACE</span>
        <span className="hidden md:block font-label text-label-sm text-on-surface-muted">Closer, Even Apart.</span>
      </div>
    </a>
  )
  return (
    <div className="min-h-screen bg-background text-on-background flex flex-col md:flex-row">
      <aside className="hidden md:flex md:flex-col md:w-56 md:shrink-0 min-h-screen bg-surface border-r border-border-subtle p-lg justify-between">
        <div className="flex flex-col gap-xl">
          <div className="px-sm py-xs">{brand}</div>
          <nav aria-label="Primary" className="flex flex-col gap-xs">
            {NAV.map((n) => (
              <a key={n.to} href={n.to} aria-current={path === n.to ? 'page' : undefined}
                className={`flex items-center gap-md px-md py-sm rounded-md border ${path === n.to ? 'bg-surface-elevated text-on-surface border-border-subtle' : 'text-on-surface-muted border-transparent hover:text-on-surface hover:bg-surface-elevated'}`}>
                <Icon name={n.icon} active={path === n.to} />
                <span className="font-label text-label-lg">{n.label}</span>
              </a>
            ))}
          </nav>
        </div>
        <div className="pt-lg border-t border-border-subtle flex items-center justify-between gap-sm">
          <div className="flex items-center gap-sm min-w-0">
            <Avatar profile={partner} />
            <span className="font-label text-label-md text-on-surface truncate">{partner.display_name}</span>
          </div>
          {callLink}
        </div>
      </aside>

      <header className="flex md:hidden items-center justify-between px-lg py-md bg-surface border-b border-border-subtle sticky top-0 z-30">
        {brand}
        <div className="flex items-center gap-sm">
          <span className="font-label text-label-sm text-on-surface truncate max-w-32">{partner.display_name}</span>
          {callLink}
        </div>
      </header>

      <main className="flex-1 min-w-0 flex flex-col pb-20 md:pb-0">{children}</main>

      <nav aria-label="Mobile navigation" className="flex md:hidden items-center justify-around px-xs py-sm bg-surface border-t border-border-subtle fixed bottom-0 left-0 right-0 z-30">
        {NAV.map((n) => (
          <a key={n.to} href={n.to} aria-current={path === n.to ? 'page' : undefined}
            className={`flex flex-col items-center gap-xs px-sm py-xs ${path === n.to ? 'text-on-primary-container' : 'text-on-surface-muted'}`}>
            <Icon name={n.icon} />
            <span className="font-label text-label-sm">{n.short}</span>
          </a>
        ))}
      </nav>
    </div>
  )
}
