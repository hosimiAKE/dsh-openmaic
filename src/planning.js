/**
 * Lesson pacing for the OpenMAIC course studio.
 *
 * "Information density" is deliberately operationalised instead of pretending
 * to measure Shannon entropy of a lesson. The planning proxy is the amount of
 * reference material plus explicit learning goals allocated to each lesson;
 * the output proxy is scenes per lesson and visible on-screen/teaching text.
 * Both bands are broad enough for different subjects while still preventing
 * very short lessons and bloated, padded ones.
 */

export const LESSON_BOUNDS = Object.freeze({
  minLessons: 3,
  maxLessons: 12,
  autoMinLessons: 4,
  autoMaxLessons: 12,
  minScenesPerLesson: 4,
  maxScenesPerLesson: 6,
  targetSourceCharsPerLesson: Object.freeze({ min: 2200, max: 4800, target: 3200 }),
  targetVisibleCharsPerLesson: Object.freeze({ min: 900, max: 3600, target: 1800 }),
  hardVisibleCharsPerLesson: Object.freeze({ min: 550, max: 5000 }),
  goalEquivalenceChars: 250,
})

function clampInteger(value, min, max) {
  return Math.max(min, Math.min(max, Math.round(Number(value))))
}

/** Parse `lessonCount` from UI/Agent input. Missing or "auto" means content-driven. */
export function normalizeLessonCountRequest(raw) {
  if (raw === undefined || raw === null || raw === '' || raw === 'auto' || raw === '自动') {
    return { mode: 'auto', requested: 'auto', explicit: null }
  }
  const value = typeof raw === 'string' ? Number(raw.trim()) : Number(raw)
  if (!Number.isFinite(value)) {
    return { mode: 'auto', requested: 'auto', explicit: null }
  }
  const fixed = clampInteger(value, LESSON_BOUNDS.minLessons, LESSON_BOUNDS.maxLessons)
  return { mode: 'fixed', requested: fixed, explicit: fixed }
}

function sourceCharacters(input = {}) {
  const pasted = String(input.sourceText ?? '').trim().length
  const fromFiles = Number(input.referenceInfo?.totalCharacters)
  if (Number.isFinite(fromFiles) && fromFiles > 0) return pasted + Math.round(fromFiles)
  return pasted + String(input.referenceText ?? '').trim().length
}

export function autoLessonCountForLoad(loadUnits) {
  const units = Math.max(0, Number(loadUnits) || 0)
  return clampInteger(units / LESSON_BOUNDS.targetSourceCharsPerLesson.target, LESSON_BOUNDS.autoMinLessons, LESSON_BOUNDS.autoMaxLessons)
}

/**
 * Resolve the final lesson count and the density bands used in prompts and gates.
 * `mode: 'auto'` lets extracted reference volume choose a number from 4 to 12.
 */
export function resolveLessonPlan(input = {}) {
  const sourceChars = sourceCharacters(input)
  const goalCount = Array.isArray(input.goals) ? input.goals.length : 0
  const loadUnits = sourceChars + goalCount * LESSON_BOUNDS.goalEquivalenceChars
  const hasExplicitCount = input.lessonCountMode === 'fixed' || (input.lessonCountMode === undefined && input.lessonCount !== undefined && input.lessonCount !== null && input.lessonCount !== '' && Number.isFinite(Number(input.lessonCount)))
  const requested = normalizeLessonCountRequest(hasExplicitCount ? input.lessonCount : 'auto')
  const mode = requested.mode
  const lessons = mode === 'fixed'
    ? clampInteger(input.lessonCount ?? requested.explicit ?? LESSON_BOUNDS.minLessons, LESSON_BOUNDS.minLessons, LESSON_BOUNDS.maxLessons)
    : autoLessonCountForLoad(loadUnits)
  const averageSourceCharsPerLesson = sourceChars > 0 ? Math.round(sourceChars / lessons) : null
  let densityStatus = 'topic-led'
  if (sourceChars > 0) {
    if (averageSourceCharsPerLesson > LESSON_BOUNDS.targetSourceCharsPerLesson.max) densityStatus = 'heavy'
    else if (averageSourceCharsPerLesson < LESSON_BOUNDS.targetSourceCharsPerLesson.min) densityStatus = 'light'
    else densityStatus = 'balanced'
  }
  let rationale
  if (mode === 'fixed') {
    rationale = `按指定安排 ${lessons} 课时；每课时目标 ${LESSON_BOUNDS.minScenesPerLesson}–${LESSON_BOUNDS.maxScenesPerLesson} 幕，练习与讲解交替。`
  } else if (sourceChars <= 0) {
    rationale = `未提供长参考资料：按主题深度默认安排 ${lessons} 课时，每课时 ${LESSON_BOUNDS.minScenesPerLesson}–${LESSON_BOUNDS.maxScenesPerLesson} 幕，避免课程过短。`
  } else if (densityStatus === 'heavy') {
    rationale = `参考资料约 ${sourceChars.toLocaleString('en-US')} 字，已到 ${LESSON_BOUNDS.autoMaxLessons} 课时上限；每课平均约 ${averageSourceCharsPerLesson.toLocaleString('en-US')} 字，高于目标区间，生成时会按比例节选正文。`
  } else if (densityStatus === 'light') {
    rationale = `参考资料约 ${sourceChars.toLocaleString('en-US')} 字，自动安排 ${lessons} 课时（保底 ${LESSON_BOUNDS.autoMinLessons} 课时）；每课平均约 ${averageSourceCharsPerLesson.toLocaleString('en-US')} 字。`
  } else {
    rationale = `参考资料约 ${sourceChars.toLocaleString('en-US')} 字，按每课约 ${LESSON_BOUNDS.targetSourceCharsPerLesson.target} 字自动安排 ${lessons} 课时；每课平均约 ${averageSourceCharsPerLesson.toLocaleString('en-US')} 字，处于 ${LESSON_BOUNDS.targetSourceCharsPerLesson.min}–${LESSON_BOUNDS.targetSourceCharsPerLesson.max} 字目标区间。`
  }
  return {
    mode,
    requested: mode === 'fixed' ? lessons : 'auto',
    lessons,
    sourceChars,
    goalCount,
    loadUnits,
    averageSourceCharsPerLesson,
    densityStatus,
    rationale,
    bands: {
      scenesPerLesson: [LESSON_BOUNDS.minScenesPerLesson, LESSON_BOUNDS.maxScenesPerLesson],
      sourceCharsPerLesson: [LESSON_BOUNDS.targetSourceCharsPerLesson.min, LESSON_BOUNDS.targetSourceCharsPerLesson.max],
      visibleCharsPerLesson: [LESSON_BOUNDS.targetVisibleCharsPerLesson.min, LESSON_BOUNDS.targetVisibleCharsPerLesson.max],
    },
  }
}

