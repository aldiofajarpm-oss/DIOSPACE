import type { ReactNode } from 'react'

// Design that is not wired up yet: visible, clearly labelled, and not clickable.
export default function Preview({ children }: { children: ReactNode }) {
  return (
    <>
      <p role="status" className="m-lg mb-0 px-lg py-md rounded-md bg-warning-container text-on-warning-container font-label text-label-lg">
        Pratinjau desain: belum berfungsi, semua isi di bawah hanya contoh.
      </p>
      <div inert className="flex-1 min-w-0 flex flex-col opacity-70">{children}</div>
    </>
  )
}
