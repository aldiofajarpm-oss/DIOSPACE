// Tema disimpan per perangkat.
export const THEMES: [string, string][] = [['', 'Polos'], ['stiker', 'Stiker'], ['awan', 'Awan'], ['peluk', 'Peluk']]

export function savedTheme() {
  try {
    const t = localStorage.getItem('duo-theme') ?? ''
    return THEMES.some(([id]) => id === t) ? t : ''
  } catch { return '' }
}

export function applyTheme(id: string) {
  const root = document.documentElement
  if (id) {
    root.dataset.wall = id
    root.style.setProperty('--wall', `url(${import.meta.env.BASE_URL}wallpapers/${id}.jpg)`)
  } else delete root.dataset.wall
  try { localStorage.setItem('duo-theme', id) } catch { /* tidak apa-apa */ }
}
