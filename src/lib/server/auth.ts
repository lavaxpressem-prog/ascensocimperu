import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

export interface AuthUser {
  id: string
  email: string
  role: string
  status: string
}

export function getAnonClient() {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Server configuration error')
  }
  return createClient(supabaseUrl, supabaseAnonKey)
}

export function getServiceClient() {
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Server configuration error')
  }
  return createClient(supabaseUrl, serviceRoleKey)
}

export function configurationError(res: VercelResponse): boolean {
  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    res.status(500).json({ error: 'Server configuration error' })
    return true
  }
  return false
}

export async function requireAdmin(
  req: VercelRequest,
  res: VercelResponse,
): Promise<AuthUser | null> {
  try {
    const client = getAnonClient()
    const authorization = req.headers.authorization
    if (!authorization?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized' })
      return null
    }

    const token = authorization.slice(7).trim()
    const { data, error } = await client.auth.getUser(token)
    if (error || !data.user) {
      res.status(401).json({ error: 'Invalid session' })
      return null
    }

    const userId = data.user.id
    const { data: profile, error: profileError } = await client
      .from('profiles')
      .select('id, role, status')
      .eq('id', userId)
      .maybeSingle()

    if (
      profileError ||
      !profile ||
      profile.role !== 'admin' ||
      String(profile.status) !== 'approved'
    ) {
      res.status(403).json({ error: 'Forbidden: active admin access required' })
      return null
    }

    return {
      id: userId,
      email: data.user.email || '',
      role: String(profile.role),
      status: String(profile.status),
    }
  } catch {
    res.status(500).json({ error: 'Server configuration error' })
    return null
  }
}
