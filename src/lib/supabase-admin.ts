// Hanya untuk server. SUPABASE_SECRET_KEY tidak boleh diberi awalan VITE_.
async function call(path: string, key: string | undefined, init: RequestInit, bearer = key) {
  const url = process.env['VITE_SUPABASE_URL'];
  if (!url || !key) throw new Error('Supabase environment variables are not set.');
  const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
  // Key format sb_secret_ bukan JWT, jadi hanya dikirim lewat header apikey
  if (bearer && !bearer.startsWith('sb_')) headers['Authorization'] = `Bearer ${bearer}`;
  return fetch(`${url}/auth/v1/${path}`, { ...init, headers });
}
const secret = () => process.env['SUPABASE_SECRET_KEY'];

export async function getUserFromToken(token: string) {
  const res = await call('user', process.env['VITE_SUPABASE_ANON_KEY'], { method: 'GET' }, token);
  if (!res.ok) throw new Error('Invalid token');
  const u = (await res.json()) as { id: string; email?: string };
  return { uid: u.id, email: u.email, name: undefined as string | undefined };
}

export async function createAuthUser(email: string, password: string): Promise<string> {
  const res = await call('admin/users', secret(), {
    method: 'POST',
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.msg || data.message || 'Could not create the login account.');
  return data.id as string;
}

export async function updateAuthUser(id: string, changes: { email?: string; password?: string }) {
  const res = await call(`admin/users/${id}`, secret(), {
    method: 'PUT',
    body: JSON.stringify({ ...changes, email_confirm: true }),
  });
  if (!res.ok) throw new Error('Could not update the login account.');
}

export async function deleteAuthUser(id: string) {
  const res = await call(`admin/users/${id}`, secret(), { method: 'DELETE' });
  if (!res.ok && res.status !== 404) throw new Error('Could not delete the login account.');
}
