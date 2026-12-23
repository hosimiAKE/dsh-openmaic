import { fail, requireOneOf, requireString } from './errors.js'
import {
  buildExpandBatchPrompt,
  buildFallbackPlan,
  buildPlanPrompt,
  defaultClassmates,
  generateOfflineCourse,
  normalizeCourse,
  normalizeGenerationInput,
} from './curriculum.js'
import { buildReferenceContext, prepareReferenceInputs, suggestTopicFromDocs } from './documents.js'
import { assessCourseDensity, LESSON_BOUNDS, resolveLessonPlan } from './planning.js'
import { buildDemoCourseRaw } from './demo.js'
import { describeAiError } from './ai.js'
import {
  attemptPercent,
  buildCourseAnalytics,
  buildLocalEvaluation,
  findScene,
  flattenScenes,
  gradeObjective,
  gradeShortHeuristic,
  normalizeAiEvaluation,
  normalizeAiShortGrade,
} from './grader.js'
import { abortError, clampNumber, isAbortError, newId, nowIso, round, stringList, text, truncate } from './utils.js'
import { buildOfflineTutorReply, buildTutorPrompt } from './tutor.js'

const PLAN_SYSTEM = '你是 OpenMAIC 学堂的课程架构师，擅长逆向教学设计与多智能体互动课堂。你只返回一个合法 JSON 对象，不输出 Markdown 代码块或额外解释。'
const EXPAND_SYSTEM = '你是 OpenMAIC 学堂的资深课程编辑与测评设计师。你能把课程大纲扩写为具体、可直接教学的 slide / quiz / discussion / experiment / project 场景。你只返回一个合法 JSON 对象，不输出 Markdown 代码块或额外解释。'
const SINGLE_SYSTEM = '你是 OpenMAIC 学堂的课程架构师兼内容编辑。你独立完成“规划→扩写”，输出具体、可直接教学的完整课程。你只返回一个合法 JSON 对象，不输出 Markdown 代码块或额外解释。'
const EXPAND_BATCH_SIZE = 2
const MAX_BATCH_ATTEMPTS = 2
const MAX_PLAN_ATTEMPTS = 2
const DEFAULT_PROGRESS_FIELDS = {
  lastOpenedAt: null,
  lastLessonId: null,
  lastSceneId: null,
  completedLessonIds: [],
  completedSceneIds: [],
  bookmarkedSceneIds: [],
  notes: {},
  checklists: {},
}

export class OpenMaicService {
  constructor({ store, ai, config = {}, logger = null, version = '0.2.0' }) {
    this.store = store
    this.ai = ai
    this.config = config
    this.logger = logger
    this.version = version
  }

  // ── helpers ──────────────────────────────────────────────────────────────

