import { randomUUID } from 'node:crypto'

export function nowIso() {
  return new Date().toISOString()
}

export function newId(prefix) {
  return `${prefix}_${randomUUID().replaceAll('-', '').slice(0, 12)}`
}

export function text(value, fallback = '', max = 100000) {
  if (typeof value === 'string') return value.trim().slice(0, max)
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return fallback
}

export function optionalText(value, max = 100000) {
  const out = text(value, '', max)
  return out === '' ? undefined : out
}

export function toArray(value) {
  if (Array.isArray(value)) return value
  if (value === undefined || value === null) return []
  return [value]
}

export function stringList(value, { maxItems = 40, maxLength = 1000 } = {}) {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/\r?\n/) : []
  const out = []
  const seen = new Set()
  for (const item of raw) {
    const s = text(typeof item === 'string' ? item : item?.text ?? item?.title ?? '', '', maxLength)
      .replace(/^[-*•\d.、\s]+/, '')
      .trim()
    if (!s || seen.has(s)) continue
    seen.add(s)
    out.push(s)
    if (out.length >= maxItems) break
  }
  return out
}

export function clampNumber(value, min, max, fallback = min) {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

export function round(value, digits = 1) {
  const factor = 10 ** digits
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor
}

export function uniqueBy(array, keyFn) {
  const seen = new Set()
  const out = []
  for (const item of array) {
    const key = keyFn(item)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }
  return out
}

export function truncate(value, max = 4000) {
  const s = String(value ?? '')
  if (s.length <= max) return s
  return `${s.slice(0, Math.max(0, max - 1))}…`
}

export function isAbortError(error) {
  return error?.name === 'AbortError' || error?.code === 'ABORT_ERR' || error?.code === 'TOOL_ABORTED'
}

export function abortError(message = '操作已取消。') {
  const error = new Error(message)
  error.name = 'AbortError'
  return error
}
