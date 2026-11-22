import { describe, expect, it } from 'vitest'
import { validateAdminRegistration } from '../src/lib/validation'

const valid = {
  nombre: 'Ana',
  apellidoPaterno: 'Pérez',
  cip: '123456',
  email: 'ana@example.com',
  password: 'secret123',
  confirmPassword: 'secret123',
}

describe('validateAdminRegistration', () => {
  it(' acepta un formulario válido', () => {
    expect(validateAdminRegistration(valid)).toEqual({})
  })

  it(' reporta campos obligatorios', () => {
    const errors = validateAdminRegistration({
      nombre: ' ',
      apellidoPaterno: '',
      cip: ' ',
      email: '',
      password: '',
      confirmPassword: '',
    })

    expect(errors).toEqual({
      nombre: 'El nombre es obligatorio',
      apellidoPaterno: 'El apellido paterno es obligatorio',
      cip: 'El CIP es obligatorio',
      email: 'El email es obligatorio',
      password: 'La contrasena es obligatoria',
    })
  })

  it(' valida formato de email, longitud y coincidencia', () => {
    const errors = validateAdminRegistration({
      ...valid,
      email: 'no-email',
      password: '123',
      confirmPassword: 'otro',
    })

    expect(errors.email).toBe('Formato de email invalido')
    expect(errors.password).toBe('Minimo 6 caracteres')
    expect(errors.confirmPassword).toBe('Las contrasenas no coinciden')
  })
})
