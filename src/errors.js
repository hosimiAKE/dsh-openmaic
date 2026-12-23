export class OpenMaicError extends Error {
  constructor(code, message, status) {
    super(message)
    this.name = 'OpenMaicError'
    this.code = code
    this.status = status ?? ({ INVALID_ARGS: 400, NOT_FOUND: 404, MODEL_UNAVAILABLE: 503 }[code] ?? 500)
  }
}

export function fail(code, message, status) {
  throw new OpenMaicError(code, message, status)
}

export function requireString(value, name, { min = 1, max = 10000 } = {}) {
  if (typeof value !== 'string') fail('INVALID_ARGS', `参数 ${name} 必须是字符串。`)
  const text = value.trim()
  if (text.length < min) fail('INVALID_ARGS', `参数 ${name} 不能为空。`)
  if (text.length > max) fail('INVALID_ARGS', `参数 ${name} 过长（最多 ${max} 个字符）。`)
  return text
}

export function requireOneOf(value, name, allowed, fallback) {
  if (value === undefined || value === null || value === '') {
    if (fallback !== undefined) return fallback
    fail('INVALID_ARGS', `参数 ${name} 必须是以下值之一：${allowed.join('、')}。`)
  }
  if (!allowed.includes(value)) {
    fail('INVALID_ARGS', `参数 ${name} 必须是以下值之一：${allowed.join('、')}。`)
  }
  return value
}
