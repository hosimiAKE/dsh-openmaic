import { promises as fs } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { unzipSync, strFromU8 } from 'fflate'
import { OpenMaicError, fail } from './errors.js'

/**
 * Reference material ingestion for the course studio.
 *
 * Everything happens inside the Host process: uploaded bytes are parsed locally
 * with pdfjs-dist / fflate and only extracted text is passed into the generation
 * prompt. Raw files and extracted text are never written to the profile store.
 */

export const REFERENCE_LIMITS = Object.freeze({
  maxFiles: 6,
  // Scanned textbooks can be large without containing much text. Allow big
  // local uploads while keeping the number of parsed pages and prompt text
  // bounded (see pdfPageRanges for focused reading of a PDF).
  maxFileBytes: 128 * 1024 * 1024,
  maxTotalBytes: 128 * 1024 * 1024,
  maxExtractedChars: 240000,
  maxPdfPages: 400,
  promptBudgetChars: 24000,
})

/** JSON request envelope budget for base64 reference uploads (RPC and Host agree). */
export function referenceRpcBodyLimit() {
  // Base64 expands raw bytes by 4/3; leave 4 MiB for JSON field names,
  // per-file padding and other small generation parameters.
  return Math.ceil(REFERENCE_LIMITS.maxTotalBytes / 3) * 4 + 4 * 1024 * 1024
}

export const REFERENCE_KINDS = Object.freeze(['pdf', 'docx', 'txt', 'md'])

export const KIND_LABEL = Object.freeze({ pdf: 'PDF', docx: 'DOCX', txt: 'TXT', md: 'Markdown' })

const MIME_BY_KIND = Object.freeze({
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
  md: 'text/markdown',
})

const KIND_BY_EXTENSION = new Map([
  ['pdf', 'pdf'],
  ['docx', 'docx'],
  ['txt', 'txt'],
  ['md', 'md'],
  ['markdown', 'md'],
])

let pdfModulePromise = null

function referenceError(code, message) {
  return new OpenMaicError(code, message, 400)
}

function extensionOf(name) {
  const match = /\.([a-z0-9]+)$/i.exec(name)
  return match ? match[1].toLowerCase() : ''
}

export function cleanReferenceName(value, fallback = '') {
  let name = String(value ?? '').replace(/^.*[\\/]/, '').replace(/[\u0000-\u001f\u007f]/g, '').trim()
  if (name.length > 180) {
    const ext = extensionOf(name)
    name = name.slice(0, 180 - (ext ? ext.length + 1 : 0)) + (ext ? `.${ext}` : '')
  }
  if (!name) name = String(fallback || '').trim()
  return name
}

export function detectReferenceKind(name) {
  return KIND_BY_EXTENSION.get(extensionOf(String(name ?? ''))) ?? null
}

export function describeReferenceError(error) {
  if (error instanceof OpenMaicError) return error.message
  return String(error?.message || error || '未知错误')
}

function approxBase64Bytes(value) {
  const clean = value.length - (value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0)
  return Math.floor((clean * 3) / 4)
}

/** Decode a browser FileReader payload (raw base64 or a data: URL) with a size cap. */
export function decodeReferenceBase64(value, label = '文件') {
  if (typeof value !== 'string' || !value.trim()) fail('INVALID_ARGS', `${label}的内容为空或不是 base64 数据。`)
  let raw = value.trim()
  const comma = raw.startsWith('data:') ? raw.indexOf(',') : -1
  if (comma >= 0) raw = raw.slice(comma + 1)
  raw = raw.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '')
  if (!raw || raw.length % 4 === 1 || !/^[A-Za-z0-9+/]*={0,2}$/.test(raw)) {
    fail('INVALID_ARGS', `${label}的内容不是有效的 base64 数据。`)
  }
  if (approxBase64Bytes(raw) > REFERENCE_LIMITS.maxFileBytes) {
    fail('REFERENCE_TOO_LARGE', `${label}超过单文件 ${Math.round(REFERENCE_LIMITS.maxFileBytes / 1024 / 1024)} MB 限制。`, 413)
  }
  const buffer = Buffer.from(raw, 'base64')
  if (!buffer.length) fail('INVALID_ARGS', `${label}的内容为空。`)
  if (buffer.length > REFERENCE_LIMITS.maxFileBytes) {
    fail('REFERENCE_TOO_LARGE', `${label}超过单文件 ${Math.round(REFERENCE_LIMITS.maxFileBytes / 1024 / 1024)} MB 限制。`, 413)
  }
  return buffer
}

