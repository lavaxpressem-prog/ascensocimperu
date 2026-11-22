export type NewsStatus = 'draft' | 'published' | 'archived'

export interface NewsPublicationRow {
  status?: string | null
  is_published?: boolean | null
}

export interface AdminUserInput {
  email: string
  password: string
  nombre: string
  apellidoPaterno: string | null
  apellidoMaterno: string | null
  cip: string
  role: 'admin' | 'user'
}

export type NormalizedAdminUser = { ok: true; value: AdminUserInput } | { ok: false; error: string }

export function normalizeNewsStatus(row: NewsPublicationRow): NewsStatus {
  if (row.status === 'published' || row.status === 'draft' || row.status === 'archived') {
    return row.status
  }
  return row.is_published === true ? 'published' : 'draft'
}

export function isPublishedNews(row: NewsPublicationRow): boolean {
  return normalizeNewsStatus(row) === 'published'
}

export function publicationPatch(status: NewsStatus) {
  return {
    status,
    is_published: status === 'published',
  }
}

export function normalizeNewsUpdate(updates: Record<string, unknown>): Record<string, unknown> {
  const next = { ...updates }

  if (typeof next.status === 'string') {
    const status = normalizeNewsStatus({
      status: next.status,
      is_published: next.is_published as boolean | null | undefined,
    })
    next.status = status
    next.is_published = status === 'published'
  } else if (typeof next.is_published === 'boolean') {
    const status = normalizeNewsStatus({ is_published: next.is_published })
    next.status = status
    next.is_published = status === 'published'
  }

  return next
}

export function selectUnseenQuestions<T extends { id: number }>(
  rows: T[],
  recentIds: number[],
  needed: number,
): T[] {
  const recent = new Set(recentIds)
  const picked: T[] = []
  const seen = new Set<number>()

  for (const row of rows) {
    if (recent.has(row.id) || seen.has(row.id)) continue
    picked.push(row)
    seen.add(row.id)
    if (picked.length >= needed) break
  }

  return picked
}

export function sessionDurationSeconds(loginAt: string, now: number = Date.now()): number {
  const parsed = Date.parse(loginAt)
  if (!Number.isFinite(parsed)) return 0
  return Math.max(0, Math.floor((now - parsed) / 1000))
}

export const PDF_REPLACEMENT_STEPS = [
  'upload_new_pdf',
  'update_noticia_metadata',
  'keep_existing_pdf',
] as const

export function normalizeAdminUserBody(body: Record<string, unknown>): NormalizedAdminUser {
  const email = typeof body.email === 'string' ? body.email.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : ''
  const apellidoPaterno =
    typeof (body.apellido_paterno ?? body.apellidoPaterno) === 'string'
      ? ((body.apellido_paterno ?? body.apellidoPaterno) as string)
      : null
  const apellidoMaterno =
    typeof (body.apellido_materno ?? body.apellidoMaterno) === 'string'
      ? ((body.apellido_materno ?? body.apellidoMaterno) as string)
      : null
  const cipValue = body.cip
  const cip = typeof cipValue === 'string' ? cipValue.trim() : ''
  const role = body.role === 'admin' ? 'admin' : 'user'

  if (!email) return { ok: false, error: 'El email es obligatorio' }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return { ok: false, error: 'Formato de email inválido' }
  if (!password) return { ok: false, error: 'La contraseña es obligatoria' }
  if (password.length < 6)
    return { ok: false, error: 'La contraseña debe tener al menos 6 caracteres' }
  if (!nombre) return { ok: false, error: 'El nombre es obligatorio' }
  if (!cip) return { ok: false, error: 'El CIP es obligatorio' }

  return {
    ok: true,
    value: {
      email,
      password,
      nombre,
      apellidoPaterno: apellidoPaterno?.trim() || null,
      apellidoMaterno: apellidoMaterno?.trim() || null,
      cip,
      role,
    },
  }
}
