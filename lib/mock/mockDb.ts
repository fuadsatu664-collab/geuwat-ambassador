import type { GeneralUpdate, Notification } from '@/types/database'

const STORAGE_KEY = 'partner_mitra_mock_db_v1'

type StoredDb = {
  notifications: Notification[]
  generalUpdates: GeneralUpdate[]
}

const seedDb = (): StoredDb => {
  const now = Date.now()
  const iso = (ms: number) => new Date(ms).toISOString()

  return {
    notifications: [
      {
        id: 'n-1',
        recipient_id: 'geuwat-ambassador-user-1',
        type: 'info',
        content: 'Selamat datang di Geuwat Ambassador (mock dashboard).',
        status: 'unread',
        created_at: iso(now - 1000 * 60 * 25),
        read_at: null,
      },
      {
        id: 'n-2',
        recipient_id: 'geuwat-ambassador-user-1',
        type: 'success',
        content: 'Tutorial siap dipakai. Buka menu Tutorial untuk mulai.',
        status: 'unread',
        created_at: iso(now - 1000 * 60 * 60 * 3),
        read_at: null,
      },
    ],
    generalUpdates: [
      {
        id: 'g-1',
        title: 'Update',
        type: 'info',
        content: 'Ini contoh general update (mock).',
        is_active: true,
        published_at: null,
        created_at: iso(now - 1000 * 60 * 10),
      },
      {
        id: 'g-2',
        title: 'Tips',
        type: 'tip',
        content: 'Gunakan sidebar untuk pindah menu.',
        is_active: true,
        published_at: null,
        created_at: iso(now - 1000 * 60 * 60 * 6),
      },
    ],
  }
}

let dbCache: StoredDb | null = null

const loadDb = (): StoredDb => {
  if (dbCache) return dbCache

  const seeded = seedDb()
  if (typeof window === 'undefined') {
    dbCache = seeded
    return dbCache
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      dbCache = seeded
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(dbCache))
      return dbCache
    }
    dbCache = JSON.parse(raw) as StoredDb
    return dbCache
  } catch {
    dbCache = seeded
    return dbCache
  }
}

const persistDb = (db: StoredDb) => {
  dbCache = db
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
  } catch {
    // ignore
  }
}

export function listNotificationsRange(args: { userId: string; from: number; to: number }) {
  const db = loadDb()
  const { userId, from, to } = args

  const items = db.notifications
    .filter((row) => row.recipient_id === userId)
    .slice()
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))

  // Supabase range is inclusive.
  return items.slice(from, to + 1)
}

export function listGeneralUpdatesRange(args: { from: number; to: number }) {
  const db = loadDb()
  const { from, to } = args

  const items = db.generalUpdates
    .filter((row) => row.is_active)
    .slice()
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))

  return items.slice(from, to + 1)
}

export function markNotificationRead(notificationId: string) {
  const db = loadDb()
  const now = new Date().toISOString()

  const next: StoredDb = {
    ...db,
    notifications: db.notifications.map((row) => {
      if (row.id !== notificationId) return row
      return {
        ...row,
        status: 'read',
        read_at: row.read_at ?? now,
      }
    }),
  }

  persistDb(next)
  return { success: true as const }
}

export function approvePairingByCode(code: string): { success: boolean; error?: string } {
  const cleaned = code.replace(/[^0-9]/g, '')
  if (cleaned === '123456') {
    return { success: true }
  }
  return { success: false, error: 'Kode pairing tidak valid.' }
}
