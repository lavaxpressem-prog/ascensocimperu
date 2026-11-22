import type { VercelRequest, VercelResponse } from '@vercel/node'
import type { IncomingMessage } from 'http'
import fs from 'fs'
import { requireAdmin, getServiceClient } from '../../src/lib/server/auth'
import {
  deleteFileFromDrive,
  generatePdfFileName,
  replacePdfOnDrive,
} from '../../src/lib/server/google-drive'
import { firstField, isPdfBuffer, parseMultipartForm } from '../../src/lib/server/multipart'

export const config = {
  api: {
    bodyParser: false,
  },
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const user = await requireAdmin(req, res)
  if (!user) return

  let newFileId: string | null = null
  let originalFileId: string | null = null
  let tempFilePaths: string[] = []

  try {
    const { fields, files } = await parseMultipartForm(req as unknown as IncomingMessage)

    const pdfFile = files.pdf?.[0]
    if (!pdfFile) {
      return res.status(400).json({ error: 'No se ha proporcionado un archivo PDF' })
    }
    tempFilePaths = Array.from(
      new Set(
        Object.values(files)
          .flat()
          .map((file) => file?.filepath)
          .filter((filePath): filePath is string => Boolean(filePath)),
      ),
    )

    const newsId = firstField(fields.news_id)
    if (!newsId) {
      return res.status(400).json({ error: 'Se requiere el ID de la noticia' })
    }

    const serviceClient = getServiceClient()

    const { data: existing, error: fetchError } = await serviceClient
      .from('noticias')
      .select('id, google_drive_file_id')
      .eq('id', newsId)
      .single()

    if (fetchError || !existing) {
      return res.status(404).json({ error: 'Noticia no encontrada' })
    }
    originalFileId = existing.google_drive_file_id

    const fileBuffer = fs.readFileSync(pdfFile.filepath)
    if (!isPdfBuffer(fileBuffer)) {
      return res.status(400).json({ error: 'El archivo debe ser un PDF válido' })
    }
    const pdfName = generatePdfFileName(pdfFile.originalFilename || 'noticia.pdf')
    const mimeType = 'application/pdf'

    const driveResult = await replacePdfOnDrive(
      existing.google_drive_file_id,
      fileBuffer,
      pdfName,
      mimeType,
    )
    newFileId = driveResult.fileId

    const { error: updateError } = await serviceClient
      .from('noticias')
      .update({
        google_drive_file_id: driveResult.fileId,
        google_drive_view_url: driveResult.viewUrl,
        google_drive_download_url: driveResult.downloadUrl,
        pdf_name: pdfName,
        pdf_mime_type: mimeType,
        pdf_size: pdfFile.size,
        updated_at: new Date().toISOString(),
      })
      .eq('id', newsId)

    if (updateError) {
      console.error('[replace-pdf] Supabase update error:', updateError.message)
      if (newFileId && newFileId !== originalFileId) {
        try {
          await deleteFileFromDrive(newFileId)
        } catch (cleanupErr) {
          console.error('[replace-pdf] Cleanup failed:', cleanupErr)
        }
      }
      return res.status(500).json({ error: 'Error al actualizar la noticia' })
    }

    return res.status(200).json({
      message: 'PDF reemplazado correctamente',
      pdfUrl: driveResult.viewUrl,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error interno del servidor'
    console.error('[replace-pdf] Unexpected error:', message)

    if (newFileId && newFileId !== originalFileId) {
      try {
        await deleteFileFromDrive(newFileId)
      } catch (cleanupErr) {
        console.error('[replace-pdf] Cleanup failed:', cleanupErr)
      }
    }

    return res.status(500).json({ error: 'Error al reemplazar el PDF. Inténtalo nuevamente.' })
  } finally {
    for (const filePath of tempFilePaths) {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
      } catch (cleanupErr) {
        console.error('[replace-pdf] Temp cleanup failed:', cleanupErr)
      }
    }
  }
}