function isCjkChar(char) {
  return /[\u2e80-\u9fff\uf900-\ufaff\u3000-\u303f\uff00-\uffef]/.test(char || '')
}

function cleanExtractedText(text) {
  return String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function capExtractedText(text, warnings) {
  if (text.length <= REFERENCE_LIMITS.maxExtractedChars) return text
  const limited = text.slice(0, REFERENCE_LIMITS.maxExtractedChars).trimEnd()
  warnings.push(`正文过长，仅保留前 ${REFERENCE_LIMITS.maxExtractedChars.toLocaleString('en-US')} 字用于课程设计。`)
  return limited
}

function looksBinary(text) {
  const sample = text.slice(0, 6000)
  let controls = 0
  for (const ch of sample) {
    const code = ch.codePointAt(0)
    if (code === 9 || code === 10 || code === 13) continue
    if (code < 32 || code === 127) controls += 1
  }
  return controls > Math.max(2, sample.length * 0.01)
}

function decodePlainText(buffer) {
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(buffer.subarray(2))
  }
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(buffer.subarray(2))
  }
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(buffer.subarray(3))
  }
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buffer)
  let best = utf8
  let bestBad = (utf8.match(/\uFFFD/g) || []).length
  if (bestBad > Math.max(1, utf8.length * 0.002)) {
    try {
      const gb = new TextDecoder('gb18030', { fatal: false }).decode(buffer)
      const gbBad = (gb.match(/\uFFFD/g) || []).length
      if (gbBad < bestBad) {
        best = gb
        bestBad = gbBad
      }
    } catch {
      // Node builds without the legacy CJK decoder simply stay on UTF-8.
    }
  }
  return best
}

function decodeXmlEntities(value) {
  return String(value ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function paragraphToWordText(block) {
  const styleMatch = /<w:pStyle\b[^>]*w:val="([^"]+)"/i.exec(block)
  const styleId = (styleMatch?.[1] || '').replace(/\s+/g, '').toLowerCase()
  const headingLevel = Number((/(?:heading|标题)([1-6])/.exec(styleId) || [])[1] || 0)
  const listPrefix = /<w:numPr\b/i.test(block) ? '- ' : ''
  const prefix = `${'#'.repeat(headingLevel)}${headingLevel ? ' ' : ''}${listPrefix}`
  const nodes = block.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>|<w:cr\b[^>]*\/>|<w:noBreakHyphen\b[^>]*\/>|<w:softHyphen\b[^>]*\/>/gi)
  let text = ''
  for (const match of nodes) {
    if (match[1] !== undefined) text += decodeXmlEntities(match[1])
    else if (/^<w:tab/i.test(match[0])) text += '\t'
    else if (/^<w:(?:br|cr)/i.test(match[0])) text += '\n'
    else if (/^<w:noBreakHyphen/i.test(match[0])) text += '-'
  }
  text = text.replace(/\u00a0/g, ' ').replace(/[ \t]+$/gm, '')
  return prefix + text
}

function parseWordXml(xml) {
  if (!xml) return ''
  let body = String(xml)
    .replace(/<w:(del|moveFrom)\b[\s\S]*?<\/w:\1>/gi, '')
    .replace(/<w:instrText\b[\s\S]*?<\/w:instrText>/gi, '')
  const paragraphs = []
  for (const match of body.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/gi)) {
    paragraphs.push(paragraphToWordText(match[1]))
  }
  return cleanExtractedText(paragraphs.join('\n'))
}

