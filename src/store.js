import { promises as fs, mkdirSync, readFileSync, renameSync } from 'node:fs'
import path from 'node:path'
import { nowIso } from './utils.js'

export const SCHEMA_VERSION = 1

export function emptyData() {
  const now = nowIso()
  return {
    schemaVersion: SCHEMA_VERSION,
    meta: {
      createdAt: now,
      updatedAt: now,
      lastActiveCourseId: null,
    },
    courses: {},
    progress: {},
    attempts: {},
    evaluations: {},
    tutorThreads: {},
    feedback: {},
  }
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function mergeData(raw) {
  const base = emptyData()
  if (!isPlainObject(raw)) return base
  const schemaVersion = Number.isInteger(raw.schemaVersion) ? raw.schemaVersion : 1
  if (schemaVersion > SCHEMA_VERSION) {
    throw new Error(`OpenMAIC 数据版本 ${schemaVersion} 高于当前插件支持的版本 ${SCHEMA_VERSION}。`)
  }
  const merged = {
    ...base,
    ...raw,
    schemaVersion: SCHEMA_VERSION,
    meta: { ...base.meta, ...(isPlainObject(raw.meta) ? raw.meta : {}) },
    courses: isPlainObject(raw.courses) ? raw.courses : {},
    progress: isPlainObject(raw.progress) ? raw.progress : {},
    attempts: isPlainObject(raw.attempts) ? raw.attempts : {},
    evaluations: isPlainObject(raw.evaluations) ? raw.evaluations : {},
    tutorThreads: isPlainObject(raw.tutorThreads) ? raw.tutorThreads : {},
    feedback: isPlainObject(raw.feedback) ? raw.feedback : {},
  }
  return merged
}

/**
 * Small durable JSON store for plugin-owned course data.
 * All writes are serialized and committed with a temp-file rename.
 */
export class JsonStore {
  constructor(filePath, { logger } = {}) {
    this.filePath = filePath
    this.logger = logger
    this.data = null
    this.queue = Promise.resolve()
    this.closed = false
  }

  initSync() {
    mkdirSync(path.dirname(this.filePath), { recursive: true })
    let raw = null
    try {
      raw = JSON.parse(readFileSync(this.filePath, 'utf8'))
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        const backup = `${this.filePath}.corrupt-${Date.now()}`
        try {
          renameSync(this.filePath, backup)
          this.logger?.warn?.(`[openmaic] 数据文件无法解析，已备份到 ${backup}，将以空数据启动。`)
        } catch {
          this.logger?.warn?.('[openmaic] 数据文件无法解析，且备份失败。')
        }
      }
    }
    this.data = mergeData(raw)
    return this.data
  }

  async init() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true })
    let raw = null
    try {
      raw = JSON.parse(await fs.readFile(this.filePath, 'utf8'))
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        const backup = `${this.filePath}.corrupt-${Date.now()}`
        try {
          await fs.rename(this.filePath, backup)
          this.logger?.warn?.(`[openmaic] 数据文件无法解析，已备份到 ${backup}，将以空数据启动。`)
        } catch {
          this.logger?.warn?.('[openmaic] 数据文件无法解析，且备份失败。')
        }
      }
    }
    this.data = mergeData(raw)
    return this.data
  }

  async read(fn) {
    await this.queue
    return fn(this.data)
  }

  async mutate(fn) {
    const run = this.queue.then(async () => {
      if (this.closed) throw new Error('OpenMAIC 数据存储已关闭。')
      const snapshot = structuredClone(this.data)
      let result
      try {
        result = await fn(this.data)
        this.data.meta.updatedAt = nowIso()
        await this.#save()
        return result
      } catch (error) {
        // Keep memory and disk consistent when a mutation or its commit fails.
        this.data = snapshot
        throw error
      }
    })
    this.queue = run.then(
      () => undefined,
      () => undefined
    )
    return run
  }

  async #save() {
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`
    const payload = `${JSON.stringify(this.data, null, 2)}\n`
    await fs.mkdir(path.dirname(this.filePath), { recursive: true })
    await fs.writeFile(tmp, payload, 'utf8')
    await fs.rename(tmp, this.filePath)
  }

  async flush() {
    await this.queue
  }

  async close() {
    await this.queue
    this.closed = true
  }
}

export function resolveDataFile(config = {}) {
  if (typeof config.dataFile === 'string' && config.dataFile.trim()) {
    return path.resolve(config.dataFile.trim())
  }
  if (typeof config.dataDir === 'string' && config.dataDir.trim()) {
    return path.join(path.resolve(config.dataDir.trim()), 'data.json')
  }
  const home = process.env.DSH_HOME || path.join(process.env.USERPROFILE || process.env.HOME || process.cwd(), '.dsh')
  return path.join(home, 'openmaic', 'data.json')
}
