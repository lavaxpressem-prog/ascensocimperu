import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  configurationError: vi.fn(),
  requireAdmin: vi.fn(),
  getServiceClient: vi.fn(),
  createAdminUser: vi.fn(),
}))

vi.mock('../src/lib/server/auth', () => ({
  configurationError: mocks.configurationError,
  requireAdmin: mocks.requireAdmin,
  getServiceClient: mocks.getServiceClient,
}))
vi.mock('../src/lib/server/create-admin-user', () => ({
  createAdminUser: mocks.createAdminUser,
}))

import createUserHandler from '../api/admin/create-user'
import registroHandler from '../api/admin/registro'

const handlers = [
  ['create-user', createUserHandler],
  ['registro', registroHandler],
] as const

function createRes() {
  const res = {
    status: vi.fn(),
    json: vi.fn(),
  }
  res.status.mockReturnValue(res)
  res.json.mockReturnValue(res)
  return res
}

function createReq(method: string, body?: unknown) {
  return { method, body, headers: {} }
}

describe.each(handlers)('api/admin/%s', (_name, handler) => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.configurationError.mockReturnValue(false)
    mocks.requireAdmin.mockResolvedValue({
      id: 'admin-1',
      email: 'a@b.com',
      role: 'admin',
      status: 'approved',
    })
    mocks.createAdminUser.mockResolvedValue({
      status: 200,
      body: { message: 'ok' },
    })
  })

  it(' rechaza métodos distintos de POST', async () => {
    const res = createRes()
    await handler(createReq('GET') as never, res as never)

    expect(res.status).toHaveBeenCalledWith(405)
    expect(res.json).toHaveBeenCalledWith({ error: 'Method not allowed' })
    expect(mocks.requireAdmin).not.toHaveBeenCalled()
  })

  it(' detiene ejecución si hay error de configuración', async () => {
    mocks.configurationError.mockReturnValue(true)
    const res = createRes()

    await handler(createReq('POST', {}) as never, res as never)

    expect(mocks.requireAdmin).not.toHaveBeenCalled()
  })

  it(' detiene ejecución si requireAdmin falla', async () => {
    mocks.requireAdmin.mockResolvedValue(null)
    const res = createRes()

    await handler(createReq('POST', {}) as never, res as never)

    expect(mocks.createAdminUser).not.toHaveBeenCalled()
  })

  it(' valida el payload', async () => {
    const res = createRes()

    await handler(createReq('POST', { email: 'bad' }) as never, res as never)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(mocks.createAdminUser).not.toHaveBeenCalled()
  })

  it(' crea al administrador', async () => {
    const res = createRes()
    const body = {
      email: 'ana@example.com',
      password: 'secret123',
      nombre: 'Ana',
      cip: '123456',
    }

    await handler(createReq('POST', body) as never, res as never)

    expect(mocks.createAdminUser).toHaveBeenCalledWith({
      email: 'ana@example.com',
      password: 'secret123',
      nombre: 'Ana',
      apellidoPaterno: null,
      apellidoMaterno: null,
      cip: '123456',
      role: 'user',
    })
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith({ message: 'ok' })
  })
})
