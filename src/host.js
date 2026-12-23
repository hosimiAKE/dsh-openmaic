import { AiBridge, describeAiError } from './ai.js'
import { OpenMaicError } from './errors.js'
import { OpenMaicService } from './service.js'
import { JsonStore, resolveDataFile } from './store.js'
import { referenceRpcBodyLimit } from './documents.js'
import { truncate } from './utils.js'

export const name = 'openmaic'
export const inject = ['tools', 'webServer']

const VERSION = '0.3.0'
const TOOL_ACTIONS = [
  'bootstrap',
  'get_course',
  'generate_course',
  'create_demo_course',
  'enroll_course',
  'set_scene_progress',
  'submit_quiz',
  'ask_tutor',
  'evaluate_course',
  'submit_feedback',
  'get_archive',
]
const LEVEL_LABEL = { excellent: '卓越', good: '良好', developing: '成长中', starting: '起步' }
const LEVEL_LABEL_EN = { excellent: 'excellent', good: 'good', developing: 'developing', starting: 'starting' }

function levelLabel(level, language = 'zh') {
  return (language === 'en' ? LEVEL_LABEL_EN : LEVEL_LABEL)[level] ?? level ?? '—'
}

function sceneSummary(scene, language = 'zh') {
  const lines = []
  if (scene.type === 'slide') {
    lines.push(`   - [slide] ${scene.title} (${scene.id})`)
    lines.push(`     要点：${(scene.bullets ?? []).map((b) => truncate(b, 180)).join('；')}`)
    if (scene.narration) lines.push(`     讲解稿：${truncate(scene.narration, 700)}`)
    if (scene.board?.points?.length) lines.push(`     白板：${scene.board.title ?? ''} — ${scene.board.points.join(' / ')}`)
  } else if (scene.type === 'quiz') {
    lines.push(`   - [quiz] ${scene.title} (${scene.id}) — ${scene.questionType}, ${scene.points} 分, 知识点: ${scene.knowledgePoint}`)
    lines.push(`     题目：${truncate(scene.prompt, 700)}`)
    if (scene.options?.length) lines.push(`     选项：${scene.options.map((o) => `${o.id}. ${truncate(o.text, 180)}`).join(' | ')}`)
    if (scene.correctOptionIds?.length) lines.push(`     答案：${scene.correctOptionIds.join('、')}`)
    if (scene.referenceAnswer) lines.push(`     参考答案：${truncate(scene.referenceAnswer, 600)}`)
    if (scene.rubric?.length) lines.push(`     量规：${scene.rubric.map((r) => `${r.criterion}(权重 ${r.weight})`).join('；')}`)
    lines.push(`     解析：${truncate(scene.explanation, 500)}`)
  } else if (scene.type === 'discussion') {
    lines.push(`   - [discussion] ${scene.title} (${scene.id}) — 知识点: ${scene.knowledgePoint ?? '—'}`)
    lines.push(`     讨论题：${truncate(scene.prompt, 700)}`)
    if (scene.context) lines.push(`     背景：${truncate(scene.context, 400)}`)
    for (const opener of scene.classmateOpeners ?? []) lines.push(`     ${opener.name}（${opener.role}）：${truncate(opener.text, 300)}`)
  } else if (scene.type === 'experiment') {
    lines.push(`   - [experiment] ${scene.title} (${scene.id}) — 知识点: ${scene.knowledgePoint ?? '—'}`)
    lines.push(`     目标：${truncate(scene.goal, 400)}`)
    for (const [i, step] of (scene.steps ?? []).entries()) lines.push(`     步骤 ${i + 1}：${step.title} — ${truncate(step.instruction, 300)}`)
    lines.push(`     预测：${truncate(scene.predictPrompt, 300)}；解释：${truncate(scene.explainPrompt, 300)}`)
  } else if (scene.type === 'project') {
    lines.push(`   - [project] ${scene.title} (${scene.id}) — 知识点: ${scene.knowledgePoint ?? '—'}`)
    lines.push(`     驱动问题：${truncate(scene.drivingQuestion, 400)}`)
    lines.push(`     里程碑：${(scene.milestones ?? []).map((m) => `${m.title} → ${m.deliverable}`).join('；')}`)
    lines.push(`     量规：${(scene.rubric ?? []).map((r) => r.criterion).join('；')}`)
  } else {
    lines.push(`   - [${scene.type}] ${scene.title} (${scene.id})`)
  }
  return lines.join('\n')
}

