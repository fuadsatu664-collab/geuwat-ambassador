import type { User } from '@/types/database'

export const PARTNER_SESSION_KEY = 'partner_mitra_session'

export const MOCK_EMAIL = 'partner@mitra.local'
export const MOCK_PASSWORD = 'partner12345'

export type PartnerSession = {
  user: User
  createdAt: number
}

export const MOCK_USER: User = {
  id: 'geuwat-ambassador-user-1',
  fullname: 'Geuwat Ambassador',
  email: MOCK_EMAIL,
  whatsapp: null,
  role: 'member',
  status: 'active',
  tier: 'Rookie',
  tier_period: null,
  referral_code: 'MITRA0001',
  referred_by: null,
  membership_start: null,
  subscription_expires_at: null,
  balance: '0',
  referral_period: new Date().toISOString().slice(0, 7),
  monthly_referral_count: 0,
  created_at: new Date().toISOString(),
  updated_at: null,
}

export function readPartnerSession(): PartnerSession | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(PARTNER_SESSION_KEY)
    if (!raw) return null
    return JSON.parse(raw) as PartnerSession
  } catch {
    return null
  }
}

export function writePartnerSession(session: PartnerSession) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(PARTNER_SESSION_KEY, JSON.stringify(session))
}

export function clearPartnerSession() {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(PARTNER_SESSION_KEY)
}

export function signInMock(email: string, password: string): { success: boolean; user?: User; error?: string } {
  const normalizedEmail = email.trim().toLowerCase()
  const normalizedPassword = password
  if (normalizedEmail !== MOCK_EMAIL || normalizedPassword !== MOCK_PASSWORD) {
    // Match Supabase's common error string so existing UI behaves the same.
    return { success: false, error: 'Invalid login credentials' }
  }

  return { success: true, user: { ...MOCK_USER, email: normalizedEmail } }
}