function extractDocx(buffer) {
  if (!(buffer[0] === 0x50 && buffer[1] === 0x4b)) {
    throw referenceError('REFERENCE_INVALID', '这个 DOCX 文件不是有效的 Office 文档（可能是旧版 .doc 或已加密）。')
  }
  const wanted = new Set(['word/document.xml', 'word/footnotes.xml', 'word/endnotes.xml'])
  let skippedLarge = false
  let entries
  try {
    entries = unzipSync(new Uint8Array(buffer), {
      filter(file) {
        if (!wanted.has(file.name)) return false
        if (file.originalSize > 24 * 1024 * 1024) {
          skippedLarge = true
          return false
        }
        return true
      },
    })
  } catch {
    throw referenceError('REFERENCE_INVALID', 'DOCX 压缩包损坏或格式不受支持，无法读取正文。')
  }
  if (!entries['word/document.xml']) {
    if (skippedLarge) throw referenceError('REFERENCE_TOO_LARGE', 'DOCX 正文解压后过大，无法读取。')
    throw referenceError('REFERENCE_INVALID', '这个 DOCX 缺少 word/document.xml，无法读取正文。')
  }
  const warnings = []
  const parts = []
  try {
    parts.push(parseWordXml(strFromU8(entries['word/document.xml'])))
    for (const key of ['word/footnotes.xml', 'word/endnotes.xml']) {
      if (entries[key]) {
        const extra = parseWordXml(strFromU8(entries[key]))
        if (extra) parts.push(extra)
      }
    }
  } catch (error) {
    if (error instanceof OpenMaicError) throw error
    throw referenceError('REFERENCE_INVALID', 'DOCX 正文的 XML 无法解析。')
  }
  let text = cleanExtractedText(parts.filter(Boolean).join('\n\n'))
  if (!text) throw referenceError('REFERENCE_EMPTY', 'DOCX 中没有可读取的正文文字。')
  text = capExtractedText(text, warnings)
  return { text, warnings }
}

async function loadPdfjs() {
  if (!pdfModulePromise) {
    pdfModulePromise = (async () => {
      const require = createRequire(import.meta.url)
      const root = path.dirname(require.resolve('pdfjs-dist/package.json'))
      const moduleUrl = pathToFileURL(path.join(root, 'legacy', 'build', 'pdf.mjs')).href
      // PDF.js logs optional-canvas polyfill warnings at import time. Text
      // extraction does not render pages, so keep those two messages out of the
      // DSH log without hiding real parsing errors.
      const originalLog = console.log
      console.log = (...args) => {
        if (typeof args[0] === 'string' && args[0].startsWith('Warning: Cannot polyfill')) return
        originalLog.apply(console, args)
      }
      let mod
      try {
        mod = await import(moduleUrl)
      } finally {
        console.log = originalLog
      }
      return { mod, root }
    })()
  }
  return await pdfModulePromise
}

function buildPdfPageText(items) {
  const lines = []
  let line = ''
  let lastY = null
  let lastEndX = null
  const flush = () => {
    const ready = line.replace(/\s+$/g, '').trim()
    if (ready) lines.push(ready)
    line = ''
    lastY = null
    lastEndX = null
  }
  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const str = typeof item.str === 'string' ? item.str : ''
    if (!str) {
      if (item.hasEOL) flush()
      continue
    }
    const transform = Array.isArray(item.transform) ? item.transform : []
    const x = Number(transform[4]) || 0
    const y = Number(transform[5]) || 0
    const height = Math.abs(Number(item.height) || Number(transform[3]) || 10)
    if (lastY !== null && Math.abs(y - lastY) > Math.max(2, height * 0.48)) flush()
    if (line && lastEndX !== null && x - lastEndX > Math.max(0.8, height * 0.2)) {
      const prev = line[line.length - 1]
      const next = str[0]
      if (prev && next && !/\s/.test(prev) && !isCjkChar(prev) && !isCjkChar(next)) line += ' '
    }
    line += str
    lastY = y
    lastEndX = x + (Number(item.width) || 0)
    if (item.hasEOL) flush()
  }
  flush()
  return lines.join('\n')
}