function courseForTool(data, course, { includeContent = true } = {}) {
  const lines = []
  const progress = data.progress ?? {}
  lines.push(`# ${course.title}`)
  lines.push(`课程 ID：${course.id}`)
  lines.push(`${course.subtitle ?? ''}`)
  lines.push(`${course.description ?? ''}`)
  lines.push(`主题：${course.topic}｜受众：${course.audience}｜难度：${course.level}｜语言：${course.language}｜预计 ${course.estimatedMinutes} 分钟`)
  lines.push(`生成方式：${course.generation?.pipeline} / ${course.generation?.mode}${course.generation?.provider ? ` / ${course.generation.provider} · ${course.generation.model}` : ''}`)
  if (course.generation?.planSource === 'local-fallback') lines.push('规划说明：规划模型未返回可用 JSON，使用本地结构化蓝图；课程内容仍由 AI 分批扩写。')
  if (course.generation?.warning) lines.push(`⚠ 生成提示：${course.generation.warning}`)
  if (course.generation?.lessonPlan) {
    const plan = course.generation.lessonPlan
    lines.push(`课时规划：${plan.lessons} 课时（${plan.mode === 'auto' ? '自动：按资料体量与目标安排' : '手动指定'}，每课目标 ${plan.bands?.scenesPerLesson?.join('–') ?? '4–6'} 幕）`)
  }
  if (course.generation?.references?.length) {
    lines.push(`参考资料：${course.generation.references.map((ref) => `《${ref.name}》（${String(ref.kind).toUpperCase()}，${ref.pageSelection ? `精读物理页 ${ref.pageSelection.ranges}，` : ''}${ref.characters} 字${ref.truncated ? '，本次节选' : ''}）`).join('、')}`)
  }
  if (course.generation?.planCheck) {
    const check = course.generation.planCheck
    lines.push(`课时负荷：${check.actualLessons} 课时；各课幕数 ${check.scenesPerLesson.join('/')}；各课可见字符 ${check.visibleCharsPerLesson.join('/')}；${check.inRange ? '在目标区间' : '存在超出区间的课时'}`)
  }
  if (course.goals?.length) lines.push(`学习目标：\n${course.goals.map((g) => `- ${g}`).join('\n')}`)
  lines.push(`AI 教师：${course.teacher.name}（${course.teacher.title}）— ${course.teacher.style}`)
  if (course.classmates?.length) lines.push(`AI 同学：${course.classmates.map((c) => `${c.name}（${c.persona}）`).join('；')}`)
  const p = progress[course.id]
  const flat = (course.lessons ?? []).flatMap((lesson) => (lesson.scenes ?? []).map((scene) => ({ lesson, scene })))
  if (p) {
    const validDone = new Set(p.completedSceneIds ?? [])
    lines.push(`学习进度：已完成 ${flat.filter((item) => validDone.has(item.scene.id)).length}/${flat.length} 幕；当前场景：${p.lastSceneId ?? '未开始'}；收藏 ${p.bookmarkedSceneIds?.length ?? 0} 幕`)
  } else {
    lines.push('学习进度：尚未报名')
  }
  lines.push('')
  lines.push('课程结构：')
  for (const [i, lesson] of (course.lessons ?? []).entries()) {
    lines.push(`第 ${i + 1} 课《${lesson.title}》 (${lesson.id}) — ${lesson.durationMinutes} 分钟`)
    if (lesson.summary) lines.push(`  概要：${truncate(lesson.summary, 400)}`)
    if (lesson.objectives?.length) lines.push(`  目标：${lesson.objectives.map((g) => truncate(g, 160)).join('；')}`)
    for (const scene of lesson.scenes ?? []) {
      if (includeContent) lines.push(sceneSummary(scene, course.language))
      else lines.push(`   - [${scene.type}] ${scene.title} (${scene.id})`)
    }
  }
  const attempts = Object.values(data.attempts ?? {})
    .filter((a) => a.courseId === course.id)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  if (attempts.length) {
    lines.push('')
    lines.push('最近测验记录：')
    for (const attempt of attempts.slice(0, 5)) {
      const found = flat.find((item) => item.scene.id === attempt.sceneId)
      lines.push(`- ${found?.scene.title ?? attempt.sceneId}：${attempt.score}/${attempt.maxScore}（${attempt.gradedBy}）${attempt.knowledgeGaps?.length ? `；待加强：${attempt.knowledgeGaps.join('、')}` : ''}`)
    }
  }
  const latest = data.evaluations?.[course.id]?.latest
  if (latest) lines.push(`\n最近学情评估：${latest.overallScore}/100（${latest.mode}，${latest.createdAt}）— ${truncate(latest.summary, 300)}`)
  return lines.join('\n')
}

