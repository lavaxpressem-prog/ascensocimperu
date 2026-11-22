export interface AdminRegistrationInput {
  nombre: string
  apellidoPaterno: string
  cip: string
  email: string
  password: string
  confirmPassword: string
}

export function validateAdminRegistration(input: AdminRegistrationInput): Record<string, string> {
  const errors: Record<string, string> = {}

  if (!input.nombre.trim()) errors.nombre = 'El nombre es obligatorio'
  if (!input.apellidoPaterno.trim()) errors.apellidoPaterno = 'El apellido paterno es obligatorio'
  if (!input.cip.trim()) errors.cip = 'El CIP es obligatorio'
  if (!input.email.trim()) {
    errors.email = 'El email es obligatorio'
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
    errors.email = 'Formato de email invalido'
  }
  if (!input.password) {
    errors.password = 'La contrasena es obligatoria'
  } else if (input.password.length < 6) {
    errors.password = 'Minimo 6 caracteres'
  }
  if (input.password !== input.confirmPassword) {
    errors.confirmPassword = 'Las contrasenas no coinciden'
  }

  return errors
}
