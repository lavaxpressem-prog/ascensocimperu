import type { VercelRequest, VercelResponse } from '@vercel/node'
import { requireAdmin, getServiceClient } from '../../src/lib/server/auth'
import { publicationPatch } from '../../src/lib/fase2'
import { deleteFileFromDrive } from './google-drive'

const allowedActions = new Set([
  'delete',
  'archive',
  'unarchive',
  'publish',
  'unpublish',
  'delete_pdf',
])

const DRIVE_ID_PATTERN = /^[A-Za-z0-9_-]{10,}$/

interface PdfReferenceRow {
  id: string
  status?: string | null
  google_drive_file_id?: string | null
  google_drive_view_url?: string | null
  google_drive_download_url?: string | null
  pdf_name?: string | null
  pdf_mime_type?: string | null
  pdf_size?: number | null
}

function pdfReferenceFields(row: PdfReferenceRow) {
  return {
    google_drive_file_id: row.google_drive_file_id ?? null,
    google_drive_view_url: row.google_drive_view_url ?? null,
    google_drive_download_url: row.google_drive_download_url ?? null,
    pdf_name: row.pdf_name ?? null,
    pdf_mime_type: row.pdf_mime_type ?? null,
    pdf_size: row.pdf_size ?? null,
  }
}

function clearedPdfReferences() {
  return {
    google_drive_file_id: null,
    google_drive_view_url: null,
    google_drive_download_url: null,
    pdf_name: null,
    pdf_mime_type: null,
    pdf_size: null,
  }
}

async function countOtherReferences(serviceClient: ReturnType<typeof getServiceClient>, fileId: string, newsId: string) {
  const { count, error } = await serviceClient
    .from('noticias')
    .select('id', { count: 'exact', head: true })
    .eq('google_drive_file_id', fileId)
    .neq('id', newsId)

  if (error) throw new Error('No se pudo verificar la asociación del PDF')
  return count ?? 0
}

