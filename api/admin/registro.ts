import type { VercelRequest, VercelResponse } from '@vercel/node'
import { configurationError, requireAdmin } from '../../src/lib/server/auth'
import { normalizeAdminUserBody } from '../../src/lib/fase2'
import { createAdminUser } from '../../src/lib/server/create-admin-user'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  if (configurationError(res)) return

  const admin = await requireAdmin(req, res)
  if (!admin) return

  const normalized = normalizeAdminUserBody((req.body ?? {}) as Record<string, unknown>)
  if (!normalized.ok) {
    return res.status(400).json({ error: normalized.error })
  }

  const result = await createAdminUser(normalized.value)
  return res.status(result.status).json(result.body)
}
