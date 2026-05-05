'use client'

// Compatibility shim: many components still import `useAuth`/`AuthProvider` from MemberAuthContext.
// In Geuwat Ambassador, auth is mocked and implemented by PartnerAuthContext.
export { PartnerAuthProvider as AuthProvider, useAuth } from './PartnerAuthContext'

