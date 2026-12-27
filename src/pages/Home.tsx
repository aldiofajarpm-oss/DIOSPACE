import type { Account } from '../lib/data'

export default function Home({ account }: { account: Account }) {
  const card = 'p-lg rounded-md bg-surface border border-border-subtle hover:bg-surface-elevated font-title text-title-md'
  return (
    <div className="p-lg flex flex-col gap-md w-full max-w-3xl">
      <h1 className="font-headline text-headline-md">Halo, {account.me.display_name || 'kamu'}</h1>
      <a href="/watch" className={card}>Nonton bareng</a>
      <a href="/messages" className={card}>Pesan</a>
    </div>
  )
}
