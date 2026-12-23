import { abortError, isAbortError, text, truncate } from './utils.js'

/**
 * Thin bridge over DSH's own `llm` service. It never reads or stores API keys:
 * generation, grading and tutoring use the same provider route as the user's
 * current DSH default model (unless the plugin config overrides it).
 */
export class AiBridge {
  constructor(ctx, config = {}, logger = null) {
    this.ctx = ctx
    this.config = config
    this.logger = logger
  }

  get service() {
    try {
      return this.ctx.get('llm')
    } catch {
      return undefined
    }
  }

  resolveRoute() {
    const cfgProvider = typeof this.config.provider === 'string' && this.config.provider.trim() ? this.config.provider.trim() : null
    const cfgModel = typeof this.config.model === 'string' && this.config.model.trim() ? this.config.model.trim() : null
    if (cfgProvider && cfgModel) return { provider: cfgProvider, model: cfgModel, source: 'config' }
    if (cfgProvider || cfgModel) return null // an incomplete override must not silently select another route
    try {
      const selection = this.ctx.get('agentDefaultModel')?.currentSelection?.()
      if (selection && typeof selection.provider === 'string' && typeof selection.model === 'string') {
        return { provider: selection.provider, model: selection.model, source: 'agent-default-model' }
      }
    } catch {
      // fall through to unavailable
    }
    return null
  }

  modelInfo() {
    const route = this.resolveRoute()
    const service = this.service
    const available = !!(route && service && typeof service.stream === 'function')
    const configured = !!(this.config.provider && this.config.model)
    return {
      available,
      provider: route?.provider ?? null,
      model: route?.model ?? null,
      configured,
      label: route ? `${route.provider} · ${route.model}` : '未配置可用模型',
    }
  }