/** Parse physical PDF page numbers such as "17-27, 101-125". */
export function parsePdfPageRanges(value, pageCount = null) {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') {
    fail('INVALID_ARGS', 'pdfPageRanges 必须是页码范围字符串，例如 17-27,101-125。')
  }
  const raw = value.trim()
  if (!raw) return null
  if (raw.length > 2000) fail('INVALID_ARGS', 'pdfPageRanges 过长，请只列出需要精读的页码范围。')
  const normalized = raw
    .replace(/[，、；;]/g, ',')
    .replace(/[–—~～]/g, '-')
    .replace(/至|到/g, '-')
    .replace(/\s+/g, '')
  const parts = normalized.split(',').filter(Boolean)
  if (!parts.length) fail('INVALID_ARGS', 'pdfPageRanges 中没有有效的 PDF 页码。')
  const intervals = []
  for (const token of parts) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(token)
    if (!match) {
      fail('INVALID_ARGS', `pdfPageRanges 中的「${token.slice(0, 40)}」格式无效。请使用如 17-27,101-125 的物理页码。`)
    }
    const start = Number(match[1])
    const end = Number(match[2] ?? match[1])
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < start) {
      fail('INVALID_ARGS', `pdfPageRanges 中的「${token.slice(0, 40)}」不是有效页码范围。`)
    }
    intervals.push([start, end])
  }
  intervals.sort((a, b) => a[0] - b[0])
  const merged = []
  for (const [start, end] of intervals) {
    const last = merged[merged.length - 1]
    if (last && start <= last[1] + 1) last[1] = Math.max(last[1], end)
    else merged.push([start, end])
  }
  let total = 0
  for (const [start, end] of merged) {
    if (Number.isInteger(pageCount) && end > pageCount) {
      fail('INVALID_ARGS', `PDF 页码范围 ${start}-${end} 超出该文件的 ${pageCount} 页。`)
    }
    total += end - start + 1
  }
  if (total > REFERENCE_LIMITS.maxPdfPages) {
    fail('INVALID_ARGS', `一次最多选择 ${REFERENCE_LIMITS.maxPdfPages} 个 PDF 页面。`)
  }
  const ranges = merged.map(([start, end]) => (start === end ? String(start) : `${start}-${end}`))
  const pages = []
  for (const [start, end] of merged) {
    for (let pageNo = start; pageNo <= end; pageNo += 1) pages.push(pageNo)
  }
  return { ranges, label: ranges.join(','), pages, pageCount: pages.length }
}

