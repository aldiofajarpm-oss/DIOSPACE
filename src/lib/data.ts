import { supabase } from './supabase'

export type Profile = { id: string; display_name: string | null; avatar_url: string | null; avatar_border?: string | null }
export type Account = {
  me: Profile
  spaceId: string | null
  partner: (Profile & { joinedAt: string }) | null
}

export async function loadAccount(userId: string): Promise<Account> {
  const members = await supabase.from('space_members').select('space_id, profile_id, joined_at')
  if (members.error) throw members.error
  const rows = members.data ?? []
  const mine = rows.find((r) => r.profile_id === userId)
  const other = rows.find((r) => r.profile_id !== userId)

  const ids = other ? [userId, other.profile_id] : [userId]
  let profiles: { data: Profile[] | null; error: { code?: string; message: string } | null } =
    await supabase.from('profiles').select('id, display_name, avatar_url, avatar_border').in('id', ids)
  // Kolom bingkai belum ada kalau SQL-nya belum dijalankan.
  if (profiles.error?.code === '42703') profiles = await supabase.from('profiles').select('id, display_name, avatar_url').in('id', ids)
  if (profiles.error) throw profiles.error
  const me = profiles.data?.find((p) => p.id === userId)
  if (!me) throw new Error('Profil tidak ditemukan. Pastikan migration 001 sudah dijalankan.')
  const partner = profiles.data?.find((p) => p.id === other?.profile_id)

  return {
    me,
    spaceId: mine?.space_id ?? null,
    partner: partner && other ? { ...partner, joinedAt: other.joined_at } : null,
  }
}
