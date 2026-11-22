import { getServiceClient } from './auth'
import type { AdminUserInput } from '../fase2'

export interface CreateAdminUserResult {
  status: number
  body: Record<string, unknown>
}

export async function createAdminUser(input: AdminUserInput): Promise<CreateAdminUserResult> {
  const serviceClient = getServiceClient()

  const { data, error } = await serviceClient.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: {
      nombre: input.nombre,
      apellido_paterno: input.apellidoPaterno,
      apellido_materno: input.apellidoMaterno,
      cip: input.cip,
    },
  })

  if (error) {
    const message = error.message || ''
    if (message.includes('already registered') || message.includes('already exists')) {
      return { status: 409, body: { error: 'Este correo ya está registrado' } }
    }
    console.error('[create-admin-user] auth error:', message)
    return { status: 400, body: { error: 'No se pudo crear el usuario' } }
  }

  const userId = data.user?.id
  if (!userId) {
    return { status: 500, body: { error: 'No se obtuvo el usuario creado' } }
  }

  const { error: profileError } = await serviceClient.from('profiles').upsert(
    {
      id: userId,
      email: input.email,
      name: input.nombre,
      apellido_paterno: input.apellidoPaterno,
      apellido_materno: input.apellidoMaterno,
      cip: input.cip,
      role: input.role,
      status: 'approved',
    },
    { onConflict: 'id' },
  )

  if (profileError) {
    console.error('[create-admin-user] profile error:', profileError.message)
    return { status: 500, body: { error: 'Error al crear el perfil del usuario' } }
  }

  return {
    status: 200,
    body: {
      message: 'Usuario registrado correctamente',
      user: { id: userId, email: input.email },
    },
  }
}