async function extractPdf(buffer, { pageRanges } = {}) {
  const head = buffer.subarray(0, Math.min(1024, buffer.length)).toString('latin1')
  if (!head.includes('%PDF-')) {
    throw referenceError('REFERENCE_INVALID', '这个 PDF 文件缺少 PDF 文件头，可能已损坏或扩展名不正确。')
  }
  let pdfjs
  try {
    pdfjs = await loadPdfjs()
  } catch {
    throw referenceError('REFERENCE_PARSER_UNAVAILABLE', 'PDF 解析组件未能加载，请重新安装插件依赖后再试。')
  }
  let doc
  try {
    const task = pdfjs.mod.getDocument({
      data: new Uint8Array(buffer),
      cMapUrl: path.join(pdfjs.root, 'cmaps') + path.sep,
      cMapPacked: true,
      standardFontDataUrl: path.join(pdfjs.root, 'standard_fonts') + path.sep,
      disableFontFace: true,
      useSystemFonts: true,
      isEvalSupported: false,
      verbosity: 0,
    })
    doc = await task.promise
    const warnings = []
    const selected = parsePdfPageRanges(pageRanges, doc.numPages)
    let pageNumbers
    if (selected) {
      pageNumbers = selected.pages
    } else {
      const pageCount = Math.min(doc.numPages, REFERENCE_LIMITS.maxPdfPages)
      pageNumbers = Array.from({ length: pageCount }, (_, index) => index + 1)
      if (doc.numPages > pageCount) warnings.push(`PDF 共 ${doc.numPages} 页，仅读取前 ${pageCount} 页。`)
    }
    const pages = []
    let totalChars = 0
    let readPages = 0
    let emptySelected = 0
    let stoppedEarly = false
    for (let index = 0; index < pageNumbers.length; index += 1) {
      const pageNo = pageNumbers[index]
      const page = await doc.getPage(pageNo)
      const content = await page.getTextContent()
      const text = buildPdfPageText(content.items)
      if (text) {
        pages.push(selected ? `[PDF 第 ${pageNo} 页]\n${text}` : text)
        totalChars += text.length
        readPages += 1
      } else if (selected) {
        emptySelected += 1
      }
      page.cleanup()
      if (totalChars >= REFERENCE_LIMITS.maxExtractedChars) {
        stoppedEarly = index < pageNumbers.length - 1
        break
      }
    }
    if (selected) {
      if (!readPages) {
        throw referenceError('REFERENCE_UNREADABLE', `所选 PDF 页码（${selected.label}）中没有可提取的文字（可能是扫描件或图片 PDF）。本版本不做 OCR，请先做 OCR 或上传可复制文字的 PDF。`)
      }
      warnings.push(`已按所选物理页读取 ${readPages} 页（${selected.label}），PDF 共 ${doc.numPages} 页；未选页面未提取正文，也不发送给模型。`)
      if (emptySelected) warnings.push(`所选页码中有 ${emptySelected} 页没有可提取文字，已跳过。`)
      if (stoppedEarly) warnings.push(`所选页面的正文读取中途达到长度上限。`)
    } else if (!selected && readPages && stoppedEarly) {
      warnings.push(`PDF 共 ${doc.numPages} 页，读取中途达到正文长度上限。`)
    }
    let text = cleanExtractedText(pages.join('\n\n'))
    if (!text) {
      throw referenceError('REFERENCE_UNREADABLE', '这份 PDF 没有可提取的文字（可能是扫描件或图片 PDF）。本版本不做 OCR，请先做 OCR 或上传可复制文字的 PDF。')
    }
    text = capExtractedText(text, warnings)
    const pageSelection = selected
      ? { ranges: selected.label, requestedPages: selected.pageCount, readPages, totalPages: doc.numPages }
      : undefined
    return {
      text,
      warnings,
      pages: doc.numPages,
      ...(pageSelection ? { pageSelection } : {}),
    }
  } catch (error) {
    if (error instanceof OpenMaicError) throw error
    const name = String(error?.name || '')
    if (name === 'PasswordException') throw referenceError('REFERENCE_PASSWORD', '这份 PDF 已加密，请先解除密码保护后再上传。')
    if (name === 'InvalidPDFException') throw referenceError('REFERENCE_INVALID', 'PDF 文件损坏或格式不受支持，无法读取。')
    throw referenceError('REFERENCE_UNREADABLE', 'PDF 解析失败，文件可能损坏或使用了不支持的编码。')
  } finally {
    if (doc) {
      try { await doc.destroy() } catch { /* best effort */ }
    }
  }
}

