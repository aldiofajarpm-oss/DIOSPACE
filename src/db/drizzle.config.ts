import { defineConfig } from 'drizzle-kit';

const url = process.env['DATABASE_URL'];
if (!url) throw new Error('DATABASE_URL must be set in environment variables.');

// Skema dikelola lewat supabase/migrations; konfigurasi ini hanya untuk inspeksi.
export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url },
});