  async #effortFor(route, explicit) {
    if (typeof explicit === 'string' && explicit.trim()) return explicit.trim()
    if (typeof this.config.reasoningEffort === 'string' && this.config.reasoningEffort.trim()) {
      return this.config.reasoningEffort.trim()
    }
    try {
      const info = await this.service?.resolveModelInfo?.(route.provider, route.model)
      const efforts = info?.reasoning?.efforts
      if (Array.isArray(efforts) && efforts.length > 0 && typeof efforts[0]?.id === 'string') {
        // Auxiliary classroom calls should not spend the whole budget deliberating.
        return efforts[0].id
      }
    } catch {
      // model metadata is advisory; omit the effort and let the adapter decide
    }
    return undefined
  }

  async completeText({ system, prompt, maxTokens, temperature, signal, timeoutMs, reasoningEffort, purpose }) {
    if (signal?.aborted) throw abortError()
    const route = this.resolveRoute()
    const service = this.service
    if (!route || !service || typeof service.stream !== 'function') {
      throw new Error('当前 DSH 尚未配置可用的默认模型。')
    }
    const controller = new AbortController()
    const timeout = Number(timeoutMs ?? this.config.requestTimeoutMs ?? 180000)
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, Math.max(1000, timeout))
    const onAbort = () => controller.abort()
    if (signal) {
      if (signal.aborted) controller.abort()
      else signal.addEventListener('abort', onAbort, { once: true })
    }
    try {
      const effort = await this.#effortFor(route, reasoningEffort)
      if (controller.signal.aborted) throw timedOut ? new Error(`AI 请求超过 ${Math.round(timeout / 1000)} 秒未完成。`) : abortError()
      const options = {
        provider: route.provider,
        model: route.model,
        system,
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
        signal: controller.signal,
        ...(Number.isFinite(maxTokens) ? { maxTokens: Math.max(64, Math.round(maxTokens)) } : {}),
        ...(Number.isFinite(temperature) ? { temperature } : {}),
        ...(effort ? { reasoningEffort: effort } : {}),
        ...(purpose ? { purpose } : {}),
      }
      const blocks = new Map()
      let deltaText = ''
      let finish = null
      for await (const chunk of service.stream(options)) {
        if (!chunk || typeof chunk !== 'object') continue
        if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
          deltaText += chunk.text
        } else if (chunk.type === 'block-end' && chunk.block?.type === 'text') {
          blocks.set(chunk.index, typeof chunk.block.text === 'string' ? chunk.block.text : '')
        } else if (chunk.type === 'finish') {
          finish = chunk.reason ?? null
        }
      }
      if (signal?.aborted) throw abortError()
      if (timedOut) throw new Error(`AI 请求超过 ${Math.round(timeout / 1000)} 秒未完成。`)
      if (finish?.kind === 'aborted' || finish?.kind === 'error') {
        const detail = finish.failure?.message || finish.failure?.code || finish.kind
        throw new Error(`模型调用失败：${detail}`)
      }
      const result = Array.from(blocks.values()).join('') || deltaText
      if (!result.trim()) {
        const detail = finish?.failure?.message ? `（${finish.failure.message}）` : finish?.kind ? `（finish: ${finish.kind}）` : ''
        throw new Error(`模型返回了空内容${detail}。`)
      }
      return { text: result.trim(), provider: route.provider, model: route.model, finish }
    } catch (error) {
      if (signal?.aborted) throw abortError()
      if (timedOut) throw new Error(`AI 请求超过 ${Math.round(timeout / 1000)} 秒未完成。`)
      throw error
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
  }

  async completeJson({ system, prompt, maxTokens, temperature, signal, timeoutMs, reasoningEffort, repair = true, purpose, validate }) {
    const ask = async (sys, userPrompt) => {
      const result = await this.completeText({
        system: sys,
        prompt: userPrompt,
        maxTokens,
        temperature,
        signal,
        timeoutMs,
        reasoningEffort,
        purpose,
      })
      const parsed = parseJsonObject(result.text)
      if (typeof validate === 'function') {
        try {
          await validate(parsed)
        } catch (error) {
          throw new JsonOutputError(`结构校验失败：${error instanceof Error ? error.message : String(error)}`, result.text)
        }
      }
      return { value: parsed, raw: result.text, provider: result.provider, model: result.model }
    }
    try {
      return await ask(system, prompt)
    } catch (error) {
      if (isAbortError(error) || signal?.aborted) throw error
      if (!repair) throw error
      this.logger?.warn?.(`[openmaic] 首次结构化输出无效，尝试修复：${text(error?.message, 'parse error', 300)}`)
      // Only the parse/validation failure is repairable. A provider/network failure would just repeat.
      if (!(error instanceof JsonOutputError)) throw error
      const repairPrompt = [
        '你上一次的输出无法通过校验。请修复并只返回完整的合法 JSON 对象，不要使用代码块。',
        `校验错误：${truncate(error.message, 800)}`,
        '上一次输出（可能被截断）：',
        '<<<',
        truncate(error.raw ?? '', 14000),
        '>>>',
      ].join('\n')
      return ask('你是严格的 JSON 修复器。保留原有信息，只修复格式或缺失的必填字段；不添加解释。', repairPrompt)
    }
  }
}

export class JsonOutputError extends Error {
  constructor(message, raw) {
    super(message)
    this.name = 'JsonOutputError'
    this.raw = raw
  }
}

export function parseJsonObject(rawText) {
  const raw = String(rawText ?? '').replace(/^\uFEFF/, '').trim()
  const candidates = []
  candidates.push(raw)
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced) candidates.push(fenced[1].trim())
  const first = raw.indexOf('{')
  const last = raw.lastIndexOf('}')
  if (first >= 0 && last > first) candidates.push(raw.slice(first, last + 1))
  let lastError = null
  for (const candidate of candidates) {
    if (!candidate) continue
    for (const variant of [candidate, candidate.replace(/,\s*([}\]])/g, '$1')]) {
      try {
        const parsed = JSON.parse(variant)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
        lastError = new Error('顶层 JSON 必须是对象。')
      } catch (error) {
        lastError = error
      }
    }
  }
  throw new JsonOutputError(`无法解析模型返回的 JSON：${lastError?.message ?? '未知错误'}`, raw)
}

export function describeAiError(error) {
  const message = error instanceof Error ? error.message : String(error ?? '未知错误')
  return truncate(message.replace(/\s+/g, ' ').trim(), 240)
}