function extractPlain(buffer, kind) {
  const decoded = decodePlainText(buffer)
  if (looksBinary(decoded)) throw referenceError('REFERENCE_INVALID', '文件看起来不是可读文本，请确认扩展名（.txt / .md）与实际内容一致。')
  let text = cleanExtractedText(decoded)
  if (!text) throw referenceError('REFERENCE_EMPTY', '文件里没有可读取的文字。')
  const warnings = []
  text = capExtractedText(text, warnings)
  if (kind === 'md') {
    const meaningful = text.replace(/[#>*_`~\-[\]()!|:]/g, '').trim()
    if (!meaningful) throw referenceError('REFERENCE_EMPTY', 'Markdown 文件中没有可读取的正文。')
  }
  return { text, warnings }
}

/**
 * Extract readable text from one in-memory reference. Throws OpenMaicError with
 * an actionable message so the UI can tell the user exactly which file failed.
 */
export async function extractReferenceBuffer({ name, buffer, pageRanges }) {
  const cleanName = cleanReferenceName(name)
  if (!cleanName) fail('INVALID_ARGS', '参考文件缺少文件名。')
  const kind = detectReferenceKind(cleanName)
  if (!kind) {
    fail('UNSUPPORTED_REFERENCE_TYPE', `暂不支持「${cleanName}」的文件类型。请添加 PDF、DOCX、TXT 或 MD 文件。`)
  }
  if (!buffer || !buffer.length) fail('REFERENCE_EMPTY', `「${cleanName}」是空文件。`)
  if (buffer.length > REFERENCE_LIMITS.maxFileBytes) {
    fail('REFERENCE_TOO_LARGE', `「${cleanName}」超过单文件 ${Math.round(REFERENCE_LIMITS.maxFileBytes / 1024 / 1024)} MB 限制。`, 413)
  }
  let extracted
  try {
    if (kind === 'pdf') extracted = await extractPdf(buffer, { pageRanges })
    else if (kind === 'docx') extracted = extractDocx(buffer)
    else extracted = extractPlain(buffer, kind)
  } catch (error) {
    if (error instanceof OpenMaicError) {
      if (error.message.startsWith(`「${cleanName}」`) || error.message.startsWith('暂不支持')) throw error
      throw new OpenMaicError(error.code, `「${cleanName}」：${error.message}`, error.status)
    }
    throw new OpenMaicError('REFERENCE_UNREADABLE', `「${cleanName}」读取失败：${describeReferenceError(error)}`, 400)
  }
  const text = extracted.text
  return {
    name: cleanName,
    kind,
    mimeType: MIME_BY_KIND[kind],
    bytes: buffer.length,
    characters: text.length,
    ...(extracted.pages ? { pages: extracted.pages } : {}),
    ...(extracted.pageSelection ? { pageSelection: extracted.pageSelection } : {}),
    ...(extracted.warnings?.length ? { warnings: extracted.warnings } : {}),
    text,
  }
}

function referencePathError(name, message, code = 'INVALID_ARGS') {
  return new OpenMaicError(code, `参考文件「${name}」${message}`, code === 'REFERENCE_TOO_LARGE' ? 413 : 400)
}

/**
 * Read uploaded base64 files and (only for the native Agent tool) local file paths.
 * Returns extracted text for generation; callers must not persist `.text`.
 */
export async function prepareReferenceInputs({ files = [], paths = [], allowPaths = false, pdfPageRanges } = {}) {
  if (files !== undefined && !Array.isArray(files)) fail('INVALID_ARGS', 'referenceFiles 必须是数组。')
  if (paths !== undefined && !Array.isArray(paths)) fail('INVALID_ARGS', 'referencePaths 必须是数组。')
  const uploads = Array.isArray(files) ? files : []
  const localPaths = Array.isArray(paths) ? paths : []
  if (localPaths.length && !allowPaths) fail('INVALID_ARGS', 'referencePaths 只能通过原生 openmaic 工具使用。')
  const count = uploads.length + localPaths.length
  if (count > REFERENCE_LIMITS.maxFiles) fail('REFERENCE_TOO_MANY', `最多添加 ${REFERENCE_LIMITS.maxFiles} 份参考资料。`)
  if (!count) return []
  if (pdfPageRanges !== undefined && pdfPageRanges !== null && typeof pdfPageRanges !== 'string') {
    fail('INVALID_ARGS', 'pdfPageRanges 必须是页码范围字符串，例如 17-27,101-125。')
  }
  const pageRanges = typeof pdfPageRanges === 'string' && pdfPageRanges.trim() ? pdfPageRanges.trim() : undefined
  if (pageRanges) parsePdfPageRanges(pageRanges)

  const docs = []
  let totalBytes = 0
  for (const item of uploads) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) fail('INVALID_ARGS', 'referenceFiles 的每一项都必须是文件对象。')
    const name = cleanReferenceName(item.name)
    if (!name) fail('INVALID_ARGS', '上传的参考文件缺少文件名。')
    const buffer = decodeReferenceBase64(item.dataBase64, `「${name}」`)
    totalBytes += buffer.length
    if (totalBytes > REFERENCE_LIMITS.maxTotalBytes) {
      fail('REFERENCE_TOO_LARGE', `参考资料总量超过 ${Math.round(REFERENCE_LIMITS.maxTotalBytes / 1024 / 1024)} MB 限制。`, 413)
    }
    docs.push(await extractReferenceBuffer({ name, buffer, pageRanges }))
  }
  for (const rawPath of localPaths) {
    if (typeof rawPath !== 'string' || !rawPath.trim()) fail('INVALID_ARGS', 'referencePaths 只能包含非空的文件路径字符串。')
    const resolved = path.resolve(rawPath.trim())
    const name = cleanReferenceName(path.basename(resolved))
    if (!detectReferenceKind(name)) {
      fail('UNSUPPORTED_REFERENCE_TYPE', `暂不支持「${name}」的文件类型。请使用 PDF、DOCX、TXT 或 MD 文件。`)
    }
    let stat
    try {
      stat = await fs.stat(resolved)
    } catch {
      throw referencePathError(name, '不存在或无法访问。', 'REFERENCE_NOT_FOUND')
    }
    if (!stat.isFile()) throw referencePathError(name, '不是普通文件。')
    if (stat.size > REFERENCE_LIMITS.maxFileBytes) {
      throw referencePathError(name, `超过单文件 ${Math.round(REFERENCE_LIMITS.maxFileBytes / 1024 / 1024)} MB 限制。`, 'REFERENCE_TOO_LARGE')
    }
    totalBytes += stat.size
    if (totalBytes > REFERENCE_LIMITS.maxTotalBytes) {
      fail('REFERENCE_TOO_LARGE', `参考资料总量超过 ${Math.round(REFERENCE_LIMITS.maxTotalBytes / 1024 / 1024)} MB 限制。`, 413)
    }
    let buffer
    try {
      buffer = await fs.readFile(resolved)
    } catch {
      throw referencePathError(name, '无法读取，请检查文件权限。', 'REFERENCE_UNREADABLE')
    }
    docs.push(await extractReferenceBuffer({ name, buffer, pageRanges }))
  }
  return docs
}