function evaluationForTool(evaluation, course) {
  const lines = []
  lines.push(`学情评估：${course.title}`)
  lines.push(`总分 ${evaluation.overallScore}/100｜等级 ${levelLabel(evaluation.level, course.language)}｜方式 ${evaluation.mode}${evaluation.provider ? ` (${evaluation.provider} · ${evaluation.model})` : ''}`)
  if (evaluation.warning) lines.push(`⚠ ${evaluation.warning}`)
  lines.push(evaluation.summary)
  lines.push('')
  lines.push('评价维度：')
  for (const c of evaluation.criteria ?? []) lines.push(`- ${c.name}：${c.score}/100 — ${c.comment}`)
  if (evaluation.strengths?.length) lines.push(`\n优势：\n${evaluation.strengths.map((s) => `- ${s}`).join('\n')}`)
  if (evaluation.gaps?.length) {
    lines.push('\n待加强：')
    for (const g of evaluation.gaps) lines.push(`- ${g.knowledgePoint}：${g.evidence} → ${g.suggestion}`)
  }
  if (evaluation.nextSteps?.length) lines.push(`\n下一步：\n${evaluation.nextSteps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`)
  if (evaluation.teacherNote) lines.push(`\n教师寄语：${evaluation.teacherNote}`)
  if (evaluation.recommendedLessonId) {
    const lesson = (course.lessons ?? []).find((l) => l.id === evaluation.recommendedLessonId)
    if (lesson) lines.push(`推荐课时：《${lesson.title}》 (${lesson.id})`)
  }
  return lines.join('\n')
}

