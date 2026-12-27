// The invite code travels in the URL hash (never sent to a server) and has to
// survive the Google redirect, so it is parked in sessionStorage.
const KEY = 'dio.invite'

export function captureInvite() {
  const code = new URLSearchParams(window.location.hash.slice(1)).get('code')
  if (!code) return
  try { sessionStorage.setItem(KEY, code) } catch { return }
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
}
export function pendingInvite() {
  try { return sessionStorage.getItem(KEY) ?? '' } catch { return '' }
}
export function clearInvite() {
  try { sessionStorage.removeItem(KEY) } catch { /* storage unavailable */ }
}
export const inviteLink = (code: string) => `${window.location.origin}/pair#code=${code}`
