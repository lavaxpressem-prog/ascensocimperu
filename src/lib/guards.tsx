import type { ReactNode } from 'react'
import { useAuth } from './AuthProvider'
import { evaluateAccess, type AccessArea, type AccessDecision } from './accessPolicy'

interface AccessGateProps {
  children: ReactNode
  area: AccessArea
}

const TITLES: Record<Exclude<AccessDecision['kind'], 'loading' | 'allowed'>, string> = {
  unauthenticated: 'Inicio de sesión requerido',
  'session-expired': 'Sesión expirada',
  pending: 'Cuenta en Revisión',
  suspended: 'Cuenta Suspendida',
  locked: 'Cuenta Bloqueada',
  forbidden: 'Acceso Denegado',
}

function LoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
        <p className="text-muted-foreground">Cargando...</p>
      </div>
    </div>
  )
}

function MessageScreen({ kind, message }: { kind: keyof typeof TITLES; message: string }) {
  const destructive = kind === 'suspended' || kind === 'locked' || kind === 'forbidden'

  return (
    <div className="flex items-center justify-center min-h-screen bg-background">
      <div className="max-w-md w-full p-8 rounded-lg border border-border bg-card">
        <h2
          className={`text-xl font-semibold mb-4 ${destructive ? 'text-destructive' : 'text-foreground'}`}
        >
          {TITLES[kind]}
        </h2>
        <p className="text-muted-foreground">{message}</p>
      </div>
    </div>
  )
}

function AccessGate({ children, area }: AccessGateProps) {
  const { authUser, loading, sessionExpired } = useAuth()

  const decision = evaluateAccess({
    authenticated: !!authUser,
    loading,
    status: authUser?.status ?? null,
    role: authUser?.role ?? null,
    area,
    sessionExpired,
  })

  if (decision.kind === 'loading') {
    return <LoadingScreen />
  }

  if (decision.kind === 'allowed') {
    return <>{children}</>
  }

  return <MessageScreen kind={decision.kind} message={decision.message} />
}

export function ProtectedRoute({ children }: { children: ReactNode }) {
  return <AccessGate area="app">{children}</AccessGate>
}

export function AdminRoute({ children }: { children: ReactNode }) {
  return <AccessGate area="admin">{children}</AccessGate>
}
