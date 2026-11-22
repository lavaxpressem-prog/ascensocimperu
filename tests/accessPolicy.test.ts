import { describe, expect, it } from 'vitest'
import { evaluateAccess, ACCESS_MESSAGES } from '../src/lib/accessPolicy'

const base = {
  loading: false,
  area: 'app' as const,
  sessionExpired: false,
}

describe('evaluateAccess', () => {
  it(' usuario normal aprobado accede a area app', () => {
    const result = evaluateAccess({
      ...base,
      authenticated: true,
      status: 'approved',
      role: 'user',
    })
    expect(result.kind).toBe('allowed')
    expect(result.message).toBeNull()
  })

  it(' carga bloquea la decisión', () => {
    const result = evaluateAccess({
      ...base,
      loading: true,
      authenticated: false,
      status: null,
      role: null,
    })
    expect(result).toEqual({ kind: 'loading', message: null })
  })

  it(' usuario pendiente queda bloqueado', () => {
    const result = evaluateAccess({ ...base, authenticated: true, status: 'pending', role: 'user' })
    expect(result.kind).toBe('pending')
    expect(result.message).toBe(ACCESS_MESSAGES.pending)
  })

  it(' usuario suspendido queda bloqueado', () => {
    const result = evaluateAccess({
      ...base,
      authenticated: true,
      status: 'suspended',
      role: 'user',
    })
    expect(result.kind).toBe('suspended')
    expect(result.message).toBe(ACCESS_MESSAGES.suspended)
  })

  it(' usuario bloqueado queda bloqueado', () => {
    const result = evaluateAccess({ ...base, authenticated: true, status: 'locked', role: 'user' })
    expect(result.kind).toBe('locked')
    expect(result.message).toBe(ACCESS_MESSAGES.locked)
  })

  it(' administrador aprobado accede al area admin', () => {
    const result = evaluateAccess({
      ...base,
      area: 'admin',
      authenticated: true,
      status: 'approved',
      role: 'admin',
    })
    expect(result.kind).toBe('allowed')
  })

  it(' usuario no autenticado no accede', () => {
    const result = evaluateAccess({ ...base, authenticated: false, status: null, role: null })
    expect(result.kind).toBe('unauthenticated')
    expect(result.message).toBe(ACCESS_MESSAGES.unauthenticated)
  })

  it(' usuario normal no accede a /admin por URL directa', () => {
    const result = evaluateAccess({
      ...base,
      area: 'admin',
      authenticated: true,
      status: 'approved',
      role: 'user',
    })
    expect(result.kind).toBe('forbidden')
    expect(result.message).toBe(ACCESS_MESSAGES.forbidden)
  })

  it(' admin sin aprobación no accede', () => {
    const result = evaluateAccess({
      ...base,
      area: 'admin',
      authenticated: true,
      status: 'pending',
      role: 'admin',
    })
    expect(result.kind).toBe('pending')
  })

  it(' sesion expirada tiene mensaje propio', () => {
    const result = evaluateAccess({
      ...base,
      authenticated: false,
      status: null,
      role: null,
      sessionExpired: true,
    })
    expect(result.kind).toBe('session-expired')
    expect(result.message).toBe(ACCESS_MESSAGES.sessionExpired)
  })

  it(' estado no verificable cierra el acceso', () => {
    const result = evaluateAccess({ ...base, authenticated: true, status: null, role: null })
    expect(result.kind).toBe('forbidden')
    expect(result.message).toBe(ACCESS_MESSAGES.unverified)
  })

  it(' estado desconocido cierra el acceso', () => {
    const result = evaluateAccess({
      ...base,
      authenticated: true,
      status: 'unknown' as 'approved',
      role: 'user',
    })
    expect(result.kind).toBe('forbidden')
    expect(result.message).toBe(ACCESS_MESSAGES.unverified)
  })
})