async function canDeleteDriveFile(serviceClient: ReturnType<typeof getServiceClient>, row: PdfReferenceRow) {
  const fileId = row.google_drive_file_id
  if (!fileId || !DRIVE_ID_PATTERN.test(fileId)) return false
  const otherReferences = await countOtherReferences(serviceClient, fileId, row.id)
  return otherReferences === 0
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const user = await requireAdmin(req, res)
  if (!user) return

  try {
    const { newsId, action } = req.body ?? {}
    if (!newsId || typeof newsId !== 'string') {
      return res.status(400).json({ error: 'Se requiere el ID de la noticia' })
    }
    if (typeof action !== 'string' || !allowedActions.has(action)) {
      return res.status(400).json({ error: 'Acción no válida' })
    }

    const serviceClient = getServiceClient()

    const { data: news, error: fetchError } = await serviceClient
      .from('noticias')
      .select(
        'id, status, google_drive_file_id, google_drive_view_url, google_drive_download_url, pdf_name, pdf_mime_type, pdf_size',
      )
      .eq('id', newsId)
      .single()

    if (fetchError || !news) {
      return res.status(404).json({ error: 'Noticia no encontrada' })
    }

    const row = news as PdfReferenceRow
    const now = new Date().toISOString()
    let updates: Record<string, unknown>
    let message: string

    if (action === 'delete') {
      let shouldDeleteDriveFile = false
      try {
        shouldDeleteDriveFile = await canDeleteDriveFile(serviceClient, row)
      } catch (err: unknown) {
        console.error('[delete-file] Reference check failed:', err)
        return res.status(500).json({ error: 'No se pudo verificar la asociación del PDF' })
      }

      const { error: deleteError } = await serviceClient
        .from('noticias')
        .delete()
        .eq('id', newsId)

      if (deleteError) {
        console.error('[delete-file] Delete error:', deleteError.message)
        return res.status(500).json({ error: 'No se pudo eliminar la noticia' })
      }

      if (shouldDeleteDriveFile && row.google_drive_file_id) {
        try {
          await deleteFileFromDrive(row.google_drive_file_id)
        } catch (err: unknown) {
          console.error(
            `[delete-file] Drive cleanup failed for ${row.google_drive_file_id}:`,
            err,
          )
          const { error: restoreError } = await serviceClient
            .from('noticias')
            .insert(row)

          if (restoreError) {
            console.error('[delete-file] Manual review required:', row.google_drive_file_id)
            return res.status(500).json({
              error:
                'La noticia se eliminó pero el PDF no pudo borrarse ni se pudo restaurar el registro. Revisión manual requerida.',
            })
          }
          return res.status(500).json({ error: 'No se pudo eliminar el PDF de Google Drive. La noticia fue restaurada.' })
        }
      }

      message = shouldDeleteDriveFile
        ? 'Noticia y PDF eliminados correctamente'
        : row.google_drive_file_id
          ? 'Noticia eliminada. El PDF se conserva porque está compartido o no tiene un ID válido.'
          : 'Noticia eliminada correctamente'
      return res.status(200).json({ message })
    }

    if (action === 'delete_pdf') {
      if (!row.google_drive_file_id) {
        return res.status(400).json({ error: 'La noticia no tiene un PDF asociado' })
      }

      let shouldDeleteDriveFile = false
      try {
        shouldDeleteDriveFile = await canDeleteDriveFile(serviceClient, row)
      } catch (err: unknown) {
        console.error('[delete-file] Reference check failed:', err)
        return res.status(500).json({ error: 'No se pudo verificar la asociación del PDF' })
      }

      updates = { ...clearedPdfReferences(), updated_at: now }
      const { error: updateError } = await serviceClient
        .from('noticias')
        .update(updates)
        .eq('id', newsId)

      if (updateError) {
        console.error('[delete-file] PDF reference clear error:', updateError.message)
        return res.status(500).json({ error: 'No se pudo eliminar la referencia al PDF' })
      }

      if (shouldDeleteDriveFile && row.google_drive_file_id) {
        try {
          await deleteFileFromDrive(row.google_drive_file_id)
        } catch (err: unknown) {
          console.error(
            `[delete-file] Drive cleanup failed for ${row.google_drive_file_id}:`,
            err,
          )
          const { error: restoreError } = await serviceClient
            .from('noticias')
            .update({ ...pdfReferenceFields(row), updated_at: now })
            .eq('id', newsId)

          if (restoreError) {
            console.error('[delete-file] Manual review required:', row.google_drive_file_id)
            return res.status(500).json({
              error:
                'La referencia al PDF se eliminó pero el archivo no pudo borrarse ni se pudo restaurar. Revisión manual requerida.',
            })
          }
          return res.status(500).json({ error: 'No se pudo eliminar el PDF de Google Drive. La referencia fue restaurada.' })
        }
      }

      message = shouldDeleteDriveFile
        ? 'PDF eliminado de Google Drive y referencia actualizada'
        : 'Referencia al PDF eliminada. El archivo se conserva porque está compartido o no tiene un ID válido.'
      return res.status(200).json({ message })
    }

    if (action === 'archive') {
      updates = { ...publicationPatch('archived'), updated_at: now }
      message = 'Noticia archivada correctamente'
    } else if (action === 'unarchive') {
      updates = { ...publicationPatch('draft'), updated_at: now }
      message = 'Noticia restaurada correctamente'
    } else if (action === 'publish') {
      updates = {
        ...publicationPatch('published'),
        published_at: row.status === 'published' ? undefined : now,
        updated_at: now,
      }
      message = 'Noticia publicada correctamente'
    } else {
      updates = { ...publicationPatch('draft'), updated_at: now }
      message = 'Noticia despublicada correctamente'
    }

    if (updates.published_at === undefined) delete updates.published_at

    const { error: updateError } = await serviceClient
      .from('noticias')
      .update(updates)
      .eq('id', newsId)

    if (updateError) {
      console.error('[delete-file] Update error:', updateError.message)
      return res.status(500).json({ error: 'No se pudo actualizar la noticia' })
    }

    return res.status(200).json({ message })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error interno del servidor'
    console.error('[delete-file] Unexpected error:', message)
    return res.status(500).json({ error: 'Error interno del servidor' })
  }
}
