'use client'

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { User } from '@/types/database'
import { getCurrentUser, signIn as supabaseSignIn, signOut as supabaseSignOut } from '@/lib/auth'

type AuthContextValue = {
  user: User | null
  hasSession: boolean
  loading: boolean
  authIssue: string | null
  sessionHealth: 'healthy' | 'degraded'
  degradedReason: 'network' | 'data' | 'auth' | null
  signIn: (email: string, password: string) => Promise<{ success: boolean; error?: string }>
  signOut: () => Promise<void>
}

const PartnerAuthContext = createContext<AuthContextValue | undefined>(undefined)

export function useAuth() {
  const ctx = useContext(PartnerAuthContext)
  if (!ctx) throw new Error('useAuth must be used within PartnerAuthProvider')
  return ctx
}

export function PartnerAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [hasSession, setHasSession] = useState(false)
  const [loading, setLoading] = useState(true)
  const [authIssue, setAuthIssue] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function hydrate() {
      try {
        const currentUser = await getCurrentUser()
        if (cancelled) return
        setUser(currentUser)
        setHasSession(Boolean(currentUser))
      } catch (err: unknown) {
        if (cancelled) return
        const message = err instanceof Error ? err.message : 'Failed to restore session'
        setAuthIssue(message)
        setUser(null)
        setHasSession(false)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    hydrate()
    return () => {
      cancelled = true
    }
  }, [])

  const value = useMemo<AuthContextValue>(() => {
    return {
      user,
      hasSession,
      loading,
      authIssue,
      sessionHealth: 'healthy',
      degradedReason: null,
      signIn: async (email: string, password: string) => {
        setAuthIssue(null)
        const result = await supabaseSignIn(email, password)
        if (!result.success) return { success: false, error: result.error }

        const currentUser = await getCurrentUser()
        if (!currentUser) {
          await supabaseSignOut()
          return { success: false, error: 'User profile not found in public.users' }
        }

        setUser(currentUser)
        setHasSession(true)
        return { success: true }
      },
      signOut: async () => {
        await supabaseSignOut()
        setUser(null)
        setHasSession(false)
      },
    }
  }, [user, hasSession, loading, authIssue])

  return <PartnerAuthContext.Provider value={value}>{children}</PartnerAuthContext.Provider>
}
