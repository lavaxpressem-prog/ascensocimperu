import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  from: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  maybeSingle: vi.fn(),
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: mocks.createClient,
}))

import {
  configurationError,
  getAnonClient,
  getServiceClient,
  requireAdmin,
} from '../src/lib/server/auth'

interface MockRes {
  status: ReturnType<typeof vi.fn>
  json: ReturnType<typeof vi.fn>
  statusCode: number
  body: unknown
}

function createRes(): MockRes {
  const res: MockRes = {
    status: vi.fn(),
    json: vi.fn(),
    statusCode: 0,
    body: undefined,
  }
  res.status.mockImplementation((code: number) => {
    res.statusCode = code
    return res
  })
  res.json.mockImplementation((body: unknown) => {
    res.body = body
    return res
  })
  return res
}

function createReq(authorization?: string) {
  return { headers: authorization ? { authorization } : {} }
}

describe('server/auth', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.select.mockReturnValue({ eq: mocks.eq })
    mocks.eq.mockReturnValue({ maybeSingle: mocks.maybeSingle })
    mocks.from.mockReturnValue({ select: mocks.select })
    mocks.createClient.mockReturnValue({
      auth: { getUser: mocks.getUser },
      from: mocks.from,
    })
    mocks.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'admin@example.com' } },
      error: null,
    })
    mocks.maybeSingle.mockResolvedValue({
      data: { id: 'user-1', role: 'admin', status: 'approved' },
      error: null,
    })
  })

  it(' crea clientes anónimo y de servicio con las llaves correctas', () => {
    expect(getAnonClient()).toBeDefined()
    expect(mocks.createClient).toHaveBeenCalledWith('https://example.supabase.co', 'fake-anon-key')

    mocks.createClient.mockClear()
    expect(getServiceClient()).toBeDefined()
    expect(mocks.createClient).toHaveBeenCalledWith(
      'https://example.supabase.co',
      'fake-service-role-key',
    )
  })

  it(' reporta configuración completa', () => {
    const res = createRes()
    expect(configurationError(res as never)).toBe(false)
    expect(res.status).not.toHaveBeenCalled()
  })

  it(' rechaza petición sin Bearer', async () => {
    const res = createRes()
    const user = await requireAdmin(createReq() as never, res as never)

    expect(user).toBeNull()
    expect(res.statusCode).toBe(401)
    expect(res.body).toEqual({ error: 'Unauthorized' })
    expect(mocks.getUser).not.toHaveBeenCalled()
  })

  it(' rechaza token inválido', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: new Error('bad token') })
    const res = createRes()

    const user = await requireAdmin(createReq('Bearer bad') as never, res as never)

    expect(user).toBeNull()
    expect(res.statusCode).toBe(401)
    expect(res.body).toEqual({ error: 'Invalid session' })
  })

  it(' rechaza perfil ausente', async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null })
    const res = createRes()

    const user = await requireAdmin(createReq('Bearer good') as never, res as never)

    expect(user).toBeNull()
    expect(res.statusCode).toBe(403)
  })

  it(' rechaza error al consultar perfil', async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: new Error('db') })
    const res = createRes()

    const user = await requireAdmin(createReq('Bearer good') as never, res as never)

    expect(user).toBeNull()
    expect(res.statusCode).toBe(403)
  })

  it(' rechaza rol que no es admin', async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: { id: 'user-1', role: 'user', status: 'approved' },
      error: null,
    })
    const res = createRes()

    const user = await requireAdmin(createReq('Bearer good') as never, res as never)

    expect(user).toBeNull()
    expect(res.statusCode).toBe(403)
  })

  it(' rechaza admin no aprobado', async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: { id: 'user-1', role: 'admin', status: 'pending' },
      error: null,
    })
    const res = createRes()

    const user = await requireAdmin(createReq('Bearer good') as never, res as never)

    expect(user).toBeNull()
    expect(res.statusCode).toBe(403)
  })

  it(' devuelve admin aprobado', async () => {
    const res = createRes()

    const user = await requireAdmin(createReq('Bearer good') as never, res as never)

    expect(user).toEqual({
      id: 'user-1',
      email: 'admin@example.com',
      role: 'admin',
      status: 'approved',
    })
    expect(mocks.getUser).toHaveBeenCalledWith('good')
    expect(res.status).not.toHaveBeenCalled()
  })

  it(' transforma errores inesperados en error de configuración', async () => {
    mocks.getUser.mockRejectedValue(new Error('boom'))
    const res = createRes()

    const user = await requireAdmin(createReq('Bearer good') as never, res as never)

    expect(user).toBeNull()
    expect(res.statusCode).toBe(500)
    expect(res.body).toEqual({ error: 'Server configuration error' })
  })

  it(' detecta configuración incompleta al recargar el módulo', async () => {
    vi.stubEnv('SUPABASE_URL', '')
    vi.stubEnv('VITE_SUPABASE_URL', '')
    vi.resetModules()

    const fresh = await import('../src/lib/server/auth')
    const res = createRes()

    expect(fresh.configurationError(res as never)).toBe(true)
    expect(res.statusCode).toBe(500)
    expect(() => fresh.getAnonClient()).toThrow('Server configuration error')
    expect(() => fresh.getServiceClient()).toThrow('Server configuration error')

    vi.unstubAllEnvs()
  })
})
