import formidable from 'formidable'
import type { IncomingMessage } from 'http'
import { getMaxPdfSizeBytes } from './google-drive'

export interface ParsedPdfForm {
  fields: formidable.Fields
  files: formidable.Files
}

export function parseMultipartForm(req: IncomingMessage): Promise<ParsedPdfForm> {
  return new Promise((resolve, reject) => {
    const form = formidable({
      maxFileSize: getMaxPdfSizeBytes(),
      maxFiles: 1,
      minFileSize: 1,
      maxFields: 10,
      maxFieldsSize: 1024 * 1024,
      allowEmptyFiles: false,
      filter: ({ mimetype }) => mimetype === 'application/pdf',
    })

    form.parse(req, (err, fields, files) => {
      if (err) reject(err)
      else resolve({ fields, files })
    })
  })
}

export function isPdfBuffer(buffer: Buffer): boolean {
  return buffer.subarray(0, 5).toString('latin1') === '%PDF-'
}

export function firstField(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}