function actionParameters() {
  return {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: TOOL_ACTIONS,
        description: '要执行的操作。bootstrap 查看课程与模型状态；get_course 读取课程结构与进度；generate_course 生成新课程（会调用默认 AI 模型，支持 referencePaths 参考资料文件与弹性课时）；create_demo_course 载入内置示例课；enroll_course 报名；set_scene_progress 保存进度/笔记/收藏/清单；submit_quiz 提交测验答案并批改；ask_tutor 向 AI 老师或 AI 同学提问；evaluate_course 生成学情评估；submit_feedback 保存课程反馈；get_archive 读取学习档案。',
      },
      courseId: { type: 'string', description: '课程 ID；除 bootstrap、generate_course、create_demo_course、get_archive 外必填。' },
      sceneId: { type: 'string', description: '场景（幕）ID；get_course 的目录中带有每个场景的 ID。submit_quiz、set_scene_progress 必填；ask_tutor 建议提供以带入课堂上下文。' },
      lessonId: { type: 'string', description: '课时 ID，可选；ask_tutor 在没有 sceneId 时用于定位场景。' },
      topic: { type: 'string', description: 'generate_course 的课程主题，1–300 字；若提供 referencePaths 可省略，将取第一份资料的文件名作为主题。' },
      audience: { type: 'string', description: '目标学习者描述，可选。' },
      goals: { type: 'array', items: { type: 'string' }, description: '学习目标列表，可选。' },
      level: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'], description: '难度，默认 beginner。' },
      language: { type: 'string', enum: ['zh', 'en'], description: '课程语言，默认 zh。' },
      lessonCount: { anyOf: [{ type: 'integer', minimum: 3, maximum: 12 }, { type: 'string', enum: ['auto'] }], description: 'generate_course 课时数：3–12 的整数，或 "auto"（默认）。auto 按参考正文与目标体量在 4–12 之间安排，并让每课保持相近的 4–6 幕教学负荷；不传等同 auto。' },
      sourceText: { type: 'string', description: '可选参考资料正文，最多 12000 字。生成前会与 referencePaths 的文字合并用于课程设计。' },
      referencePaths: { type: 'array', items: { type: 'string' }, description: 'generate_course 可选：本机 PDF、DOCX、TXT、MD 文件的绝对路径列表，最多 6 个、单个 ≤128 MB、总量 ≤128 MB。Host 在本机解析正文，仅用于本次生成，不随课程存原文。' },
      pdfPageRanges: { type: 'string', description: 'generate_course 可选：只提取 PDF 的指定物理页正文（如 "17-27,101-125"），用于大文件的精准学习。未选页面不提取正文也不发送给模型；不做图片 OCR。' },
      useAi: { type: 'boolean', description: '是否允许调用 AI；generate_course 默认 true，evaluate_course 默认 true，submit_quiz 对简答题默认 true。明确为 false 可强制使用离线/本地路径。' },
      status: { type: 'string', enum: ['in_progress', 'completed'], description: 'set_scene_progress 的场景状态。' },
      note: { type: 'string', description: 'set_scene_progress 保存的学习笔记（传空字符串可清除）。' },
      bookmarked: { type: 'boolean', description: 'set_scene_progress 是否收藏该场景。' },
      checklist: { type: 'array', items: { type: 'integer' }, description: 'set_scene_progress 保存已勾选的实验步骤或项目里程碑序号（从 0 开始）。' },
      selectedOptionIds: { type: 'array', items: { type: 'string' }, description: 'submit_quiz 选择题所选项的 id（如 ["A","B"]）。' },
      text: { type: 'string', description: 'submit_quiz 简答题答案。' },
      message: { type: 'string', description: 'ask_tutor 发给 AI 助教的问题，最多 4000 字。' },
      role: { type: 'string', enum: ['teacher', 'classmate'], description: 'ask_tutor 的发言角色：AI 老师（默认）或 AI 同学。' },
      mode: { type: 'string', enum: ['auto', 'explain', 'socratic', 'hint', 'debrief'], description: 'ask_tutor 的教学模式，默认 auto。hint 不会直接给出答案。' },
      classmateId: { type: 'string', description: 'ask_tutor 选择 role=classmate 时的 AI 同学 ID（来自 get_course）。' },
      rating: { type: 'integer', minimum: 1, maximum: 5, description: 'submit_feedback 的课程评分（1–5）。' },
      difficulty: { type: 'string', enum: ['too_easy', 'just_right', 'too_hard'], description: 'submit_feedback 的难度感知。' },
      comment: { type: 'string', description: 'submit_feedback 的文字评论，最多 1500 字。' },
    },
    required: ['action'],
    additionalProperties: false,
  }
}

async function readJsonBody(req, limit = 2 * 1024 * 1024) {
  return await new Promise((resolve, reject) => {
    let settled = false
    let size = 0
    const chunks = []
    const fail = (status, code, message) => {
      if (settled) return
      settled = true
      reject(Object.assign(new Error(message), { status, code }))
    }
    req.on('data', (chunk) => {
      if (settled) return
      size += chunk.length
      if (size > limit) {
        fail(413, 'PAYLOAD_TOO_LARGE', '请求内容过大。')
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (settled) return
      settled = true
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim()
        if (!raw) return resolve({})
        const parsed = JSON.parse(raw)
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return reject(Object.assign(new Error('请求体必须是 JSON 对象。'), { status: 400, code: 'INVALID_ARGS' }))
        }
        resolve(parsed)
      } catch {
        reject(Object.assign(new Error('请求体不是合法 JSON。'), { status: 400, code: 'INVALID_JSON' }))
      }
    })
    req.on('error', () => fail(400, 'REQUEST_ERROR', '读取请求时出错。'))
  })
}