function selectCoverageExcerpt(text, budget) {
  const source = String(text ?? '')
  if (!budget || budget < 40) return { excerpt: source.slice(0, Math.max(0, budget)), truncated: source.length > Math.max(0, budget) }
  if (source.length <= budget) return { excerpt: source, truncated: false }
  const marker = '\n……（节选）……\n'
  const windowCount = Math.max(2, Math.min(7, Math.floor(budget / 1600)))
  const usable = budget - marker.length * (windowCount - 1)
  const windowSize = Math.max(120, Math.floor(usable / windowCount))
  const chunks = []
  let previousEnd = -1
  for (let index = 0; index < windowCount; index += 1) {
    const ideal = Math.round(((source.length - windowSize) * index) / Math.max(1, windowCount - 1))
    let start = Math.max(0, Math.min(source.length - windowSize, ideal))
    if (index > 0) {
      const lineStart = source.indexOf('\n', start)
      if (lineStart >= 0 && lineStart - start < 400) start = lineStart + 1
    }
    let end = Math.min(source.length, start + windowSize)
    if (index === windowCount - 1) end = source.length
    else {
      const lineEnd = source.lastIndexOf('\n', end)
      if (lineEnd > start + windowSize * 0.6) end = lineEnd
    }
    if (start <= previousEnd) continue
    let chunk = source.slice(start, end).trim()
    if (!chunk) continue
    chunks.push(chunk)
    previousEnd = end
  }
  let excerpt = chunks.join(marker)
  if (excerpt.length > budget) excerpt = excerpt.slice(0, budget).trimEnd()
  return { excerpt, truncated: true }
}

