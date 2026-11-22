export type PeriodFilter = '24h' | '7d' | '30d' | 'all' | 'custom'

export interface DateRange {
  from: string | null
  to: string | null
}

export function getDateRange(
  period: PeriodFilter,
  customFrom?: string,
  customTo?: string,
  now: Date = new Date(),
): DateRange {
  switch (period) {
    case '24h':
      return { from: new Date(now.getTime() - 24 * 3600000).toISOString(), to: now.toISOString() }
    case '7d':
      return { from: new Date(now.getTime() - 7 * 86400000).toISOString(), to: now.toISOString() }
    case '30d':
      return { from: new Date(now.getTime() - 30 * 86400000).toISOString(), to: now.toISOString() }
    case 'custom':
      return { from: customFrom || null, to: customTo ? customTo + 'T23:59:59Z' : null }
    default:
      return { from: null, to: null }
  }
}

export function formatAuditDuration(seconds: number | null): string {
  if (!seconds) return '0m'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

export function formatAuditDate(iso: string): string {
  return new Date(iso).toLocaleString('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatExamTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
}