  #requireCourse(data, courseId) {
    const course = data.courses[courseId]
    if (!course) fail('NOT_FOUND', `找不到课程（${courseId}）。它可能已被删除。`)
    return course
  }

  #sanitizeProgress(course, p) {
    p.courseId = course.id
    p.enrolledAt = p.enrolledAt || nowIso()
    for (const key of ['lastOpenedAt', 'lastLessonId', 'lastSceneId']) {
      if (typeof p[key] !== 'string') p[key] = DEFAULT_PROGRESS_FIELDS[key]
    }
    for (const key of ['completedLessonIds', 'completedSceneIds', 'bookmarkedSceneIds']) {
      if (!Array.isArray(p[key])) p[key] = []
    }
    if (!p.notes || typeof p.notes !== 'object' || Array.isArray(p.notes)) p.notes = {}
    if (!p.checklists || typeof p.checklists !== 'object' || Array.isArray(p.checklists)) p.checklists = {}
    const validScenes = new Map(flattenScenes(course).map((item) => [item.scene.id, item]))
    p.completedSceneIds = Array.from(new Set(p.completedSceneIds.filter((id) => validScenes.has(id))))
    p.bookmarkedSceneIds = Array.from(new Set(p.bookmarkedSceneIds.filter((id) => validScenes.has(id))))
    p.completedLessonIds = (course.lessons ?? [])
      .filter((lesson) => lesson.scenes?.length && lesson.scenes.every((scene) => p.completedSceneIds.includes(scene.id)))
      .map((lesson) => lesson.id)
    for (const key of Object.keys(p.notes)) if (!validScenes.has(key)) delete p.notes[key]
    for (const key of Object.keys(p.checklists)) {
      if (!validScenes.has(key)) {
        delete p.checklists[key]
        continue
      }
      if (!Array.isArray(p.checklists[key])) delete p.checklists[key]
      else p.checklists[key] = Array.from(new Set(p.checklists[key].filter((n) => Number.isInteger(n) && n >= 0 && n <= 50))).sort((a, b) => a - b)
    }
    if (p.lastSceneId && !validScenes.has(p.lastSceneId)) {
      p.lastSceneId = null
      p.lastLessonId = null
    }
    if (p.lastLessonId && !(course.lessons ?? []).some((l) => l.id === p.lastLessonId)) p.lastLessonId = null
    p.updatedAt = p.updatedAt || nowIso()
    return p
  }

  #ensureProgress(data, course, touch = false) {
    let p = data.progress[course.id]
    if (!p) {
      p = { courseId: course.id, enrolledAt: nowIso(), ...structuredClone(DEFAULT_PROGRESS_FIELDS), updatedAt: nowIso() }
      data.progress[course.id] = p
    }
    this.#sanitizeProgress(course, p)
    if (touch) p.lastOpenedAt = nowIso()
    return p
  }

  #recomputeProgress(course, p) {
    this.#sanitizeProgress(course, p)
    p.updatedAt = nowIso()
    return p
  }

  #greeting(course) {
    return {
      id: `greeting:${course.id}`,
      role: 'assistant',
      speaker: 'teacher',
      speakerName: course.teacher.name,
      text: course.teacher.greeting,
      mode: null,
      sceneId: null,
      createdAt: course.createdAt,
      modelUsed: null,
    }
  }

  #tutorMessages(data, course) {
    const stored = data.tutorThreads[course.id]
    try {
      return [this.#greeting(course), ...(Array.isArray(stored) ? stored : []).slice(-59)]
    } catch {
      throw new Error('无法读取助教对话记录。')
    }
  }

  #attemptsFor(data, courseId) {
    return Object.values(data.attempts)
      .filter((attempt) => attempt.courseId === courseId)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  }

  #nextSceneInfo(course, progress) {
    const flat = flattenScenes(course)
    if (!flat.length) return null
    const done = new Set(progress?.completedSceneIds ?? [])
    const info = (item) => ({ lessonId: item.lessonId, sceneId: item.scene.id, title: item.scene.title, type: item.scene.type })
    const startIndex = flat.findIndex((item) => item.scene.id === progress?.lastSceneId)
    if (startIndex >= 0) {
      // An unfinished current scene is the best place to continue; only move on once it is done.
      if (!done.has(flat[startIndex].scene.id)) return info(flat[startIndex])
      for (let step = 1; step <= flat.length; step++) {
        const candidate = flat[(startIndex + step) % flat.length]
        if (!done.has(candidate.scene.id)) return info(candidate)
      }
    }
    for (const item of flat) if (!done.has(item.scene.id)) return info(item)
    return info(flat[flat.length - 1])
  }

  #summary(course, data) {
    const progress = data.progress[course.id] ?? null
    const attempts = this.#attemptsFor(data, course.id)
    const analytics = buildCourseAnalytics(course, progress ?? { completedSceneIds: [] }, attempts)
    const flat = flattenScenes(course)
    return {
      id: course.id,
      title: course.title,
      subtitle: course.subtitle,
      description: course.description,
      topic: course.topic,
      audience: course.audience,
      level: course.level,
      language: course.language,
      tags: [...(course.tags ?? [])],
      estimatedMinutes: course.estimatedMinutes,
      lessonCount: course.lessons.length,
      sceneCount: flat.length,
      quizCount: analytics.quizzes.length,
      createdAt: course.createdAt,
      updatedAt: course.updatedAt,
      generationMode: course.generation.mode,
      generationPipeline: course.generation.pipeline,
      enrolled: !!progress,
      progressPercent: Math.round(analytics.completionPercent),
      completedLessons: analytics.completedLessonIds.length,
      completedScenes: analytics.completedScenes,
      averageScore: analytics.averageScore,
      lastOpenedAt: progress?.lastOpenedAt ?? null,
      nextScene: this.#nextSceneInfo(course, progress ?? { completedSceneIds: [] }),
    }
  }

  #stats(data) {
    const courses = Object.values(data.courses)
    const allAttempts = Object.values(data.attempts).filter((a) => data.courses[a.courseId])
    let completedLessons = 0
    let completedScenes = 0
    let totalScenes = 0
    let studyMinutes = 0
    for (const course of courses) {
      const attempts = this.#attemptsFor(data, course.id)
      const analytics = buildCourseAnalytics(course, data.progress[course.id] ?? { completedSceneIds: [] }, attempts)
      completedLessons += analytics.completedLessonIds.length
      completedScenes += analytics.completedScenes
      totalScenes += analytics.totalScenes
      studyMinutes += analytics.studyMinutes
    }
    const percents = allAttempts.map(attemptPercent)
    return {
      courseCount: courses.length,
      enrolledCount: courses.filter((course) => !!data.progress[course.id]).length,
      completedLessons,
      completedScenes,
      totalScenes,
      attempts: allAttempts.length,
      averageScore: percents.length ? round(percents.reduce((a, b) => a + b, 0) / percents.length, 1) : null,
      evaluations: Object.values(data.evaluations).filter((item) => item?.latest).length,
      studyMinutes: Math.round(studyMinutes),
    }
  }

  #qualityIssues(course, input = null) {
    if (!course) return ['课程为空']
    const flat = flattenScenes(course)
    const types = new Set(flat.map((item) => item.scene.type))
    const quizTypes = new Set(flat.filter((item) => item.scene.type === 'quiz').map((item) => item.scene.questionType))
    const missingTypes = ['slide', 'discussion', 'experiment', 'project'].filter((type) => !types.has(type))
    const missingQuizTypes = ['single', 'multiple', 'short'].filter((type) => !quizTypes.has(type))
    const lessonsWithoutQuiz = (course.lessons ?? []).map((lesson, index) => ({ lesson, index })).filter((item) => !(item.lesson.scenes ?? []).some((scene) => scene.type === 'quiz')).map((item) => `第 ${item.index + 1} 课`)
    const issues = []
    if (input?.lessonCount && (course.lessons ?? []).length !== input.lessonCount) {
      issues.push(`课时数与规划不一致（计划 ${input.lessonCount} 课时，实际 ${(course.lessons ?? []).length} 课时）`)
    }
    const density = assessCourseDensity(course)
    for (const item of density.lessons) {
      if (item.sceneCount < LESSON_BOUNDS.minScenesPerLesson || item.sceneCount > LESSON_BOUNDS.maxScenesPerLesson) {
        issues.push(`第 ${item.index} 课有 ${item.sceneCount} 幕，超出每课 ${LESSON_BOUNDS.minScenesPerLesson}–${LESSON_BOUNDS.maxScenesPerLesson} 幕要求`)
      }
      if (item.visibleChars < LESSON_BOUNDS.hardVisibleCharsPerLesson.min || item.visibleChars > LESSON_BOUNDS.hardVisibleCharsPerLesson.max) {
        issues.push(`第 ${item.index} 课有 ${item.visibleChars} 个可见字符，超出每课 ${LESSON_BOUNDS.hardVisibleCharsPerLesson.min}–${LESSON_BOUNDS.hardVisibleCharsPerLesson.max} 的负荷护栏`)
      }
    }
    if (missingTypes.length) issues.push(`缺少场景类型：${missingTypes.join('、')}`)
    if (missingQuizTypes.length) issues.push(`缺少测验题型：${missingQuizTypes.join('、')}`)
    if (lessonsWithoutQuiz.length) issues.push(`${lessonsWithoutQuiz.join('、')}缺少测验`)
    if (flat.length < 9) issues.push(`场景总数不足（当前 ${flat.length}，至少 9）`)
    return issues
  }

  #qualityOk(course, input = null) {
    return this.#qualityIssues(course, input).length === 0
  }

  #planCheck(course, input) {
    const density = assessCourseDensity(course)
    return {
      targetLessons: input.lessonCount,
      actualLessons: (course.lessons ?? []).length,
      lessonMode: input.lessonCountMode,
      scenesPerLesson: density.lessons.map((item) => item.sceneCount),
      visibleCharsPerLesson: density.lessons.map((item) => item.visibleChars),
      inRange: density.inRange && (course.lessons ?? []).length === input.lessonCount,
      withinGuard: density.withinGuard && (course.lessons ?? []).length === input.lessonCount,
      bands: density.bands,
      guardBands: density.guardBands,
    }
  }

  async #persistNewCourse(course) {
    let summary = null
    await this.store.mutate((data) => {
      data.courses[course.id] = course
      this.#ensureProgress(data, course, true)
      data.meta.lastActiveCourseId = course.id
      summary = this.#summary(course, data)
    })
    return {
      courseId: course.id,
      course: structuredClone(course),
      summary,
      generation: structuredClone(course.generation),
    }
  }

  // ── public actions ───────────────────────────────────────────────────────

  async bootstrap() {
    return this.store.read((data) => {
      const courses = Object.values(data.courses).map((course) => this.#summary(course, data))
      courses.sort((a, b) => {
        const aTime = a.lastOpenedAt || a.createdAt
        const bTime = b.lastOpenedAt || b.createdAt
        return String(bTime).localeCompare(String(aTime))
      })
      const active = data.meta.lastActiveCourseId && data.courses[data.meta.lastActiveCourseId]
        ? data.meta.lastActiveCourseId
        : null
      return {
        model: this.ai.modelInfo(),
        stats: this.#stats(data),
        courses,
        lastActiveCourseId: active,
        plugin: { version: this.version, storage: 'local' },
      }
    })
  }

  async getCourse(params = {}) {
    const courseId = requireString(params.courseId, 'courseId', { max: 120 })
    return this.store.mutate((data) => {
      const course = this.#requireCourse(data, courseId)
      const progress = this.#ensureProgress(data, course, true)
      data.meta.lastActiveCourseId = courseId
      const attempts = this.#attemptsFor(data, courseId)
      const lastEvaluation = data.evaluations[courseId]?.latest ?? null
      const feedback = data.feedback[courseId] ?? null
      let evaluationStale = false
      if (lastEvaluation) {
        const analytics = buildCourseAnalytics(course, progress, attempts)
        const evidence = lastEvaluation.evidence ?? {}
        const newerAttempt = attempts.some((attempt) => String(attempt.createdAt) > String(lastEvaluation.createdAt))
        const newerFeedback = !!(feedback?.updatedAt && String(feedback.updatedAt) > String(lastEvaluation.createdAt))
        const attemptCountChanged = typeof evidence.attemptCount === 'number' && evidence.attemptCount !== attempts.length
        const completionChanged = typeof evidence.completionPercent === 'number' && Math.abs(Number(evidence.completionPercent) - Number(analytics.completionPercent)) > 0.05
        evaluationStale = newerAttempt || newerFeedback || attemptCountChanged || completionChanged
      }
      return {
        course: structuredClone(course),
        progress: structuredClone(progress),
        attempts: structuredClone(attempts),
        lastEvaluation: lastEvaluation ? structuredClone(lastEvaluation) : null,
        evaluationStale,
        tutorMessages: structuredClone(this.#tutorMessages(data, course)),
        feedback: feedback ? structuredClone(feedback) : null,
      }
    })
  }

  #sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  async #requestPlan(input, signal) {
    let lastError = null
    for (let attempt = 1; attempt <= MAX_PLAN_ATTEMPTS; attempt += 1) {
      if (signal?.aborted) throw abortError()
      try {
        const planned = await this.ai.completeJson({
          system: PLAN_SYSTEM,
          prompt: buildPlanPrompt(input),
          maxTokens: Number(this.config.planMaxTokens) || Math.min(8200, 2800 + input.lessonCount * 500),
          timeoutMs: Number(this.config.planTimeoutMs) || 90000,
          signal,
          purpose: 'openmaic-plan',
          validate: (value) => {
            if (!Array.isArray(value.lessons) || !value.lessons.length) throw new Error('规划结果缺少 lessons 数组。')
            if (value.lessons.length !== input.lessonCount) throw new Error(`规划结果必须正好包含 ${input.lessonCount} 节课（实际 ${value.lessons.length} 节）。`)
          },
        })
        return { plan: planned.value, source: 'ai' }
      } catch (error) {
        if (isAbortError(error) || signal?.aborted) throw abortError()
        lastError = describeAiError(error)
        this.logger?.warn?.(`[openmaic] 课程规划第 ${attempt} 次未成功：${lastError}`)
        if (attempt < MAX_PLAN_ATTEMPTS) {
          await this.#sleep(600)
          if (signal?.aborted) throw abortError()
        }
      }
    }
    this.logger?.warn?.(`[openmaic] 规划模型两次未返回可用大纲，改用本地结构化蓝图继续让 AI 扩写：${lastError}`)
    return { plan: buildFallbackPlan(input), source: 'local-fallback', error: lastError }
  }

  async #expandRange(input, plan, start, end, batchNo, batchCount, signal, allowSplit) {
    const expected = end - start
    let lastError = null
    for (let attempt = 1; attempt <= MAX_BATCH_ATTEMPTS; attempt += 1) {
      if (signal?.aborted) throw abortError()
      try {
        const expanded = await this.ai.completeJson({
          system: EXPAND_SYSTEM,
          prompt: buildExpandBatchPrompt(input, plan, { start, end, batchNo, batchCount }),
          maxTokens: Number(this.config.generationMaxTokens) || 8000,
          timeoutMs: Number(this.config.generationTimeoutMs) || 180000,
          signal,
          purpose: `openmaic-expand-${start + 1}-${end}`,
          validate: (value) => {
            if (!Array.isArray(value.lessons) || value.lessons.length !== expected) {
              throw new Error(`第 ${batchNo} 批必须正好返回 ${expected} 节课（实际 ${Array.isArray(value.lessons) ? value.lessons.length : 0} 节）。`)
            }
          },
        })
        return { provider: expanded.provider ?? null, model: expanded.model ?? null, lessons: expanded.value.lessons }
      } catch (error) {
        if (isAbortError(error) || signal?.aborted) throw abortError()
        lastError = describeAiError(error)
        this.logger?.warn?.(`[openmaic] 第 ${start + 1}–${end} 课扩写第 ${attempt} 次未成功：${lastError}`)
        if (attempt < MAX_BATCH_ATTEMPTS) {
          await this.#sleep(600)
          if (signal?.aborted) throw abortError()
        }
      }
    }
    if (allowSplit && expected > 1) {
      this.logger?.warn?.(`[openmaic] 第 ${start + 1}–${end} 课连续失败，拆成单课再试。`)
      let provider = null
      let model = null
      const lessons = []
      for (let index = start; index < end; index += 1) {
        const single = await this.#expandRange(input, plan, index, index + 1, batchNo, batchCount, signal, false)
        provider = single.provider ?? provider
        model = single.model ?? model
        lessons.push(...single.lessons)
      }
      return { provider, model, lessons }
    }
    throw new Error(`第 ${start + 1}–${end} 课扩写两次未成功：${lastError}`)
  }

  async #expandPlanWithAi(input, plan, signal, planSource) {
    const planLessons = Array.isArray(plan.lessons) ? plan.lessons : []
    if (!planLessons.length) throw new Error('课程规划没有返回任何课时。')
    if (planLessons.length !== input.lessonCount) {
      throw new Error(`课程规划必须正好有 ${input.lessonCount} 节课（当前 ${planLessons.length} 节）。`)
    }
    const batchCount = Math.ceil(planLessons.length / EXPAND_BATCH_SIZE)
    const assembled = {
      title: plan.title,
      subtitle: plan.subtitle,
      description: plan.description,
      tags: plan.tags,
      goals: plan.goals,
      estimatedMinutes: plan.estimatedMinutes,
      teacher: plan.teacher,
      classmates: plan.classmates,
      lessons: [],
    }
    let provider = null
    let model = null
    for (let start = 0, batchNo = 1; start < planLessons.length; start += EXPAND_BATCH_SIZE, batchNo += 1) {
      const end = Math.min(planLessons.length, start + EXPAND_BATCH_SIZE)
      const expanded = await this.#expandRange(input, plan, start, end, batchNo, batchCount, signal, true)
      provider = expanded.provider ?? provider
      model = expanded.model ?? model
      assembled.lessons.push(...expanded.lessons)
    }
    const course = normalizeCourse(assembled, {
      input,
      generation: {
        pipeline: 'plan-expand',
        mode: 'ai',
        planSource,
        provider,
        model,
        generatedAt: nowIso(),
        ...(input.referenceInfo?.references?.length ? { references: structuredClone(input.referenceInfo.references) } : {}),
        lessonPlan: structuredClone(input.lessonPlan),
      },
    })
    return course
  }

  async #generateWithAi(input, signal) {
    const modelInfo = typeof this.ai.modelInfo === 'function' ? this.ai.modelInfo() : { available: false }
    if (!modelInfo.available) throw new Error('当前没有可用的默认模型。')
    let planChoice = await this.#requestPlan(input, signal)
    let course = null
    let failure = null
    try {
      course = await this.#expandPlanWithAi(input, planChoice.plan, signal, planChoice.source)
    } catch (error) {
      if (isAbortError(error) || signal?.aborted) throw abortError()
      failure = describeAiError(error)
      this.logger?.warn?.(`[openmaic] 首轮 AI 规划扩写未成功：${failure}`)
    }
    const firstUsable = !!(course && this.#qualityOk(course, input))
    if (!firstUsable && planChoice.source === 'ai') {
      if (course) failure = `首轮课程未满足课时与结构要求：${this.#qualityIssues(course, input).join('；')}`
      this.logger?.warn?.('[openmaic] 首轮规划路线没有得到可用课程，使用本地兜底蓝图再次让 AI 扩写。')
      planChoice = { plan: buildFallbackPlan(input), source: 'local-fallback' }
      try {
        course = await this.#expandPlanWithAi(input, planChoice.plan, signal, planChoice.source)
      } catch (error) {
        if (isAbortError(error) || signal?.aborted) throw abortError()
        failure = describeAiError(error)
        this.logger?.warn?.(`[openmaic] 本地兜底蓝图扩写也未成功：${failure}`)
      }
    }
    if (course && this.#qualityOk(course, input)) {
      course.generation.planCheck = this.#planCheck(course, input)
      return course
    }
    if (course) failure = `生成的课程未满足课时与结构要求：${this.#qualityIssues(course, input).join('；')}`
    throw new Error(failure || 'AI 课程扩写未能完成。')
  }

  async generateCourse(params = {}, { signal, origin = 'rpc' } = {}) {
    if (!params || typeof params !== 'object' || Array.isArray(params)) fail('INVALID_ARGS', '生成参数格式无效。')
    const rawTopic = text(params.topic, '', 300)
    const hasUploads = Array.isArray(params.referenceFiles) && params.referenceFiles.length > 0
    const hasPaths = Array.isArray(params.referencePaths) && params.referencePaths.length > 0
    const hasPasted = typeof params.sourceText === 'string' && params.sourceText.trim().length > 0
    if (!rawTopic && !hasUploads && !hasPaths && !hasPasted) fail('INVALID_ARGS', '请填写想学的课程主题，或添加可读取的参考资料。')
    if (signal?.aborted) throw abortError()
    const docs = hasUploads || hasPaths
      ? await prepareReferenceInputs({
          files: Array.isArray(params.referenceFiles) ? params.referenceFiles : [],
          paths: hasPaths ? params.referencePaths : [],
          allowPaths: origin === 'tool',
          pdfPageRanges: params.pdfPageRanges,
        })
      : []
    if (signal?.aborted) throw abortError()
    const topic = rawTopic || suggestTopicFromDocs(docs, params.sourceText)
    if (!topic) fail('INVALID_ARGS', '请填写想学的课程主题，或添加包含可读内容的参考资料。')
    const input = normalizeGenerationInput({ ...params, topic })
    const referenceInfo = buildReferenceContext(docs)
    if (referenceInfo.references.length) input.referenceInfo = referenceInfo
    // Files add real volume after the initial parse; recalculate auto pacing now.
    input.lessonPlan = resolveLessonPlan(input)
    input.lessonCount = input.lessonPlan.lessons

    let course = null
    let aiFailure = null
    if (input.useAi) {
      const model = this.ai.modelInfo()
      if (model.available) {
        try {
          course = await this.#generateWithAi(input, signal)
        } catch (error) {
          if (isAbortError(error) || signal?.aborted) throw abortError()
          aiFailure = describeAiError(error)
          this.logger?.warn?.(`[openmaic] AI 课程生成失败，回退到离线模板：${aiFailure}`)
        }
      } else {
        aiFailure = '当前 DSH 没有可用的默认模型。'
      }
    }
    if (!course) {
      const raw = generateOfflineCourse(input)
      const referenceNote = input.referenceInfo?.references?.length
        ? ` 已读取参考资料 ${input.referenceInfo.references.map((ref) => `《${ref.name}》`).join('、')}（共 ${input.referenceInfo.totalCharacters.toLocaleString('en-US')} 字），但离线模板不会使用其中的具体正文。`
        : ''
      const warning = (input.useAi
        ? `${aiFailure ? `AI 生成未成功（${aiFailure}）。` : ''}已自动改用离线模板课程：它提供完整的学习框架，但内容并非针对「${input.topic}」实时生成。`
        : '本次按请求使用离线模板生成，未调用 AI。') + referenceNote
      course = normalizeCourse(raw, {
        input,
        generation: {
          pipeline: 'template',
          mode: 'offline',
          provider: null,
          model: null,
          generatedAt: nowIso(),
          warning,
          lessonPlan: structuredClone(input.lessonPlan),
          ...(input.referenceInfo?.references?.length ? { references: structuredClone(input.referenceInfo.references) } : {}),
        },
      })
    }
    course.generation.planCheck = this.#planCheck(course, input)
    return this.#persistNewCourse(course)
  }

  async createDemoCourse() {
    const raw = buildDemoCourseRaw()
    const input = {
      topic: raw.title,
      audience: '希望更高效地使用 AI 的学习者与知识工作者',
      goals: raw.goals,
      level: 'beginner',
      language: 'zh',
      lessonCount: raw.lessons.length,
      sourceText: '',
      useAi: false,
    }
    const course = normalizeCourse(raw, {
      input,
      generation: {
        pipeline: 'curated',
        mode: 'offline',
        provider: null,
        model: null,
        generatedAt: nowIso(),
        warning: '这是插件内置的示例课，不调用 AI；用于即刻体验完整课堂与评价流程。',
      },
    })
    return this.#persistNewCourse(course)
  }

  async deleteCourse(params = {}) {
    const courseId = requireString(params.courseId, 'courseId', { max: 120 })
    return this.store.mutate((data) => {
      this.#requireCourse(data, courseId)
      delete data.courses[courseId]
      delete data.progress[courseId]
      delete data.evaluations[courseId]
      delete data.tutorThreads[courseId]
      delete data.feedback[courseId]
      for (const [id, attempt] of Object.entries(data.attempts)) {
        if (attempt.courseId === courseId) delete data.attempts[id]
      }
      if (data.meta.lastActiveCourseId === courseId) {
        const remaining = Object.values(data.courses).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
        data.meta.lastActiveCourseId = remaining[0]?.id ?? null
      }
      return { deleted: true }
    })
  }

  async enrollCourse(params = {}) {
    const courseId = requireString(params.courseId, 'courseId', { max: 120 })
    return this.store.mutate((data) => {
      const course = this.#requireCourse(data, courseId)
      const progress = this.#ensureProgress(data, course, true)
      progress.updatedAt = nowIso()
      return { progress: structuredClone(progress) }
    })
  }

  async setSceneProgress(params = {}) {
    const courseId = requireString(params.courseId, 'courseId', { max: 120 })
    const sceneId = requireString(params.sceneId, 'sceneId', { max: 120 })
    const hasAny = ['status', 'note', 'bookmarked', 'checklist'].some((key) => params[key] !== undefined)
    if (!hasAny) fail('INVALID_ARGS', '至少需要提供 status、note、bookmarked 或 checklist 之一。')
    if (params.status !== undefined) requireOneOf(params.status, 'status', ['in_progress', 'completed'])
    if (params.note !== undefined && (typeof params.note !== 'string' || params.note.length > 6000)) fail('INVALID_ARGS', 'note 必须是不超过 6000 字的文本。')
    if (params.bookmarked !== undefined && typeof params.bookmarked !== 'boolean') fail('INVALID_ARGS', 'bookmarked 必须是布尔值。')
    if (params.checklist !== undefined && (!Array.isArray(params.checklist) || params.checklist.length > 60)) fail('INVALID_ARGS', 'checklist 必须是不超过 60 项的索引数组。')
    return this.store.mutate((data) => {
      const course = this.#requireCourse(data, courseId)
      const found = findScene(course, sceneId)
      if (!found) fail('NOT_FOUND', `找不到场景（${sceneId}）。`)
      const progress = this.#ensureProgress(data, course, false)
      if (params.status === 'completed' && !progress.completedSceneIds.includes(sceneId)) progress.completedSceneIds.push(sceneId)
      if (params.note !== undefined) {
        const note = params.note.trim()
        if (note) progress.notes[sceneId] = note
        else delete progress.notes[sceneId]
      }
      if (params.bookmarked !== undefined) {
        progress.bookmarkedSceneIds = progress.bookmarkedSceneIds.filter((id) => id !== sceneId)
        if (params.bookmarked) progress.bookmarkedSceneIds.push(sceneId)
      }
      if (params.checklist !== undefined) {
        const normalized = Array.from(new Set(params.checklist.filter((n) => Number.isInteger(n) && n >= 0 && n <= 50))).sort((a, b) => a - b)
        progress.checklists[sceneId] = normalized
      }
      progress.lastLessonId = found.lessonId
      progress.lastSceneId = sceneId
      progress.lastOpenedAt = progress.lastOpenedAt || nowIso()
      this.#recomputeProgress(course, progress)
      return { progress: structuredClone(progress) }
    })
  }

  async #gradeShortWithAi(course, found, response, { signal }) {
    const scene = found.scene
    const zh = course.language !== 'en'
    const rubricText = (scene.rubric ?? []).map((r, i) => `${i + 1}. ${r.criterion}（${zh ? '权重' : 'weight'} ${r.weight}）`).join('\n')
    const prompt = [
      zh ? '请批改 OpenMAIC 学堂的一道简答题。' : 'Grade one short-answer question in OpenMAIC Academy.',
      '',
      `${zh ? '课程' : 'Course'}：${course.title}`,
      `${zh ? '题目' : 'Question'}：${scene.prompt}`,
      `${zh ? '知识点' : 'Knowledge point'}：${scene.knowledgePoint}`,
      `${zh ? '满分' : 'Points'}：${scene.points}`,
      `${zh ? '参考回答' : 'Reference answer'}：${scene.referenceAnswer || '（无）'}`,
      `${zh ? '评分量规' : 'Rubric'}：`,
      rubricText || (zh ? '（无）' : '(none)'),
      '',
      zh ? '学习者回答：' : 'Learner answer:',
      '<<<',
      truncate(response.text, 5000),
      '>>>',
      '',
      zh
        ? '评分要求：只依据参考回答与量规，不引入额外知识门槛；表达不同但等价的答案应给分；不因长度或关键词堆砌给分；对部分正确给部分分。反馈要具体、温和，指出一个做得好的地方和最多两个最需要改进的地方。knowledgeGaps 只列真正缺失的知识点或能力，不要重复整段反馈。'
        : 'Scoring rules: use only the reference answer and rubric; accept equivalent wording; do not reward length or keyword stuffing; award partial credit. Feedback should be specific and kind, naming one strength and at most two improvements. List only genuine gaps in knowledgeGaps.',
      '',
      zh
        ? '只输出 JSON：{"score": 0到满分之间的数字, "criteria":[{"criterion":"量规原文","met":true,"note":"简短依据"}], "feedback":"面向学习者的反馈", "knowledgeGaps":["待加强的知识点"]}'
        : 'Return JSON only: {"score": number between 0 and full points, "criteria":[{"criterion":"rubric wording","met":true,"note":"short reason"}], "feedback":"learner-facing feedback", "knowledgeGaps":["gaps"]}',
    ].join('\n')
    const result = await this.ai.completeJson({
      system: zh
        ? '你是 OpenMAIC 学堂的课程评价助教，按量规公平评分，不因措辞风格或长度惩罚实质正确的回答。只输出合法 JSON。'
        : 'You are an assessment assistant at OpenMAIC Academy. Grade fairly against the rubric without penalising length or style. Return valid JSON only.',
      prompt,
      maxTokens: Number(this.config.gradingMaxTokens) || 1100,
      timeoutMs: Number(this.config.gradingTimeoutMs) || 60000,
      signal,
      purpose: 'openmaic-grade',
      repair: false,
    })
    return normalizeAiShortGrade(result.value, scene, { language: course.language })
  }

  async submitQuiz(params = {}, { signal } = {}) {
    const courseId = requireString(params.courseId, 'courseId', { max: 120 })
    const sceneId = requireString(params.sceneId, 'sceneId', { max: 120 })
    const snapshot = await this.store.read((data) => {
      const course = this.#requireCourse(data, courseId)
      const found = findScene(course, sceneId)
      if (!found) fail('NOT_FOUND', `找不到场景（${sceneId}）。`)
      if (found.scene.type !== 'quiz') fail('INVALID_ARGS', '只有测验场景可以提交作答。')
      return {
        course: structuredClone(course),
        found: { scene: structuredClone(found.scene), lessonId: found.lessonId, lessonTitle: found.lessonTitle },
        progress: data.progress[courseId] ? structuredClone(data.progress[courseId]) : null,
      }
    })
    const scene = snapshot.found.scene
    const response = {}
    let grade = null
    let warning = null
    const useAi = params.useAi !== false
    if (scene.questionType === 'short') {
      response.text = requireString(params.text, 'text', { min: 1, max: 5000 })
      if (useAi && this.ai.modelInfo().available) {
        try {
          grade = await this.#gradeShortWithAi(snapshot.course, snapshot.found, response, { signal })
        } catch (error) {
          if (isAbortError(error) || signal?.aborted) throw abortError()
          warning = `AI 评分暂不可用（${describeAiError(error)}），已用离线启发式评分。`
          this.logger?.warn?.(`[openmaic] 简答题 AI 评分失败，改用启发式：${describeAiError(error)}`)
        }
      }
      if (!grade) {
        grade = gradeShortHeuristic(scene, response, { language: snapshot.course.language })
        if (warning) grade.warning = warning
        else if (!useAi) grade.warning = '本次未启用 AI 评分，使用了离线启发式评分，仅供复习参考。'
      }
    } else {
      if (!Array.isArray(params.selectedOptionIds)) fail('INVALID_ARGS', '选择题需要提供 selectedOptionIds。')
      const validIds = new Set((scene.options ?? []).map((o) => o.id))
      const selected = Array.from(new Set(params.selectedOptionIds.map((x) => String(x).toUpperCase())))
      if (!selected.length || selected.some((id) => !validIds.has(id))) fail('INVALID_ARGS', '所选选项无效，请重新选择。')
      if (scene.questionType === 'single' && selected.length !== 1) fail('INVALID_ARGS', '单选题只能选择一个选项。')
      response.selectedOptionIds = selected.sort()
      grade = gradeObjective(scene, response, { language: snapshot.course.language })
    }

    return this.store.mutate((data) => {
      const course = this.#requireCourse(data, courseId)
      const found = findScene(course, sceneId)
      if (!found) fail('NOT_FOUND', `找不到场景（${sceneId}）。`)
      const progress = this.#ensureProgress(data, course, false)
      const attempt = {
        id: newId('att'),
        courseId,
        lessonId: found.lessonId,
        sceneId,
        knowledgePoint: scene.knowledgePoint,
        response,
        score: grade.score,
        maxScore: grade.maxScore,
        correct: grade.correct,
        feedback: grade.feedback,
        ...(grade.criteria ? { criteria: grade.criteria } : {}),
        knowledgeGaps: grade.knowledgeGaps ?? [],
        gradedBy: grade.gradedBy,
        ...(grade.warning ? { warning: grade.warning } : {}),
        createdAt: nowIso(),
      }
      data.attempts[attempt.id] = attempt
      if (!progress.completedSceneIds.includes(sceneId)) progress.completedSceneIds.push(sceneId)
      progress.lastLessonId = found.lessonId
      progress.lastSceneId = sceneId
      progress.lastOpenedAt = progress.lastOpenedAt || nowIso()
      data.meta.lastActiveCourseId = courseId
      this.#recomputeProgress(course, progress)
      const best = Math.max(0, ...this.#attemptsFor(data, courseId).filter((a) => a.sceneId === sceneId).map(attemptPercent))
      return {
        attempt: structuredClone(attempt),
        progress: structuredClone(progress),
        bestScore: Math.round(best),
        evaluationStale: true,
      }
    })
  }

  async askTutor(params = {}, { signal } = {}) {
    const courseId = requireString(params.courseId, 'courseId', { max: 120 })
    const message = requireString(params.message, 'message', { min: 1, max: 4000 })
    const role = params.role === undefined || params.role === null || params.role === '' ? 'teacher' : requireOneOf(params.role, 'role', ['teacher', 'classmate'])
    const requestedMode = params.mode === undefined || params.mode === null || params.mode === '' ? 'auto' : requireOneOf(params.mode, 'mode', ['auto', 'explain', 'socratic', 'hint', 'debrief'])
    const snapshot = await this.store.read((data) => {
      const course = this.#requireCourse(data, courseId)
      return {
        course: structuredClone(course),
        progress: data.progress[courseId] ? structuredClone(data.progress[courseId]) : null,
        attempts: structuredClone(this.#attemptsFor(data, courseId)),
        thread: structuredClone(data.tutorThreads[courseId] ?? []),
      }
    })
    const { course, progress, attempts, thread } = snapshot
    let scene = null
    if (params.sceneId) {
      const found = findScene(course, String(params.sceneId))
      if (!found) fail('NOT_FOUND', `找不到场景（${params.sceneId}）。`)
      scene = found.scene
    } else if (params.lessonId) {
      const lesson = course.lessons.find((l) => l.id === String(params.lessonId))
      if (!lesson) fail('NOT_FOUND', `找不到课时（${params.lessonId}）。`)
      scene = lesson.scenes?.[0] ?? null
    } else if (progress?.lastSceneId) {
      scene = findScene(course, progress.lastSceneId)?.scene ?? null
    }
    if (!scene) scene = course.lessons[0]?.scenes?.[0] ?? null
    const sceneAttempts = scene ? attempts.filter((a) => a.sceneId === scene.id) : []
    const mode = requestedMode === 'auto' ? (scene?.type === 'quiz' && sceneAttempts.length === 0 ? 'socratic' : 'explain') : requestedMode
    const mates = course.classmates?.length ? course.classmates : defaultClassmates(course.language)
    let classmate = null
    if (role === 'classmate') {
      const previousClassmates = thread.filter((m) => m.speaker === 'classmate').length
      classmate = (params.classmateId && mates.find((m) => m.id === params.classmateId)) || mates[previousClassmates % mates.length]
    }
    const speakerName = role === 'classmate' ? classmate.name : course.teacher.name
    const built = buildTutorPrompt({
      course,
      progress: progress ?? { completedSceneIds: [], lastSceneId: params.sceneId ?? null, lastLessonId: params.lessonId ?? null },
      scene,
      attempts,
      role,
      mode,
      classmate,
      thread,
      message,
      language: course.language,
    })
    let replyText = ''
    let modelUsed = 'ai'
    let warning = null
    if (this.ai.modelInfo().available) {
      try {
        const result = await this.ai.completeText({
          system: built.system,
          prompt: built.prompt,
          maxTokens: Number(this.config.tutorMaxTokens) || 1400,
          timeoutMs: Number(this.config.tutorTimeoutMs) || 60000,
          signal,
          purpose: 'openmaic-tutor',
        })
        replyText = result.text.trim()
        if (!replyText) throw new Error('AI 助教返回了空回复。')
      } catch (error) {
        if (isAbortError(error) || signal?.aborted) throw abortError()
        warning = `AI 助教暂不可用：${describeAiError(error)}`
        modelUsed = 'offline'
        this.logger?.warn?.(`[openmaic] 助教 AI 调用失败，改用离线引导：${describeAiError(error)}`)
      }
    } else {
      warning = '当前没有可用的 AI 模型。'
      modelUsed = 'offline'
    }
    if (!replyText) {
      replyText = buildOfflineTutorReply({ course, scene, role, mode, classmate, language: course.language, warning })
    }

    return this.store.mutate((data) => {
      const storedCourse = this.#requireCourse(data, courseId)
      const now = nowIso()
      const userMessage = {
        id: newId('msg'),
        role: 'user',
        speaker: 'student',
        speakerName: storedCourse.language === 'en' ? 'Me' : '我',
        text: message,
        mode: null,
        sceneId: scene?.id ?? null,
        createdAt: now,
      }
      const assistantMessage = {
        id: newId('msg'),
        role: 'assistant',
        speaker: role,
        speakerName,
        text: replyText,
        mode,
        sceneId: scene?.id ?? null,
        createdAt: nowIso(),
        modelUsed,
        ...(warning ? { warning } : {}),
      }
      const list = Array.isArray(data.tutorThreads[courseId]) ? data.tutorThreads[courseId] : []
      list.push(userMessage, assistantMessage)
      data.tutorThreads[courseId] = list.slice(-80)
      data.meta.lastActiveCourseId = courseId
      return {
        reply: structuredClone(assistantMessage),
        messages: structuredClone(this.#tutorMessages(data, storedCourse)),
      }
    })
  }

  async #evaluateWithAi(course, progress, attempts, feedback, local, { signal }) {
    const zh = course.language !== 'en'
    const recentAttempts = attempts.slice(0, 16).map((a) => {
      const found = findScene(course, a.sceneId)
      const answer = a.response?.text ?? (a.response?.selectedOptionIds ?? []).join(', ')
      return `- ${found?.scene.title ?? a.sceneId}（${a.knowledgePoint}）：${a.score}/${a.maxScore}；${zh ? '作答' : 'Answer'}：${truncate(answer, 300)}；${zh ? '反馈' : 'Feedback'}：${truncate(a.feedback, 350)}；${zh ? '知识缺口' : 'Gaps'}：${(a.knowledgeGaps ?? []).join('、') || '—'}`
    })
    const lessonList = (course.lessons ?? []).map((l, i) => `${i + 1}. ${l.title} (id: ${l.id}) — ${l.objectives?.join('；') ?? ''}`).join('\n')
    const prompt = [
      zh ? '请基于以下学习证据，生成一份课程学情评价。' : 'Produce a learning evaluation from the evidence below.',
      '',
      `${zh ? '课程' : 'Course'}：${course.title} — ${course.subtitle}`,
      `${zh ? '目标' : 'Goals'}：${(course.goals ?? []).join('；')}`,
      '',
      `${zh ? '课时结构' : 'Lessons'}：`,
      lessonList,
      '',
      `${zh ? '学习进度' : 'Progress'}：${local.evidence.completionPercent}% ${zh ? '场景完成' : 'of scenes'}；${local.evidence.lessonsCompleted}/${local.evidence.lessonCount} ${zh ? '课时完成' : 'lessons'}；${local.evidence.attemptCount} ${zh ? '次测验提交' : 'quiz attempts'}；${zh ? '测验最佳成绩平均' : 'avg best quiz score'}：${local.evidence.averageScore ?? '—'}`,
      '',
      `${zh ? '知识点掌握（最佳百分比）' : 'Mastery by knowledge point (best %)'}：`,
      local.evidence.mastery.length ? local.evidence.mastery.map((m) => `- ${m.knowledgePoint}：${m.bestPercent}%（${m.attempts} ${zh ? '次' : 'attempts'}）`).join('\n') : (zh ? '（尚无测验）' : '(no quizzes yet)'),
      '',
      `${zh ? '最近测验证据' : 'Recent quiz evidence'}：`,
      recentAttempts.length ? recentAttempts.join('\n') : (zh ? '（尚无）' : '(none)'),
      '',
      `${zh ? '学习者课程反馈' : 'Learner feedback'}：${feedback ? `${feedback.rating}/5；${feedback.difficulty ? ({ too_easy: zh ? '偏简单' : 'too easy', just_right: zh ? '刚好' : 'just right', too_hard: zh ? '偏难' : 'too hard' }[feedback.difficulty] ?? feedback.difficulty) : (zh ? '未填写' : 'not provided')}；${feedback.comment || '—'}` : (zh ? '未填写' : 'not provided')}`,
      '',
      `${zh ? '本地统计基线' : 'Local baseline'}：`,
      JSON.stringify({ overallScore: local.overallScore, criteria: local.criteria, summary: local.summary, strengths: local.strengths, gaps: local.gaps, nextSteps: local.nextSteps, recommendedLessonId: local.recommendedLessonId }),
      '',
      zh ? '要求：' : 'Requirements:',
      zh
        ? '1. 只依据以上证据判断，不编造未出现的记录，不做人格或心理诊断。2. 总分 0–100 要与证据匹配，不要机械照抄基线；评价要具体、面向下一步、温和。3. criteria 必须恰好包含四个 id：concept（概念掌握）、progress（学习推进）、application（应用与探究）、reflection（反思与迁移），每项 score 0–100 并给一句具体 comment。4. gaps 最多 4 条，每条有 knowledgePoint、evidence、suggestion。5. recommendedLessonId 必须是上面列出的某个真实 id；如果没有合适项则用 null 或基线值。6. strengths 最多 4 条，nextSteps 最多 4 条，teacherNote 2–3 句。7. 使用课程语言。'
        : '1. Ground every judgement in the evidence above; never invent records or diagnose personality. 2. overallScore (0–100) must fit the evidence; be specific, kind and next-step oriented. 3. criteria must contain exactly four ids: concept, progress, application, reflection, each with score 0–100 and a concrete comment. 4. gaps: at most 4, each with knowledgePoint, evidence, suggestion. 5. recommendedLessonId must be a real lesson id listed above or null. 6. strengths <=4, nextSteps <=4, teacherNote 2–3 sentences. 7. Use the course language.',
      '',
      zh
        ? '只输出 JSON：{"overallScore":0-100,"level":"excellent|good|developing|starting","summary":"...","criteria":[{"id":"concept","score":0,"comment":"..."}],"strengths":["..."],"gaps":[{"knowledgePoint":"...","evidence":"...","suggestion":"..."}],"nextSteps":["..."],"recommendedLessonId":"...","teacherNote":"..."}'
        : 'Return JSON only: {"overallScore":0-100,"level":"excellent|good|developing|starting","summary":"...","criteria":[{"id":"concept","score":0,"comment":"..."}],"strengths":["..."],"gaps":[{"knowledgePoint":"...","evidence":"...","suggestion":"..."}],"nextSteps":["..."],"recommendedLessonId":"...","teacherNote":"..."}',
    ].join('\n')
    const result = await this.ai.completeJson({
      system: zh
        ? '你是 OpenMAIC 学堂经验丰富的学情评价教练。你只基于给出的真实学习证据作判断，不夸耀、不恐吓、不编造，不使用“落后生”等标签。你只输出合法 JSON。'
        : 'You are an experienced learning evaluation coach at OpenMAIC Academy. Ground every judgement in the supplied evidence; never shame, exaggerate or fabricate. Return valid JSON only.',
      prompt,
      maxTokens: Number(this.config.evaluationMaxTokens) || 1600,
      timeoutMs: Number(this.config.evaluationTimeoutMs) || 70000,
      signal,
      purpose: 'openmaic-evaluation',
      validate: (value) => {
        if (!Number.isFinite(Number(value.overallScore))) throw new Error('缺少有效的 overallScore。')
      },
    })
    return normalizeAiEvaluation(result.value, course, local, { provider: result.provider ?? null, model: result.model ?? null })
  }

  async evaluateCourse(params = {}, { signal } = {}) {
    const courseId = requireString(params.courseId, 'courseId', { max: 120 })
    const useAi = params.useAi !== false
    const snapshot = await this.store.read((data) => {
      const course = this.#requireCourse(data, courseId)
      const progress = data.progress[courseId]
        ? structuredClone(data.progress[courseId])
        : { courseId, enrolledAt: nowIso(), ...structuredClone(DEFAULT_PROGRESS_FIELDS), updatedAt: nowIso() }
      this.#sanitizeProgress(course, progress)
      return {
        course: structuredClone(course),
        progress,
        attempts: structuredClone(this.#attemptsFor(data, courseId)),
        feedback: data.feedback[courseId] ? structuredClone(data.feedback[courseId]) : null,
      }
    })
    const { course, progress, attempts, feedback } = snapshot
    const local = buildLocalEvaluation(course, progress, attempts, feedback, { language: course.language })
    let evaluation = local
    if (useAi) {
      if (this.ai.modelInfo().available) {
        try {
          evaluation = await this.#evaluateWithAi(course, progress, attempts, feedback, local, { signal })
        } catch (error) {
          if (isAbortError(error) || signal?.aborted) throw abortError()
          evaluation = { ...local, warning: `AI 学情评估暂不可用，已返回本地统计评估。(${describeAiError(error)})` }
          this.logger?.warn?.(`[openmaic] AI 学情评估失败，改用本地评估：${describeAiError(error)}`)
        }
      } else {
        evaluation = { ...local, warning: '当前没有可用的 AI 模型，已返回本地统计评估。' }
      }
    }
    return this.store.mutate((data) => {
      const storedCourse = this.#requireCourse(data, courseId)
      const p = this.#ensureProgress(data, storedCourse, false)
      const previous = data.evaluations[courseId]
      const history = Array.isArray(previous?.history) ? [...previous.history] : []
      if (previous?.latest) history.push(previous.latest)
      data.evaluations[courseId] = {
        latest: { ...evaluation, courseId },
        history: history.slice(-5),
      }
      data.meta.lastActiveCourseId = courseId
      return { evaluation: structuredClone(data.evaluations[courseId].latest), progress: structuredClone(p) }
    })
  }

  async submitFeedback(params = {}) {
    const courseId = requireString(params.courseId, 'courseId', { max: 120 })
    const ratingNumber = typeof params.rating === 'number' ? params.rating : Number(params.rating)
    if (!Number.isInteger(ratingNumber) || ratingNumber < 1 || ratingNumber > 5) fail('INVALID_ARGS', 'rating 必须是 1 到 5 的整数。')
    if (params.difficulty !== undefined && params.difficulty !== null && params.difficulty !== '') {
      requireOneOf(params.difficulty, 'difficulty', ['too_easy', 'just_right', 'too_hard'])
    }
    if (params.comment !== undefined && (typeof params.comment !== 'string' || params.comment.length > 1500)) fail('INVALID_ARGS', 'comment 必须是不超过 1500 字的文本。')
    return this.store.mutate((data) => {
      this.#requireCourse(data, courseId)
      const feedback = {
        courseId,
        rating: ratingNumber,
        difficulty: params.difficulty || null,
        comment: typeof params.comment === 'string' ? params.comment.trim() : '',
        updatedAt: nowIso(),
      }
      data.feedback[courseId] = feedback
      return { feedback: structuredClone(feedback) }
    })
  }

  async getArchive() {
    return this.store.read((data) => {
      const titleOf = (courseId) => data.courses[courseId]?.title ?? '已删除的课程'
      const evaluations = Object.values(data.evaluations)
        .map((item) => item?.latest)
        .filter(Boolean)
        .map((evaluation) => ({ ...structuredClone(evaluation), courseTitle: titleOf(evaluation.courseId) }))
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      const attempts = Object.values(data.attempts)
        .filter((attempt) => data.courses[attempt.courseId])
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, 50)
        .map((attempt) => {
          const course = data.courses[attempt.courseId]
          const found = findScene(course, attempt.sceneId)
          return { ...structuredClone(attempt), courseTitle: course.title, sceneTitle: found?.scene.title ?? '已删除的场景' }
        })
      const feedback = Object.values(data.feedback)
        .filter((item) => data.courses[item.courseId])
        .map((item) => ({ ...structuredClone(item), courseTitle: titleOf(item.courseId) }))
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
      return { evaluations, attempts, feedback, stats: this.#stats(data) }
    })
  }

  async dispatch(action, params = {}, options = {}) {
    if (typeof action !== 'string' || !action) fail('INVALID_ARGS', '缺少 action。')
    if (params === undefined || params === null) params = {}
    if (typeof params !== 'object' || Array.isArray(params)) fail('INVALID_ARGS', 'params 必须是对象。')
    switch (action) {
      case 'bootstrap': return this.bootstrap()
      case 'get_course': return this.getCourse(params)
      case 'generate_course': return this.generateCourse(params, { signal: options.signal, origin: options.origin })
      case 'create_demo_course': return this.createDemoCourse()
      case 'delete_course': return this.deleteCourse(params)
      case 'enroll_course': return this.enrollCourse(params)
      case 'set_scene_progress': return this.setSceneProgress(params)
      case 'submit_quiz': return this.submitQuiz(params, { signal: options.signal })
      case 'ask_tutor': return this.askTutor(params, { signal: options.signal })
      case 'evaluate_course': return this.evaluateCourse(params, { signal: options.signal })
      case 'submit_feedback': return this.submitFeedback(params)
      case 'get_archive': return this.getArchive()
      default: fail('INVALID_ARGS', `未知的 action：${action}`)
    }
  }
}
