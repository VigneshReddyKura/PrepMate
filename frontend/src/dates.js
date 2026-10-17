// Legacy Supabase timestamp columns return UTC values without an offset.
// Explicit offsets must be preserved; never let a browser interpret legacy UTC as local time.
export function parseSavedTimestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}/.test(value)) return null
  const iso = value.trim().replace(' ', 'T')
  const zoned = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : `${iso}Z`
  const date = new Date(zoned)
  return Number.isNaN(date.getTime()) ? null : date
}

export const displayTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone

export function formatSavedDateTime(value, timeZone = displayTimeZone) {
  const saved = parseSavedTimestamp(value)
  if (!saved) return null
  const date = saved.toLocaleDateString('en-IN', { timeZone, day: 'numeric', month: 'short', year: 'numeric' })
  const time = saved.toLocaleTimeString('en-IN', { timeZone, hour: 'numeric', minute: '2-digit', hour12: true })
  return `${date} · ${time}`
}
