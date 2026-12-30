// Login username/password lewat Supabase Auth (REST, tanpa dependensi tambahan)
const URL_BASE = import.meta.env.VITE_SUPABASE_URL as string;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
const STORE = 'bm.session';
export const LOCAL_DOMAIN = '@bonmanche.local';
export const toEmail = (v: string) => {
  const s = v.trim().toLowerCase();
  return s.includes('@') ? s : s + LOCAL_DOMAIN;
};

interface Session { access_token: string; refresh_token: string; expires_at: number }
const listeners = new Set<(signedIn: boolean) => void>();
let refreshing: Promise<Session | null> | null = null;

function read(): Session | null {
  try { return JSON.parse(localStorage.getItem(STORE) ?? 'null'); } catch { return null; }
}
function save(s: Session | null) {
  if (s) localStorage.setItem(STORE, JSON.stringify(s));
  else localStorage.removeItem(STORE);
}
const notify = () => listeners.forEach((l) => l(Boolean(read())));

async function token(grant: 'password' | 'refresh_token', body: object): Promise<Session> {
  const res = await fetch(`${URL_BASE}/auth/v1/token?grant_type=${grant}`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(res.status === 400 ? 'Wrong username or password.' : 'Sign-in failed. Try again.');
    (err as Error & { status: number }).status = res.status;
    throw err;
  }
  const s: Session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + data.expires_in,
  };
  // Logout saat refresh berjalan tidak boleh menghidupkan sesi lagi
  if (grant === 'refresh_token' && !read()) throw new Error('Signed out.');
  save(s);
  return s;
}

async function current(): Promise<Session | null> {
  const s = read();
  if (!s || s.expires_at - 60 > Date.now() / 1000) return s;
  refreshing ??= token('refresh_token', { refresh_token: s.refresh_token })
    .catch((e: Error & { status?: number }) => {
      // Gangguan jaringan tidak boleh membuat pengguna logout
      if (e.status === 400 || e.status === 401) { save(null); notify(); }
      return null;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

// Login/logout di tab lain ikut diterapkan
window.addEventListener('storage', (e) => {
  if (e.key === STORE && Boolean(e.oldValue) !== Boolean(e.newValue)) notify();
});

export function onAuthChange(cb: (signedIn: boolean) => void): () => void {
  listeners.add(cb);
  cb(Boolean(read()));
  return () => { listeners.delete(cb); };
}

export async function signIn(username: string, password: string) {
  await token('password', { email: toEmail(username), password });
  notify();
}

export async function logOut() {
  const s = await current(); // token segar supaya sesi di server ikut dicabut
  save(null);
  notify();
  if (s) {
    await fetch(`${URL_BASE}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: `Bearer ${s.access_token}` },
    }).catch(() => undefined);
  }
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const s = await current();
  if (!s) throw new Error('Authentication required. Please sign in.');
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${s.access_token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const res = await fetch(input, { ...init, headers });
  if (res.status !== 401) return res;
  // Token ditolak: paksa refresh sekali, lalu ulangi
  const stored = read();
  if (stored) save({ ...stored, expires_at: 0 });
  const next = await current();
  if (!next) return res;
  headers.set('Authorization', `Bearer ${next.access_token}`);
  return fetch(input, { ...init, headers });
}
