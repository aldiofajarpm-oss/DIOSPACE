# BONMANCHE - Deployment Vercel

React + Vite (statis), Express sebagai Vercel Function (`api/index.js`), database dan login di Supabase.
Scan absensi, Dynamic QR, device key, dan validasi GPS diproses di server ini. Tidak memakai Edge Functions.
Server terhubung sebagai pemilik tabel (melewati RLS), jadi hak akses ditegakkan di `server.ts`. RLS menjaga akses langsung lewat key publik.

## Environment variables
Lihat `.env.example`: `DATABASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SECRET_KEY`, `QR_SIGNING_SECRET`.

## Langkah
1. Database: skema ada di `supabase/migrations/` (project bonmancheshift sudah dipasang).
2. Supabase Authentication: matikan "Allow new users to sign up", buat user owner (auto confirm).
3. Vercel: import repo, isi env, deploy.

Paket Vercel Hobby hanya untuk pemakaian non-komersial.
