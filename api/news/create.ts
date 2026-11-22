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
    const { title, summary, content, category, author, status, published_at, is_pdf_public } = body
    const rawStatus = typeof status === 'string' ? status : undefined
    const publicationStatus = normalizeNewsStatus({
      status: rawStatus,
      is_published: rawStatus === 'published',
    })

    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'El título es requerido' })
    }

    if (typeof summary !== 'string' || !summary.trim()) {
      return res.status(400).json({ error: 'El resumen es requerido' })
    }

    const serviceClient = getServiceClient()
    const publishedAt =
      publicationStatus === 'published'
        ? typeof published_at === 'string' &&
          published_at.trim() &&
          !Number.isNaN(Date.parse(published_at))
          ? new Date(published_at).toISOString()
          : new Date().toISOString()
        : null

    const newsData: Record<string, unknown> = {
      titulo: title.trim(),
      descripcion: typeof content === 'string' ? content.trim() : '',
      categoria: typeof category === 'string' && category.trim() ? category.trim() : 'Noticia',
      fuente: 'Admin',
      autor: typeof author === 'string' && author.trim() ? author.trim() : null,
      estado: 'Vigente',
      fecha_publicacion: new Date().toISOString().split('T')[0],
      uploaded_by: user.id,
      ...publicationPatch(publicationStatus),
      published_at: publishedAt,
      is_pdf_public: is_pdf_public === true,
      summary: summary.trim(),
    }

    const { data: newsResult, error: newsError } = await serviceClient
      .from('noticias')
      .insert(newsData)
      .select('id')
      .single()

    if (newsError) {
      console.error(
        '[news/create] News insert error:',
        newsError.message,
        newsError.code,
        newsError.details,
      )
      return res.status(500).json({ error: 'Error al crear la noticia' })
    }

    return res.status(200).json({
      message: 'Noticia creada correctamente',
      newsId: newsResult.id,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error interno del servidor'
    console.error('[news/create] Unexpected error:', message, err instanceof Error ? err.stack : '')
    return res.status(500).json({ error: 'Error interno del servidor' })
  }
}
