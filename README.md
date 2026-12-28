# DIO SPACE

## Setup
1. Supabase SQL Editor: jalankan `supabase/migrations/002_fixes.sql`, lalu `003_bingkai_dan_kunci.sql` `004_tamu_ruangan.sql`, `005_daftar_ruangan.sql` (001 sudah dijalankan).
2. Supabase > Authentication > URL Configuration: isi Site URL dengan domain Vercel, tambahkan
   `http://localhost:5173` dan domain Vercel di Redirect URLs.
3. Google Cloud Console: Authorized redirect URI =
   `https://xmgmnloisycpagzwjhvi.supabase.co/auth/v1/callback`
4. Salin `.env.example` ke `.env.local`, isi anon/publishable key.
5. `npm install`, lalu `npm run dev`.

## Vercel
Framework preset Vite. Tambahkan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`
di Environment Variables, lalu deploy. Jangan pernah memakai service_role key.

## Status
Berfungsi (diuji dengan backend tiruan): login Google, pairing, profil, unpair, navigasi.
Masih pratinjau desain: Home, chat, Watch Room, video, call, Memories, sisa Settings.
