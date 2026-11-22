import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
  type ReactNode,
} from 'react'
import type { User, AuthChangeEvent, Session } from '@supabase/supabase-js'
import {
  supabase,
  signIn,
  signUp,
  signOut,
  sendPasswordReset,
  getProfile,
  getCurrentAccess,
  logAuditEvent,
  createUserSession,
  endUserSession,
} from './supabase'
import type { Profile, AuthUser, CurrentAccess } from './types'
import { ACCESS_MESSAGES } from './accessPolicy'

interface AuthContextValue {
  user: User | null
  profile: Profile | null
  authUser: AuthUser | null
  access: CurrentAccess | null
  loading: boolean
  error: string | null
  notice: string | null
  sessionExpired: boolean
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string, metadata: Record<string, string>) => Promise<void>
  logout: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [access, setAccess] = useState<CurrentAccess | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [sessionExpired, setSessionExpired] = useState(false)
  const currentSessionId = useRef<string | null>(null)
  const userRef = useRef<User | null>(null)
  const explicitLogoutRef = useRef(false)
  const invalidatingRef = useRef(false)

  const invalidateAccess = useCallback(async (message: string) => {
    if (invalidatingRef.current) return
    invalidatingRef.current = true
    setNotice(message)
    if (currentSessionId.current) {
      await endUserSession(currentSessionId.current).catch(() => {})
      currentSessionId.current = null
    }
    await supabase.auth.signOut().catch(() => {})
    setUser(null)
    userRef.current = null
    setProfile(null)
    setAccess(null)
    invalidatingRef.current = false
  }, [])

  const loadIdentity = useCallback(
    async (u: User | null) => {
      setUser(u)
      userRef.current = u

      if (!u) {
        setProfile(null)
        setAccess(null)
        return
      }

      const [p, a] = await Promise.all([
        getProfile(u.id).catch(() => null),
        getCurrentAccess().catch(() => null),
      ])

      setProfile(p)
      setAccess(a)

      if (a?.status === 'suspended') {
        await invalidateAccess(ACCESS_MESSAGES.suspended)
        return
      }

      if (a?.status === 'locked') {
        await invalidateAccess(ACCESS_MESSAGES.locked)
        return
      }

      if (!a) {
        setNotice(ACCESS_MESSAGES.unverified)
      }
    },
    [invalidateAccess],
  )

  useEffect(() => {
    let active = true
    setLoading(true)

    supabase.auth
      .getSession()
      .then(async ({ data: { session } }) => {
        if (!active) return
        await loadIdentity(session?.user ?? null)
        if (active) setLoading(false)
      })
      .catch(() => {
        if (!active) return
        setLoading(false)
        setNotice(ACCESS_MESSAGES.unverified)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      if (!active || event === 'INITIAL_SESSION') return

      if (
        event === 'SIGNED_OUT' &&
        !session &&
        userRef.current &&
        !explicitLogoutRef.current &&
        !invalidatingRef.current
      ) {
        setSessionExpired(true)
        setNotice(ACCESS_MESSAGES.sessionExpired)
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        setSessionExpired(false)
      }

      setLoading(true)
      void loadIdentity(session?.user ?? null).finally(() => {
        if (active) setLoading(false)
      })
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [loadIdentity])

  const login = useCallback(
    async (email: string, password: string) => {
      setError(null)
      setNotice(null)
      setSessionExpired(false)
      explicitLogoutRef.current = false

      try {
        const data = await signIn(email, password)
        if (!data.user) {
          throw new Error('No se pudo iniciar sesión')
        }

        const a = await getCurrentAccess()
        if (!a) {
          throw new Error(ACCESS_MESSAGES.unverified)
        }

      if (a.status === 'pending') {
        await invalidateAccess(ACCESS_MESSAGES.pending)
        throw new Error(ACCESS_MESSAGES.pending)
      }

        if (a.status === 'suspended') {
          setNotice(ACCESS_MESSAGES.suspended)
          await invalidateAccess(ACCESS_MESSAGES.suspended)
          throw new Error(ACCESS_MESSAGES.suspended)
        }

        if (a.status === 'locked') {
          setNotice(ACCESS_MESSAGES.locked)
          await invalidateAccess(ACCESS_MESSAGES.locked)
          throw new Error(ACCESS_MESSAGES.locked)
        }

        await loadIdentity(data.user)

        const sessionId = await createUserSession({ ipAddress: undefined })
        currentSessionId.current = sessionId

        logAuditEvent({
          action: 'login',
          module: 'auth',
          details: { email: data.user.email },
          status: 'success',
        }).catch(() => {})
      } catch (err: any) {
        setError(err.message)
        logAuditEvent({
          action: 'login_failed',
          module: 'auth',
          details: { email, error: err.message },
          status: 'failed',
        }).catch(() => {})
        throw err
      }
    },
    [loadIdentity, invalidateAccess],
  )

  const register = useCallback(
    async (email: string, password: string, metadata: Record<string, string>) => {
      setError(null)
      try {
        await signUp(email, password, metadata)
      } catch (err: any) {
        setError(err.message)
        throw err
      }
    },
    [],
  )

  const logout = useCallback(async () => {
    setError(null)
    setNotice(null)
    setSessionExpired(false)
    explicitLogoutRef.current = true

    try {
      logAuditEvent({
        action: 'logout',
        module: 'auth',
        details: { email: user?.email },
        status: 'success',
      }).catch(() => {})
      if (currentSessionId.current) {
        await endUserSession(currentSessionId.current).catch(() => {})
        currentSessionId.current = null
      }
      await signOut()
      setUser(null)
      userRef.current = null
      setProfile(null)
      setAccess(null)
    } catch (err: any) {
      setError(err.message)
      throw err
    }
  }, [user])

  const resetPassword = useCallback(async (email: string) => {
    setError(null)
    try {
      await sendPasswordReset(email)
    } catch (err: any) {
      setError(err.message)
      throw err
    }
  }, [])

  const refreshProfile = useCallback(async () => {
    if (user) {
      await loadIdentity(user)
    }
  }, [user, loadIdentity])

  const authUser: AuthUser | null =
    user && access
      ? {
          id: access.user_id || user.id,
          email: user.email ?? '',
          role: access.role,
          status: access.status,
          name: profile?.name ?? null,
        }
      : null

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authUser,
        access,
        loading,
        error,
        notice,
        sessionExpired,
        login,
        register,
        logout,
        resetPassword,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}
