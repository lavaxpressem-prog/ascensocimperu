import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CurrentAccess, UserRole, UserStatus } from '../src/lib/types'

const mocks = vi.hoisted(() => {
  const rpc = vi.fn()
  const getUser = vi.fn()
  const from = vi.fn()
  const select = vi.fn()
  const eq = vi.fn()
  const maybeSingle = vi.fn()
  const createBrowserClient = vi.fn(() => ({
    rpc,
    auth: { getUser },
    from,
  }))
  return { createBrowserClient, rpc, getUser, from, select, eq, maybeSingle }
})

vi.mock('@supabase/ssr', () => ({
  createBrowserClient: mocks.createBrowserClient,
}))

import { getCurrentAccess } from '../src/lib/supabase'

const USER_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222'

function rpcMissing() {
  mocks.rpc.mockResolvedValue({
    data: null,
    error: { code: 'PGRST202', message: 'Could not find the function public.get_current_access()' },
  })
}

function profile(role: string, status: string, id = USER_ID) {
  return { id, role, status }
}

function expected(role: UserRole, status: UserStatus): CurrentAccess {
  return {
    user_id: USER_ID,
    role,
    status,
    is_admin: role === 'admin' && status === 'approved',
    is_approved: status === 'approved',
  }
}

describe('getCurrentAccess', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.select.mockReturnValue({ eq: mocks.eq })
    mocks.eq.mockReturnValue({ maybeSingle: mocks.maybeSingle })
    mocks.from.mockReturnValue({ select: mocks.select })
    mocks.createBrowserClient.mockReturnValue({
      rpc: mocks.rpc,
      auth: { getUser: mocks.getUser },
      from: mocks.from,
    })
    mocks.rpc.mockResolvedValue({ data: null, error: null })
    mocks.getUser.mockResolvedValue({ data: { user: { id: USER_ID } }, error: null })
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null })
  })

  it('usa la RPC existente y normaliza el acceso', async () => {
    mocks.rpc.mockResolvedValue({
      data: {
        user_id: USER_ID,
        role: 'admin',
        status: 'approved',
        is_admin: false,
        is_approved: false,
      },
      error: null,
    })

    await expect(getCurrentAccess()).resolves.toEqual(expected('admin', 'approved'))
    expect(mocks.rpc).toHaveBeenCalledWith('get_current_access')
    expect(mocks.getUser).not.toHaveBeenCalled()
    expect(mocks.from).not.toHaveBeenCalled()
  })

  it('usa el fallback cuando la RPC no existe', async () => {
    rpcMissing()
    mocks.maybeSingle.mockResolvedValue({
      data: profile('admin', 'approved'),
      error: null,
    })

    await expect(getCurrentAccess()).resolves.toEqual(expected('admin', 'approved'))
    expect(mocks.from).toHaveBeenCalledWith('profiles')
    expect(mocks.select).toHaveBeenCalledWith('id, role, status')
    expect(mocks.eq).toHaveBeenCalledWith('id', USER_ID)
  })

  it('devuelve null cuando el usuario no tiene perfil', async () => {
    rpcMissing()
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null })

    await expect(getCurrentAccess()).resolves.toBeNull()
  })

  it('respeta el estado pendiente', async () => {
    rpcMissing()
    mocks.maybeSingle.mockResolvedValue({
      data: profile('user', 'pending'),
      error: null,
    })

    await expect(getCurrentAccess()).resolves.toEqual(expected('user', 'pending'))
  })

  it('respeta el estado suspendido', async () => {
    rpcMissing()
    mocks.maybeSingle.mockResolvedValue({
      data: profile('user', 'suspended'),
      error: null,
    })

    await expect(getCurrentAccess()).resolves.toEqual(expected('user', 'suspended'))
  })

  it('respeta el estado bloqueado', async () => {
    rpcMissing()
    mocks.maybeSingle.mockResolvedValue({
      data: profile('user', 'locked'),
      error: null,
    })

    await expect(getCurrentAccess()).resolves.toEqual(expected('user', 'locked'))
  })

  it('falla de forma segura ante error de permisos RLS', async () => {
    rpcMissing()
    mocks.maybeSingle.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'permission denied for table profiles' },
    })

    await expect(getCurrentAccess()).resolves.toBeNull()
  })

  it('falla de forma segura ante error de conexión al obtener la sesión', async () => {
    rpcMissing()
    mocks.getUser.mockRejectedValue(new Error('network down'))

    await expect(getCurrentAccess()).resolves.toBeNull()
  })

  it('falla de forma segura ante error de conexión en la RPC', async () => {
    mocks.rpc.mockRejectedValue(new Error('network down'))

    await expect(getCurrentAccess()).resolves.toBeNull()
    expect(mocks.getUser).not.toHaveBeenCalled()
  })

  it('no concede acceso administrativo a un usuario normal', async () => {
    rpcMissing()
    mocks.maybeSingle.mockResolvedValue({
      data: profile('user', 'approved'),
      error: null,
    })

    const result = await getCurrentAccess()
    expect(result).toEqual(expected('user', 'approved'))
    expect(result?.is_admin).toBe(false)
  })

  it('no consulta ni acepta el perfil de otro usuario', async () => {
    rpcMissing()
    mocks.maybeSingle.mockResolvedValue({
      data: profile('admin', 'approved', OTHER_USER_ID),
      error: null,
    })

    await expect(getCurrentAccess()).resolves.toBeNull()
    expect(mocks.eq).toHaveBeenCalledWith('id', USER_ID)
    expect(mocks.eq).not.toHaveBeenCalledWith('id', OTHER_USER_ID)
  })

  it('rechaza roles inesperados sin escalar permisos', async () => {
    rpcMissing()
    mocks.maybeSingle.mockResolvedValue({
      data: profile('owner', 'approved'),
      error: null,
    })

    await expect(getCurrentAccess()).resolves.toBeNull()
  })

  it('no activa el fallback ante errores de RPC que no son de función inexistente', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: '500', message: 'internal error' },
    })

    await expect(getCurrentAccess()).resolves.toBeNull()
    expect(mocks.getUser).not.toHaveBeenCalled()
    expect(mocks.from).not.toHaveBeenCalled()
  })
})
