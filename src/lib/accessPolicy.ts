import type { UserRole, UserStatus } from './types'

export type AccessArea = 'app' | 'admin'

export const ACCESS_MESSAGES = {
  unauthenticated: 'Debes iniciar sesión para acceder a esta sección.',
  sessionExpired: 'Sesión expirada. Vuelve a iniciar sesión.',
  pending:
    'Cuenta pendiente de aprobación. Un administrador debe aprobar tu cuenta antes de permitir el acceso.',
  suspended: 'Cuenta suspendida. Contacta al administrador para más información.',
  locked: 'Cuenta bloqueada. Tu acceso fue bloqueado de forma segura. Contacta al administrador.',
  forbidden: 'Acceso no autorizado. No tienes permisos para acceder a esta sección.',
  unverified: 'No se pudo verificar el estado de la cuenta. Vuelve a iniciar sesión.',
} as const

export interface AccessInput {
  authenticated: boolean
  loading: boolean
  status: UserStatus | null
  role: UserRole | null
  area: AccessArea
  sessionExpired?: boolean
}

export type AccessDecision =
  | { kind: 'loading'; message: null }
  | { kind: 'allowed'; message: null }
  | {
      kind: 'unauthenticated' | 'session-expired' | 'pending' | 'suspended' | 'locked' | 'forbidden'
      message: string
    }

export function evaluateAccess(input: AccessInput): AccessDecision {
  if (input.loading) {
    return { kind: 'loading', message: null }
  }

  if (input.sessionExpired) {
    return { kind: 'session-expired', message: ACCESS_MESSAGES.sessionExpired }
  }

  if (!input.authenticated) {
    return { kind: 'unauthenticated', message: ACCESS_MESSAGES.unauthenticated }
  }

  if (!input.status) {
    return { kind: 'forbidden', message: ACCESS_MESSAGES.unverified }
  }

  if (input.status === 'pending') {
    return { kind: 'pending', message: ACCESS_MESSAGES.pending }
  }

  if (input.status === 'suspended') {
    return { kind: 'suspended', message: ACCESS_MESSAGES.suspended }
  }

  if (input.status === 'locked') {
    return { kind: 'locked', message: ACCESS_MESSAGES.locked }
  }

  if (input.status !== 'approved') {
    return { kind: 'forbidden', message: ACCESS_MESSAGES.unverified }
  }

  if (input.area === 'admin' && input.role !== 'admin') {
    return { kind: 'forbidden', message: ACCESS_MESSAGES.forbidden }
  }

  return { kind: 'allowed', message: null }
}
