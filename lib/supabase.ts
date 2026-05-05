/* eslint-disable @typescript-eslint/no-explicit-any */

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

import { approvePairingByCode } from '@/lib/mock/mockDb'
import { clearPartnerSession, readPartnerSession, signInMock, writePartnerSession } from '@/lib/mock/auth'

type SupabaseError = { message: string }
type SupabaseResult<T> = { data: T; error: SupabaseError | null; count?: number | null }

const ok = <T,>(data: T): SupabaseResult<T> => ({ data, error: null })
const fail = <T,>(message: string, data: T): SupabaseResult<T> => ({ data, error: { message } })

function createMockSupabase() {
  class MockQueryBuilder {
    constructor(private tableName: string) {}

    select(_columns?: string, _opts?: unknown) {
      return this
    }
    eq(_column: string, _value: unknown) {
      return this
    }
    in(_column: string, _values: unknown[]) {
      return this
    }
    or(_filters: string) {
      return this
    }
    order(_column: string, _opts?: unknown) {
      return this
    }
    range(_from: number, _to: number) {
      return this
    }
    limit(_count: number) {
      return this
    }
    gt(_column: string, _value: unknown) {
      return this
    }
    update(_payload: unknown) {
      return this
    }
    insert(_payload: unknown) {
      return this
    }
    upsert(_payload: unknown, _opts?: unknown) {
      return this
    }
    delete() {
      return this
    }

    single() {
      return Promise.resolve(ok<any>(null))
    }
    maybeSingle() {
      return Promise.resolve(ok<any>(null))
    }

    then<TResult1 = SupabaseResult<any[]>, TResult2 = never>(
      onfulfilled?: ((value: SupabaseResult<any[]>) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
    ) {
      return Promise.resolve(ok<any[]>([])).then(onfulfilled as any, onrejected as any)
    }
  }

  const mock: any = {
    auth: {
      async signInWithPassword(args: { email: string; password: string }) {
        const result = signInMock(args.email, args.password)
        if (!result.success || !result.user) {
          return fail('Invalid login credentials', { user: null, session: null })
        }

        writePartnerSession({ user: result.user, createdAt: Date.now() })
        return ok({ user: result.user, session: { user: result.user } })
      },

      async signOut() {
        clearPartnerSession()
        return ok({})
      },

      async getUser() {
        const session = readPartnerSession()
        return ok({ user: session?.user ?? null })
      },

      async getSession() {
        const session = readPartnerSession()
        return ok({ session: session ? { user: session.user } : null })
      },

      async setSession(_tokens: { access_token: string; refresh_token: string }) {
        return ok({})
      },

      async resetPasswordForEmail(_email: string, _opts?: unknown) {
        return ok({})
      },

      async updateUser(_payload: unknown) {
        return ok({})
      },
    },

    from(tableName: string) {
      return new MockQueryBuilder(tableName)
    },

    async rpc(fn: string, args?: any) {
      if (fn === 'approve_pairing') {
        const result = approvePairingByCode(args?.p_code ?? '')
        return result.success ? ok(null) : fail(result.error ?? 'RPC error', null)
      }

      if (fn === 'create_pairing_code') {
        return ok('123456')
      }

      return fail(`RPC not implemented in mock: ${fn}`, null)
    },
  }

  return mock
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

const useMock =
  process.env.NEXT_PUBLIC_USE_SUPABASE_MOCK === 'true' ||
  !supabaseUrl ||
  !supabaseAnonKey ||
  !/^https?:\/\//i.test(supabaseUrl)

export const supabase: SupabaseClient<Database> | any = useMock
  ? createMockSupabase()
  : createClient<Database>(
      supabaseUrl!,
      supabaseAnonKey!,
    )

export const supabaseLoose = supabase

export async function extractDatabaseSchema() {
  return {}
}

export async function testConnection() {
  return true
}

