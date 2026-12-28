// Fungsi server Vercel: membuat kredensial TURN Cloudflare sementara.
// Kunci asli hanya ada di server, hanya untuk user yang sudah login.
export default async function handler(req, res) {
  const { CF_TURN_KEY_ID: id, CF_TURN_API_TOKEN: token, VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anon } = process.env
  res.setHeader('Cache-Control', 'no-store')
  if (!id || !token || !url || !anon) return res.status(503).json({ error: 'TURN belum diatur' })
  const auth = req.headers.authorization || ''
  const user = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: auth } })
  if (!user.ok) return res.status(401).json({ error: 'Belum masuk' })
  const cf = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ttl: 86400 }),
  })
  if (!cf.ok) return res.status(502).json({ error: `Cloudflare menolak (${cf.status})` })
  res.status(200).json(await cf.json())
}
