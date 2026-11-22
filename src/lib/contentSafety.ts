export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.toString()
  } catch {
    return null
  }
}

export function normalizePeruPhone(value: string): string | null {
  const digits = value.replace(/\D/g, '')
  const local = digits.length === 11 && digits.startsWith('51') ? digits.slice(2) : digits
  return /^\d{9}$/.test(local) ? local : null
}

export function buildWhatsAppUrl(value: string, message?: string): string | null {
  const phone = normalizePeruPhone(value)
  if (!phone) return null
  const url = new URL(`https://wa.me/51${phone}`)
  if (message?.trim()) url.searchParams.set('text', message.trim())
  return url.toString()
}