function sendJson(res, status, payload) {
  if (res.writableEnded || res.destroyed) return
  const body = JSON.stringify(payload)
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.setHeader('content-length', Buffer.byteLength(body))
  res.end(body)
}

export function apply(ctx, config = {}) {
  const resolvedConfig = config && typeof config === 'object' && !Array.isArray(config) ? config : {}
  const logger = ctx.logger ?? console
  const store = new JsonStore(resolveDataFile(resolvedConfig), { logger })
  store.initSync()
  const ai = new AiBridge(ctx, resolvedConfig, logger)
  const service = new OpenMaicService({ store, ai, config: resolvedConfig, logger, version: VERSION })

  ctx.effect(() => () => {
    void store.close().catch(() => {})
  }, 'openmaic: close course store')

  // Authenticated same-origin RPC for the native Client UI.
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/api/openmaic',
    handler: async (req, res) => {
      const method = String(req.method || 'GET').toUpperCase()
      const pathname = new URL(req.url || '/', 'http://localhost').pathname
      if (pathname === '/api/openmaic/health') {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { ok: false, error: { code: 'METHOD_NOT_ALLOWED', message: '仅支持 GET。' } })
          return
        }
        sendJson(res, 200, { ok: true, name: 'dsh-openmaic', version: VERSION, actions: ['bootstrap', 'rpc'] })
        return
      }
      if (pathname !== '/api/openmaic/rpc') {
        sendJson(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: '未知的 OpenMAIC 接口。' } })
        return
      }
      if (method !== 'POST') {
        sendJson(res, 405, { ok: false, error: { code: 'METHOD_NOT_ALLOWED', message: 'RPC 仅支持 POST。' } })
        return
      }
      let body
      try {
        body = await readJsonBody(req, referenceRpcBodyLimit())
      } catch (error) {
        sendJson(res, error.status || 400, { ok: false, error: { code: error.code || 'INVALID_ARGS', message: error.message } })
        return
      }
      const action = typeof body.action === 'string' ? body.action : ''
      const params = body.params === undefined ? {} : body.params
      if (!action) {
        sendJson(res, 400, { ok: false, error: { code: 'INVALID_ARGS', message: '缺少 action。' } })
        return
      }
      if (!params || typeof params !== 'object' || Array.isArray(params)) {
        sendJson(res, 400, { ok: false, error: { code: 'INVALID_ARGS', message: 'params 必须是对象。' } })
        return
      }
      const abort = new AbortController()
      const onClose = () => {
        if (!res.writableEnded) abort.abort()
      }
      res.on('close', onClose)
      try {
        const data = await service.dispatch(action, params, { signal: abort.signal, origin: 'rpc' })
        sendJson(res, 200, { ok: true, data })
      } catch (error) {
        if (error?.name === 'AbortError' || abort.signal.aborted) {
          if (!res.writableEnded) {
            sendJson(res, 499, { ok: false, error: { code: 'CLIENT_CLOSED', message: '请求已取消。' } })
          }
          return
        }
        const status = error instanceof OpenMaicError ? error.status : 500
        if (status >= 500) logger?.warn?.(`[openmaic] ${action} failed: ${describeAiError(error)}`)
        sendJson(res, status, {
          ok: false,
          error: {
            code: error instanceof OpenMaicError ? error.code : 'INTERNAL',
            message: error instanceof Error ? error.message : String(error),
          },
        })
      } finally {
        res.off('close', onClose)
      }
    },
  }), 'openmaic: authenticated RPC')

  // One native Agent tool; both the tool and the UI call the same service.
  ctx.tools.register({
    name: 'openmaic',
    description: 'OpenMAIC 学堂：在 DSH 内原生生成互动课程、学习、测验、获得 AI 学情评价，并调用 AI 教师/AI 同学助教。用 action="bootstrap" 开始；生成或载入课程后，按课程目录里的真实 sceneId 提交测验、保存进度或提问。generate_course 支持 referencePaths 添加本机 PDF/DOCX/TXT/MD 参考资料，并支持 lessonCount 3–12 或 auto 弹性排课（每课 4–6 幕、相近信息负荷）。生成、简答评分和 AI 评估会调用当前 DSH 默认模型；没有可用模型时会明确回退为离线模板/启发式/本地评估。删除课程只能由用户在界面操作。',
    parameters: actionParameters(),
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }],
    },
    host: 'independent',
    isConcurrencySafe: (args) => ['bootstrap', 'get_course', 'get_archive'].includes(args?.action),
    async execute(args, exec) {
      const action = args?.action
      if (!TOOL_ACTIONS.includes(action)) {
        throw new OpenMaicError('INVALID_ARGS', `未知的 action：${String(action)}`)
      }
      const { action: _omit, ...params } = args ?? {}
      let data
      try {
        data = await service.dispatch(action, params, { signal: exec?.signal, origin: 'tool' })
      } catch (error) {
        if (error?.name === 'AbortError' || exec?.signal?.aborted) {
          throw Object.assign(new Error('操作已取消。'), { name: 'AbortError' })
        }
        throw error
      }
      switch (action) {
        case 'bootstrap': {
          const lines = []
          lines.push(`OpenMAIC 学堂 · 插件 ${data.plugin.version}`)
          lines.push(`AI 模型：${data.model.available ? `可用（${data.model.label}）` : `不可用（${data.model.label}）`}`)
          lines.push(`统计：课程 ${data.stats.courseCount} 门｜已学课时 ${data.stats.completedLessons}｜已完成场景 ${data.stats.completedScenes}/${data.stats.totalScenes}｜测验 ${data.stats.attempts} 次｜平均 ${data.stats.averageScore ?? '—'}%｜学习约 ${data.stats.studyMinutes} 分钟`)
          if (!data.courses.length) {
            lines.push('还没有课程。可以调用 generate_course 生成课程，或 create_demo_course 载入内置示例课。')
          } else {
            lines.push('课程列表：')
            for (const c of data.courses) {
              lines.push(`- ${c.id}｜《${c.title}》｜${c.sceneCount} 幕 / ${c.quizCount} 个测验｜进度 ${c.progressPercent}%｜${c.generationMode === 'ai' ? 'AI 生成' : '离线/示例'}｜${c.enrolled ? '已报名' : '未开始'}`)
            }
            lines.push('使用 get_course(courseId) 查看课程结构、场景 ID 与学习进度。')
          }
          return lines.join('\n')
        }
        case 'get_course': {
          const data2 = await store.read((storeData) => {
            const course = storeData.courses[params.courseId]
            if (!course) throw new OpenMaicError('NOT_FOUND', `找不到课程（${params.courseId}）。`)
            return courseForTool(storeData, course)
          })
          return data2
        }
        case 'generate_course':
        case 'create_demo_course': {
          const lines = []
          lines.push(`已创建课程：${data.course.title}（课程 ID：${data.courseId}）`)
          lines.push(`生成方式：${data.generation.pipeline} / ${data.generation.mode}${data.generation.provider ? ` / ${data.generation.provider} · ${data.generation.model}` : ''}`)
          if (data.generation.planSource === 'local-fallback') lines.push('规划说明：规划模型未返回可用 JSON，使用本地结构化蓝图；课程内容仍由 AI 分批扩写。')
          if (data.generation.warning) lines.push(`⚠ ${data.generation.warning}`)
          if (data.generation.lessonPlan) {
            lines.push(`课时规划：${data.generation.lessonPlan.lessons} 课时 · ${data.generation.lessonPlan.mode === 'auto' ? '自动' : '手动'}（${data.generation.lessonPlan.rationale}）`)
          }
          if (data.generation.references?.length) {
            lines.push(`参考资料：${data.generation.references.map((ref) => `《${ref.name}》${ref.kind.toUpperCase()} ${ref.pageSelection ? `精读物理页 ${ref.pageSelection.ranges}，` : ''}${ref.characters} 字${ref.truncated ? '（节选使用）' : ''}`).join('；')}`)
          }
          if (data.generation.planCheck) {
            const check = data.generation.planCheck
            lines.push(`课时负荷：各课 ${check.scenesPerLesson.join('/')} 幕，可见字符 ${check.visibleCharsPerLesson.join('/')}；${check.inRange ? '在目标区间' : '存在超出区间的课时'}`)
          }
          lines.push(`结构：${data.course.lessons.length} 课时，${data.summary.sceneCount} 幕，${data.summary.quizCount} 个测验；约 ${data.course.estimatedMinutes} 分钟；已自动报名。`)
          lines.push(`课时：${data.course.lessons.map((l, i) => `${i + 1}. ${l.title}`).join('；')}`)
          lines.push(`在 DSH 左侧栏打开「OpenMAIC 学堂」即可进入课堂；也可以继续用 get_course 获取场景 ID、出题讲解或辅导。`)
          return lines.join('\n')
        }
        case 'enroll_course':
          return `已报名课程 ${params.courseId}。当前完成 ${data.progress.completedSceneIds.length} 幕。`
        case 'set_scene_progress':
          return `进度已保存：已完成 ${data.progress.completedSceneIds.length} 幕，${data.progress.completedLessonIds.length} 个课时；收藏 ${data.progress.bookmarkedSceneIds.length} 幕。`
        case 'submit_quiz': {
          const lines = []
          lines.push(`测验已批改：${data.attempt.score}/${data.attempt.maxScore}（${data.attempt.gradedBy === 'ai' ? 'AI 按量规评分' : data.attempt.gradedBy === 'deterministic' ? '确定性判分' : '离线启发式评分'}），最佳 ${data.bestScore}%。`)
          if (data.attempt.warning) lines.push(`⚠ ${data.attempt.warning}`)
          lines.push(data.attempt.feedback)
          if (data.attempt.criteria?.length) {
            lines.push('量规反馈：')
            for (const c of data.attempt.criteria) lines.push(`- ${c.met ? '✓' : '✗'} ${c.criterion}${c.note ? `：${c.note}` : ''}`)
          }
          if (data.attempt.knowledgeGaps?.length) lines.push(`待加强：${data.attempt.knowledgeGaps.join('、')}`)
          lines.push(`学习进度：已完成 ${data.progress.completedSceneIds.length} 个场景。`)
          return lines.join('\n')
        }
        case 'ask_tutor': {
          const lines = [`${data.reply.speakerName}：${data.reply.text}`]
          if (data.reply.warning) lines.push(`⚠ ${data.reply.warning}`)
          if (data.reply.modelUsed === 'offline') lines.push('（本轮为离线引导，未调用 AI 模型。）')
          return lines.join('\n')
        }
        case 'evaluate_course': {
          const course = await store.read((storeData) => storeData.courses[params.courseId])
          if (!course) throw new OpenMaicError('NOT_FOUND', `找不到课程（${params.courseId}）。`)
          return evaluationForTool(data.evaluation, course)
        }
        case 'submit_feedback':
          return `课程反馈已保存：${data.feedback.rating}/5${data.feedback.difficulty ? `，难度感知 ${data.feedback.difficulty}` : ''}。`
        case 'get_archive': {
          const lines = []
          lines.push(`学习档案：${data.evaluations.length} 份学情评估｜${data.attempts.length} 条最近答题记录｜${data.feedback.length} 条课程反馈`)
          lines.push(`课程 ${data.stats.courseCount} 门；已完成场景 ${data.stats.completedScenes}/${data.stats.totalScenes}；测验 ${data.stats.attempts} 次；平均 ${data.stats.averageScore ?? '—'}%。`)
          if (data.evaluations.length) {
            lines.push('最近评估：')
            for (const e of data.evaluations.slice(0, 5)) lines.push(`- ${e.courseTitle}：${e.overallScore}/100（${e.mode}，${e.createdAt.slice(0, 10)}）— ${truncate(e.summary, 200)}`)
          }
          if (data.attempts.length) {
            lines.push('最近答题：')
            for (const a of data.attempts.slice(0, 8)) lines.push(`- ${a.courseTitle} / ${a.sceneTitle}：${a.score}/${a.maxScore}（${a.gradedBy}，${a.createdAt.slice(0, 10)}）`)
          }
          return lines.join('\n')
        }
        default:
          throw new OpenMaicError('INVALID_ARGS', `未知的 action：${action}`)
      }
    },
  })
}
