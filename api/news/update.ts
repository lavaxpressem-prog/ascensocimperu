import type { VercelRequest, VercelResponse } from '@vercel/node'
import { requireAdmin, getServiceClient } from '../../src/lib/server/auth'
import { normalizeNewsStatus, publicationPatch } from '../../src/lib/fase2'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const user = await requireAdmin(req, res)
  if (!user) return

  try {
    const body = (req.body ?? {}) as Record<string, unknown>
    const { newsId, title, summary, content, category, author, status, is_pdf_public, sort_order } =
      body

    if (typeof newsId !== 'string' || !newsId.trim()) {
      return res.status(400).json({ error: 'Se requiere el ID de la noticia' })
    }

    const serviceClient = getServiceClient()

    const updates: Record<string, unknown> = {}
    if (typeof title === 'string' && title.trim()) updates.titulo = title.trim()
    if (typeof summary === 'string' && summary.trim()) updates.summary = summary.trim()
    if (typeof content === 'string') updates.descripcion = content.trim()
    if (typeof category === 'string' && category.trim()) updates.categoria = category.trim()
    if (typeof author === 'string') updates.autor = author.trim() || null
    if (is_pdf_public !== undefined) updates.is_pdf_public = is_pdf_public === true
    if (typeof sort_order === 'number' && Number.isFinite(sort_order)) updates.sort_order = sort_order

    updates.updated_at = new Date().toISOString()

    if (status !== undefined) {
      const normalizedStatus = normalizeNewsStatus({
        status: typeof status === 'string' ? status : undefined,
      })
      Object.assign(updates, publicationPatch(normalizedStatus))
      if (normalizedStatus === 'published') {
        const { data: existing } = await serviceClient
          .from('noticias')
          .select('published_at')
          .eq('id', newsId)
          .single()
        if (!existing?.published_at) {
          updates.published_at = new Date().toISOString()
        }
      }
    }

    const { error } = await serviceClient.from('noticias').update(updates).eq('id', newsId)

    if (error) {
      console.error('[update] Supabase update error:', error)
      return res.status(500).json({ error: 'Error al actualizar la noticia' })
    }

    return res.status(200).json({ message: 'Noticia actualizada correctamente' })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error interno del servidor'
    console.error('[update] Unexpected error:', message)
    return res.status(500).json({ error: 'Error interno del servidor' })
  }
}