const NON_CONTENT_KEYS = new Set([
  'id', 'type', 'questionType', 'correctOptionIds', 'points', 'weight', 'order', 'createdAt', 'updatedAt',
  'durationMinutes', 'estimatedMinutes', 'gradedBy', 'criteria', 'knowledgeGaps', 'warning', 'modelUsed',
])

function visibleText(value, key = '') {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map((item) => visibleText(item, key)).filter(Boolean).join(' ')
  if (!value || typeof value !== 'object') return ''
  const parts = []
  for (const [childKey, child] of Object.entries(value)) {
    if (NON_CONTENT_KEYS.has(childKey)) continue
    if (childKey === 'options') {
      parts.push((Array.isArray(child) ? child : []).map((option) => (typeof option === 'string' ? option : option?.text || '')).join(' '))
      continue
    }
    parts.push(visibleText(child, childKey))
  }
  return parts.filter(Boolean).join(' ')
}

/** Count non-whitespace visible text: a cheap, explainable depth proxy. */
export function countVisibleChars(value) {
  return (visibleText(value).match(/\S/g) || []).length
}

/** Evaluate the generated lesson structure against the pacing bands. */
export function assessCourseDensity(course) {
  const lessons = (course?.lessons ?? []).map((lesson, index) => {
    const scenes = Array.isArray(lesson.scenes) ? lesson.scenes : []
    const visibleChars = countVisibleChars(scenes)
    const interactiveScenes = scenes.filter((scene) => scene.type !== 'slide').length
    return {
      index: index + 1,
      lessonId: lesson.id,
      title: lesson.title,
      sceneCount: scenes.length,
      visibleChars,
      interactiveScenes,
      scenesInRange: scenes.length >= LESSON_BOUNDS.minScenesPerLesson && scenes.length <= LESSON_BOUNDS.maxScenesPerLesson,
    }
  })
  const targetInRange = lessons.length > 0 && lessons.every((item) => item.scenesInRange && item.visibleChars >= LESSON_BOUNDS.targetVisibleCharsPerLesson.min && item.visibleChars <= LESSON_BOUNDS.targetVisibleCharsPerLesson.max)
  const withinGuard = lessons.length > 0 && lessons.every((item) => item.scenesInRange && item.visibleChars >= LESSON_BOUNDS.hardVisibleCharsPerLesson.min && item.visibleChars <= LESSON_BOUNDS.hardVisibleCharsPerLesson.max)
  return {
    lessons,
    inRange: targetInRange,
    withinGuard,
    bands: {
      scenesPerLesson: [LESSON_BOUNDS.minScenesPerLesson, LESSON_BOUNDS.maxScenesPerLesson],
      visibleCharsPerLesson: [LESSON_BOUNDS.targetVisibleCharsPerLesson.min, LESSON_BOUNDS.targetVisibleCharsPerLesson.max],
    },
    guardBands: {
      scenesPerLesson: [LESSON_BOUNDS.minScenesPerLesson, LESSON_BOUNDS.maxScenesPerLesson],
      visibleCharsPerLesson: [LESSON_BOUNDS.hardVisibleCharsPerLesson.min, LESSON_BOUNDS.hardVisibleCharsPerLesson.max],
    },
  }
}
