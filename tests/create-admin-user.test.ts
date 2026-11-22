import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminUserInput } from '../src/lib/fase2'

const mocks = vi.hoisted(() => ({
  getServiceClient: vi.fn(),
  createUser: vi.fn(),
  from: vi.fn(),
  upsert: vi.fn(),
}))

vi.mock('../src/lib/server/auth', () => ({
  getServiceClient: mocks.getServiceClient,
}))

import { createAdminUser } from '../src/lib/server/create-admin-user'

const input: AdminUserInput = {
  email: 'ana@example.com',
  password: 'secret123',
  nombre: 'Ana',
  apellidoPaterno: 'Pérez',
  apellidoMaterno: 'López',
  cip: '123456',
  role: 'user',
}

describe('createAdminUser', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.upsert.mockResolvedValue({ error: null })
    mocks.from.mockReturnValue({ upsert: mocks.upsert })
    mocks.createUser.mockResolvedValue({
      data: { user: { id: 'new-user' } },
      error: null,
    })
    mocks.getServiceClient.mockReturnValue({
      auth: { admin: { createUser: mocks.createUser } },
      from: mocks.from,
    })
  })

  it(' crea usuario y perfil aprobado', async () => {
    const result = await createAdminUser(input)

    expect(result).toEqual({
      status: 200,
      body: {
        message: 'Usuario registrado correctamente',
        user: { id: 'new-user', email: 'ana@example.com' },
      },
    })
    expect(mocks.createUser).toHaveBeenCalledWith({
      email: 'ana@example.com',
      password: 'secret123',
      email_confirm: true,
      user_metadata: {
        nombre: 'Ana',
        apellido_paterno: 'Pérez',
        apellido_materno: 'López',
        cip: '123456',
      },
    })
    expect(mocks.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'new-user', role: 'user', status: 'approved' }),
      { onConflict: 'id' },
    )
  })

  it(' detecta correo duplicado', async () => {
    mocks.createUser.mockResolvedValue({
      data: { user: null },
      error: { message: 'User already registered' },
    })

    const result = await createAdminUser(input)

    expect(result.status).toBe(409)
    expect(result.body).toEqual({ error: 'Este correo ya está registrado' })
  })

  it(' rechaza otros errores de auth', async () => {
    mocks.createUser.mockResolvedValue({
      data: { user: null },
      error: { message: 'weak password' },
    })

    const result = await createAdminUser(input)

    expect(result.status).toBe(400)
    expect(result.body).toEqual({ error: 'No se pudo crear el usuario' })
  })

  it(' falla si no se obtiene usuario creado', async () => {
    mocks.createUser.mockResolvedValue({ data: { user: null }, error: null })

    const result = await createAdminUser(input)

    expect(result.status).toBe(500)
    expect(result.body).toEqual({ error: 'No se obtuvo el usuario creado' })
  })

  it(' falla si no se crea el perfil', async () => {
    mocks.upsert.mockResolvedValue({ error: { message: 'profile error' } })

    const result = await createAdminUser(input)

    expect(result.status).toBe(500)
    expect(result.body).toEqual({ error: 'Error al crear el perfil del usuario' })
  })
})