/**
 * Build a bounded, traceable prompt block for extracted reference documents.
 * Long material is sampled evenly across the whole document rather than taking
 * only the opening; the UI and generation metadata expose how much was used.
 */
export function buildReferenceContext(docs = [], { budget = REFERENCE_LIMITS.promptBudgetChars } = {}) {
  const empty = { text: '', references: [], totalCharacters: 0, includedCharacters: 0, truncated: false, warnings: [] }
  if (!Array.isArray(docs) || !docs.length) return empty
  const totalCharacters = docs.reduce((sum, doc) => sum + (doc.characters || 0), 0)
  const boundedBudget = Math.max(300, Math.min(Number(budget) || REFERENCE_LIMITS.promptBudgetChars, 60000))
  const base = Math.max(200, Math.min(900, Math.floor(boundedBudget / docs.length)))
  let remaining = Math.max(0, boundedBudget - base * docs.length)
  const extra = docs.map((doc) => Math.floor(remaining * ((doc.characters || 0) / Math.max(1, totalCharacters))))
  let leftover = remaining - extra.reduce((a, b) => a + b, 0)
  const references = []
  const blocks = []
  const warnings = []
  let includedCharacters = 0
  let truncated = false
  for (const [index, doc] of docs.entries()) {
    let allocation = base + extra[index]
    if (leftover > 0) {
      allocation += 1
      leftover -= 1
    }
    const { excerpt, truncated: didTrim } = selectCoverageExcerpt(doc.text || '', allocation)
    if (didTrim) truncated = true
    includedCharacters += excerpt.length
    const meta = {
      name: doc.name,
      kind: doc.kind,
      bytes: doc.bytes,
      characters: doc.characters,
      ...(doc.pages ? { pages: doc.pages } : {}),
      ...(doc.pageSelection ? { pageSelection: { ...doc.pageSelection } } : {}),
      includedCharacters: excerpt.length,
      truncated: didTrim,
      ...(doc.warnings?.length ? { warnings: [...doc.warnings] } : {}),
    }
    references.push(meta)
    const pages = doc.pages ? `｜${doc.pages} 页` : ''
    const focused = doc.pageSelection ? `｜精读 PDF 物理页 ${doc.pageSelection.ranges}` : ''
    blocks.push(`[资料 ${index + 1}｜${doc.name}｜${KIND_LABEL[doc.kind] || doc.kind}${pages}${focused}｜正文 ${doc.characters} 字${didTrim ? '｜以下为均匀节选' : ''}]\n<<<\n${excerpt}\n>>>`)
  }
  if (truncated) {
    warnings.push(`参考正文共 ${totalCharacters.toLocaleString('en-US')} 字，本次生成使用 ${includedCharacters.toLocaleString('en-US')} 字均匀节选，以免超出模型上下文。`)
  }
  return {
    text: blocks.join('\n\n'),
    references,
    totalCharacters,
    includedCharacters,
    truncated,
    warnings,
  }
}

/** Derive a usable topic when the learner uploads material but leaves the topic blank. */
/** Total extracted characters across reference documents (used by tests and planning helpers). */
export function countReferenceMaterial(...docs) {
  return docs.flat().reduce((sum, doc) => sum + (Number(doc?.characters) || 0), 0)
}

export function suggestTopicFromDocs(docs = [], sourceText = '') {
  for (const doc of docs) {
    let stem = String(doc.name || '').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim()
    if (stem.length >= 2) return stem.slice(0, 80)
    const heading = String(doc.text || '').split(/\r?\n/).map((line) => line.replace(/^#+\s*/, '').trim()).find(Boolean)
    if (heading && heading.length >= 2) return heading.slice(0, 80)
  }
  const pasted = String(sourceText || '').split(/\r?\n/).map((line) => line.replace(/^#+\s*/, '').trim()).find(Boolean)
  return pasted ? pasted.slice(0, 80) : ''
}

export { MIME_BY_KIND }
