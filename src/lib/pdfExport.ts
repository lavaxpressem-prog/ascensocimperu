const PAGE_WIDTH = 595
const PAGE_HEIGHT = 842
const LINES_PER_PAGE = 58
const LEFT = 44
const TOP = 800
const LEADING = 12

function latin1Bytes(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i += 1) {
    bytes[i] = text.charCodeAt(i) & 0xff
  }
  return bytes
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const result = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    result.set(part, offset)
    offset += part.length
  }
  return result
}

function stripControlChars(value: string): string {
  let result = ''
  for (const char of value) {
    result += char.charCodeAt(0) < 32 ? ' ' : char
  }
  return result
}

function escapePdfText(value: string): string {
  return stripControlChars(value)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\xff]/g, '?')
}

function contentStream(lines: string[]): Uint8Array {
  const body = lines
    .map((line) => `(${escapePdfText(line.slice(0, 110))}) Tj\nT*`)
    .join('')
  const text = `BT\n/F1 9 Tf\n${LEADING} TL\n${LEFT} ${TOP} Td\n${body}ET\n`
  return latin1Bytes(text)
}

export function createSimplePdf(lines: string[]): Blob {
  const pages: string[][] = []
  for (let i = 0; i < lines.length; i += LINES_PER_PAGE) {
    pages.push(lines.slice(i, i + LINES_PER_PAGE))
  }
  if (pages.length === 0) pages.push([''])

  const objects: Uint8Array[] = []
  const pushObject = (text: string) => objects.push(latin1Bytes(text))

  const kids = pages.map((_, i) => `${4 + i} 0 R`).join(' ')
  pushObject(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`)
  pushObject(`2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>\nendobj\n`)
  pushObject(`3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n`)

  pages.forEach((_, i) => {
    const pageObject = 4 + i
    const contentObject = 4 + pages.length + i
    pushObject(
      `${pageObject} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R ` +
        `/MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
        `/Resources << /Font << /F1 3 0 R >> >> ` +
        `/Contents ${contentObject} 0 R >>\nendobj\n`,
    )
  })

  pages.forEach((pageLines, i) => {
    const contentObject = 4 + pages.length + i
    const stream = contentStream(pageLines)
    const header = latin1Bytes(`${contentObject} 0 obj\n<< /Length ${stream.length} >>\nstream\n`)
    const footer = latin1Bytes('\nendstream\nendobj\n')
    objects.push(concatBytes([header, stream, footer]))
  })

  const pdfHeader = latin1Bytes('%PDF-1.4\n')
  const chunks: Uint8Array[] = [pdfHeader]
  const offsets: number[] = [0]
  let offset = pdfHeader.length

  for (const object of objects) {
    offsets.push(offset)
    chunks.push(object)
    offset += object.length
  }

  const xrefOffset = offset
  let xref = `xref\n0 ${offsets.length}\n0000000000 65535 f \r\n`
  for (let i = 1; i < offsets.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \r\n`
  }
  xref += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  chunks.push(latin1Bytes(xref))

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' })
}
