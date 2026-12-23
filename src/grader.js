import { clampNumber, newId, nowIso, round, stringList, text, truncate } from './utils.js'

const EN_STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'your', 'you', 'are', 'into', 'can', 'will', 'not', 'but', 'have', 'has',
  'its', 'their', 'they', 'them', 'than', 'then', 'when', 'what', 'which', 'would', 'could', 'should', 'about', 'more', 'most',
  'some', 'such', 'only', 'also', 'just', 'very', 'been', 'being', 'were', 'was', 'how', 'why', 'who', 'all', 'any', 'may',
])

export function flattenScenes(course) {
  const out = []
  for (const [lessonIndex, lesson] of (course?.lessons ?? []).entries()) {
    for (const [sceneIndex, scene] of (lesson.scenes ?? []).entries()) {
      out.push({ lesson, lessonIndex, lessonId: lesson.id, lessonTitle: lesson.title, scene, sceneIndex })
    }
  }
  return out
}

export function findScene(course, sceneId) {
  for (const [lessonIndex, lesson] of (course?.lessons ?? []).entries()) {
    for (const [sceneIndex, scene] of (lesson.scenes ?? []).entries()) {
      if (scene.id === sceneId) return { lesson, lessonIndex, lessonId: lesson.id, lessonTitle: lesson.title, scene, sceneIndex }
    }
  }
  return null
}

export function quizScenesOf(course) {
  return flattenScenes(course)
    .filter((item) => item.scene.type === 'quiz')
    .map((item) => ({
      ...item,
      knowledgePoint: item.scene.knowledgePoint || '核心理解',
    }))
}

export function attemptPercent(attempt) {
  const max = Number(attempt?.maxScore)
  const score = Number(attempt?.score)
  if (!Number.isFinite(score) || !Number.isFinite(max) || max <= 0) return 0
  return round(clampNumber((score / max) * 100, 0, 100), 1)
}

export function gradeObjective(scene, response, { language = 'zh' } = {}) {
  const selected = Array.from(new Set((response.selectedOptionIds ?? []).map((x) => String(x).toUpperCase()))).sort()
  const correctIds = Array.from(new Set((scene.correctOptionIds ?? []).map((x) => String(x).toUpperCase()))).sort()
  const isCorrect = selected.length === correctIds.length && selected.every((id, index) => id === correctIds[index])
  const score = isCorrect ? scene.points : 0
  const correctText = correctIds.join('、')
  let feedback
  if (language === 'en') {
    feedback = isCorrect
      ? `Correct! ${scene.explanation}`
      : `Not quite. The correct answer is ${correctText}. ${scene.explanation}`
  } else {
    feedback = isCorrect
      ? `回答正确！${scene.explanation}`
      : `还差一点。正确答案是 ${correctText}。${scene.explanation}`
  }
  return {
    score,
    maxScore: scene.points,
    correct: isCorrect,
    feedback,
    criteria: undefined,
    knowledgeGaps: isCorrect ? [] : [scene.knowledgePoint || '核心理解'],
    gradedBy: 'deterministic',
  }
}

function termsFrom(input, language) {
  const s = String(input ?? '').toLowerCase()
  const terms = new Set()
  if (language === 'en' || /^[\x00-\x7F\s\p{P}]+$/u.test(s)) {
    for (const word of s.match(/[a-z][a-z'-]{2,}/g) ?? []) {
      if (!EN_STOPWORDS.has(word)) terms.add(word)
    }
  }
  for (const run of s.match(/[\u3400-\u9fff]+/g) ?? []) {
    if (run.length === 1) terms.add(run)
    for (let i = 0; i < run.length - 1; i++) terms.add(run.slice(i, i + 2))
  }
  return terms
}

function overlapCount(a, b) {
  let hit = 0
  for (const term of a) if (b.has(term)) hit++
  return hit
}

/**
 * Transparent fallback grader for short answers when no model is available.
 * It is intentionally conservative and labels itself as heuristic everywhere.
 */
export function gradeShortHeuristic(scene, response, { language = 'zh' } = {}) {
  const answer = text(response.text, '', 5000)
  const reference = scene.referenceAnswer || scene.explanation || ''
  const responseTerms = termsFrom(answer, language)
  const referenceTerms = termsFrom(reference, language)
  const keyLimit = Math.min(referenceTerms.size, language === 'en' ? 24 : 40)
  const referenceKeys = Array.from(referenceTerms).slice(0, Math.max(1, keyLimit))
  const matched = referenceKeys.filter((term) => responseTerms.has(term)).length
  const coverage = referenceKeys.length ? matched / referenceKeys.length : 0
  const minLen = language === 'en' ? 45 : 28
  const lengthScore = clampNumber(answer.length / minLen, 0, 1)
  const percent = clampNumber(0.38 * lengthScore + 0.62 * Math.min(1, coverage * 2.2), 0, 0.96)
  const scoreValue = answer.length < 2 ? 0 : Math.max(0.5, scene.points * percent)
  const score = round(Math.min(scene.points, scoreValue), 1)
  const pct = scene.points > 0 ? (score / scene.points) * 100 : 0
  const criteria = (scene.rubric ?? []).map((item, index) => {
    const criterionTerms = termsFrom(item.criterion, language)
    const matchedCriterion = overlapCount(criterionTerms, responseTerms) > 0
    const met = pct >= 60 && (matchedCriterion || answer.length >= minLen || index === 0)
    return {
      criterion: item.criterion,
      met,
      note: language === 'en'
        ? (met ? 'Heuristic check: relevant wording or sufficient detail was found.' : 'Heuristic check could not confirm this criterion; compare with the reference answer.')
        : (met ? '离线启发式检查：回答中出现了相关表述或细节较充分。' : '离线启发式检查未能确认这一要点，请对照参考回答自检。'),
    }
  })
  const gaps = pct >= 60 ? [] : [scene.knowledgePoint || (language === 'en' ? 'Core understanding' : '核心理解')]
  const warning = language === 'en'
    ? 'AI grading is unavailable. This attempt was scored by an offline keyword/length heuristic and is for reference only.'
    : 'AI 评分暂不可用。本次为基于参考要点覆盖度与回答完整度的离线启发式评分，仅供复习参考。'
  const feedback = language === 'en'
    ? `A transparent offline heuristic scored this answer at ${score}/${scene.points}. Reference points: ${truncate(reference, 420)}`
    : `离线启发式评分为 ${score}/${scene.points}。参考回答的要点是：${truncate(reference, 420)}`
  return {
    score,
    maxScore: scene.points,
    correct: pct >= 60,
    feedback,
    criteria,
    knowledgeGaps: gaps,
    gradedBy: 'heuristic',
    warning,
  }
}

function numericScore(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const m = value.trim().match(/^(-?\d+(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?))?$/)
    if (m) return Number(m[2]) ? (Number(m[1]) / Number(m[2])) * 100 : Number(m[1])
  }
  return NaN
}

export function normalizeAiShortGrade(raw, scene, { language = 'zh' } = {}) {
  const value = raw && typeof raw === 'object' ? raw : null
  if (!value) throw new Error('AI 评分结果不是对象。')
  let scoreRaw = value.score
  if (typeof scoreRaw === 'string' && /^\d+(\.\d+)?\s*\/\s*\d+/.test(scoreRaw)) {
    const [a, b] = scoreRaw.split('/')
    const max = Number(b)
    scoreRaw = max > 0 ? (Number(a) / max) * scene.points : Number(a)
  }
  let score = typeof scoreRaw === 'number' ? scoreRaw : Number(scoreRaw)
  if (!Number.isFinite(score)) throw new Error('AI 评分结果缺少有效 score。')
  // Models occasionally return a 0..100 percentage instead of points.
  if (score > scene.points && score <= 100) score = (score / 100) * scene.points
  score = round(clampNumber(score, 0, scene.points), 1)
  const pct = scene.points > 0 ? (score / scene.points) * 100 : 0
  let criteria = []
  if (Array.isArray(value.criteria)) {
    for (const item of value.criteria.slice(0, 8)) {
      if (!item || typeof item !== 'object') continue
      const criterion = text(item.criterion ?? item.name ?? item.item, '', 300)
      if (!criterion) continue
      criteria.push({
        criterion,
        met: item.met === true || item.met === 'true' || item.passed === true,
        note: text(item.note ?? item.comment ?? item.feedback, '', 600),
      })
    }
  }
  if (!criteria.length) {
    criteria = (scene.rubric ?? []).map((item) => ({
      criterion: item.criterion,
      met: pct >= 60,
      note: language === 'en' ? 'Derived from the overall rubric-based score.' : '由整体评分对应推断。',
    }))
  }
  const gaps = stringList(value.knowledgeGaps ?? value.gaps, { maxItems: 6, maxLength: 200 })
  const feedback = text(value.feedback ?? value.comment ?? value.reason, '', 4000)
  if (!feedback) throw new Error('AI 评分结果缺少反馈。')
  return {
    score,
    maxScore: scene.points,
    correct: pct >= 60,
    feedback,
    criteria,
    knowledgeGaps: gaps.length ? gaps : pct >= 60 ? [] : [scene.knowledgePoint || '核心理解'],
    gradedBy: 'ai',
  }
}

function completedSceneIdSet(course, progress) {
  const valid = new Set(flattenScenes(course).map((item) => item.scene.id))
  return new Set((progress?.completedSceneIds ?? []).filter((id) => valid.has(id)))
}

export function buildCourseAnalytics(course, progress, attempts) {
  const allScenes = flattenScenes(course)
  const completed = completedSceneIdSet(course, progress)
  const validQuizIds = new Map(quizScenesOf(course).map((q) => [q.scene.id, q]))
  const courseAttempts = (attempts ?? []).filter((a) => a.courseId === course.id && validQuizIds.has(a.sceneId))
  const attemptsByScene = new Map()
  for (const attempt of courseAttempts) {
    const list = attemptsByScene.get(attempt.sceneId) ?? []
    list.push(attempt)
    attemptsByScene.set(attempt.sceneId, list)
  }
  const totalScenes = allScenes.length
  const completedScenes = completed.size
  const completionPercent = totalScenes ? round((completedScenes / totalScenes) * 100, 1) : 0
  const quizzes = quizScenesOf(course)
  const masteryByPoint = new Map()
  let bestSum = 0
  let attemptedQuizScenes = 0
  for (const quiz of quizzes) {
    const list = attemptsByScene.get(quiz.scene.id) ?? []
    if (!list.length) continue
    const best = Math.max(...list.map(attemptPercent))
    bestSum += best
    attemptedQuizScenes++
    const point = quiz.knowledgePoint
    const existing = masteryByPoint.get(point) ?? { knowledgePoint: point, bestPercent: 0, attempts: 0 }
    existing.bestPercent = Math.max(existing.bestPercent, best)
    existing.attempts += list.length
    masteryByPoint.set(point, existing)
  }
  const mastery = Array.from(masteryByPoint.values()).map((m) => ({ ...m, bestPercent: round(m.bestPercent, 1) }))
  const averageScore = attemptedQuizScenes ? round(bestSum / attemptedQuizScenes, 1) : null
  const attemptCount = courseAttempts.length
  const lessons = course.lessons ?? []
  const completedLessonIds = lessons
    .filter((lesson) => lesson.scenes?.length && lesson.scenes.every((scene) => completed.has(scene.id)))
    .map((lesson) => lesson.id)
  const studyMinutes = Math.round(
    allScenes.reduce((sum, item) => {
      if (!completed.has(item.scene.id)) return sum
      const count = item.lesson.scenes?.length || 1
      return sum + (Number(item.lesson.durationMinutes) || 15) / count
    }, 0)
  )
  return {
    totalScenes,
    completedScenes,
    completionPercent,
    quizzes,
    courseAttempts,
    attemptsByScene,
    mastery,
    averageScore,
    attemptCount,
    attemptedQuizScenes,
    completedLessonIds,
    studyMinutes,
    completedSet: completed,
  }
}

export function scoreToLevel(score) {
  if (score >= 85) return 'excellent'
  if (score >= 70) return 'good'
  if (score >= 50) return 'developing'
  return 'starting'
}

function pickRecommendedLesson(course, analytics) {
  const lessons = course.lessons ?? []
  if (!lessons.length) return null
  // Prefer the first lesson that still has uncompleted scenes.
  for (const lesson of lessons) {
    if ((lesson.scenes ?? []).some((scene) => !analytics.completedSet.has(scene.id))) return lesson.id
  }
  // All scenes are visited. Recommend the lesson with the weakest quiz performance.
  const byLesson = new Map()
  for (const quiz of analytics.quizzes) {
    const list = analytics.attemptsByScene.get(quiz.scene.id) ?? []
    if (!list.length) {
      if (!byLesson.has(quiz.lessonId)) byLesson.set(quiz.lessonId, 0)
      continue
    }
    const best = Math.max(...list.map(attemptPercent))
    byLesson.set(quiz.lessonId, Math.min(byLesson.get(quiz.lessonId) ?? 100, best))
  }
  let worstId = null
  let worst = Infinity
  for (const [lessonId, score] of byLesson) {
    if (score < worst) {
      worst = score
      worstId = lessonId
    }
  }
  return worstId ?? lessons[lessons.length - 1].id
}

export function buildLocalEvaluation(course, progress, attempts, feedback, { language = 'zh', warning } = {}) {
  const zh = language !== 'en'
  const analytics = buildCourseAnalytics(course, progress, attempts)
  const { completionPercent, averageScore, attemptCount, mastery, quizzes, courseAttempts, attemptedQuizScenes, totalScenes, completedScenes } = analytics
  const hasActivity = completionPercent > 0 || attemptCount > 0
  let overallScore = 0
  if (hasActivity) {
    overallScore = Math.round(0.35 * completionPercent + 0.65 * (averageScore ?? 0))
  }
  overallScore = Math.round(clampNumber(overallScore, 0, 100))
  const activityScenes = flattenScenes(course).filter((item) => ['discussion', 'experiment', 'project'].includes(item.scene.type))
  const activityDone = activityScenes.filter((item) => analytics.completedSet.has(item.scene.id)).length
  const activityScore = activityScenes.length ? Math.round((activityDone / activityScenes.length) * 100) : Math.round(completionPercent)
  const shortQuizzes = quizzes.filter((q) => q.scene.questionType === 'short')
  const shortAttempts = shortQuizzes.flatMap((q) => analytics.attemptsByScene.get(q.scene.id) ?? [])
  const shortBest = shortQuizzes
    .map((q) => {
      const list = analytics.attemptsByScene.get(q.scene.id) ?? []
      return list.length ? Math.max(...list.map(attemptPercent)) : null
    })
    .filter((n) => n !== null)
  const reflectionScore = shortBest.length ? Math.round(shortBest.reduce((a, b) => a + b, 0) / shortBest.length) : Math.round(completionPercent * 0.5)

  const avgText = averageScore === null ? (zh ? '尚未提交测验' : 'No quiz attempt yet') : `${averageScore}%`
  const criteria = [
    {
      id: 'concept',
      name: zh ? '概念掌握' : 'Concept mastery',
      score: averageScore === null ? 0 : averageScore,
      maxScore: 100,
      comment: averageScore === null
        ? (zh ? '还没有测验证据。完成一次测验后，这里会显示概念掌握情况。' : 'No quiz evidence yet. Take a quiz to reveal concept mastery.')
        : averageScore >= 80
          ? (zh ? '测验表现扎实，能较好地抓住关键概念。' : 'Strong quiz results show a good grasp of the key ideas.')
          : averageScore >= 60
            ? (zh ? '基础已经建立，个别知识点还需要再确认。' : 'Foundations are there; a few ideas need another check.')
            : (zh ? '概念掌握还不够稳定，建议先回到对应场景复习。' : 'Concept mastery is still fragile; revisit the related scenes first.'),
    },
    {
      id: 'progress',
      name: zh ? '学习推进' : 'Learning progress',
      score: Math.round(completionPercent),
      maxScore: 100,
      comment: zh
        ? `已完成 ${completedScenes}/${totalScenes} 个学习场景。`
        : `${completedScenes} of ${totalScenes} learning scenes completed.`,
    },
    {
      id: 'application',
      name: zh ? '应用与探究' : 'Application & inquiry',
      score: activityScore,
      maxScore: 100,
      comment: activityScenes.length
        ? (zh ? `讨论、实验与项目场景完成 ${activityDone}/${activityScenes.length} 个。` : `${activityDone} of ${activityScenes.length} discussion, experiment or project scenes completed.`)
        : (zh ? '本课程以讲授为主，当前按学习推进估算。' : 'This course is mostly explanatory; progress is used as a proxy.'),
    },
    {
      id: 'reflection',
      name: zh ? '反思与迁移' : 'Reflection & transfer',
      score: reflectionScore,
      maxScore: 100,
      comment: shortAttempts.length
        ? (zh ? '简答题的得分反映了你组织解释与迁移观点的能力。' : 'Short-answer scores reflect how well you organise and transfer ideas.')
        : (zh ? '尚未完成简答题，可尝试向 AI 助教口头解释一个概念。' : 'No short answer yet. Try explaining one idea to the AI tutor.'),
    },
  ]

  const strengths = []
  if (averageScore !== null && averageScore >= 80) strengths.push(zh ? `测验最佳成绩平均达到 ${averageScore}%，概念掌握比较扎实。` : `Average best quiz score is ${averageScore}%, showing solid concept mastery.`)
  if (completionPercent >= 60) strengths.push(zh ? `已经完成 ${Math.round(completionPercent)}% 的学习场景，保持了清晰的学习节奏。` : `You completed ${Math.round(completionPercent)}% of the scenes and kept a clear learning rhythm.`)
  if (activityScenes.length && activityScore >= 60) strengths.push(zh ? '积极参与了讨论、实验或项目，把知识放进了真实任务里。' : 'You engaged in discussion, experiment or project work and put ideas into real tasks.')
  if (shortBest.length && reflectionScore >= 70) strengths.push(zh ? '能用较完整的语言解释观点，反思与迁移表现良好。' : 'Your explanations are reasonably complete, showing good reflection and transfer.')
  if (feedback?.comment && feedback.rating >= 4) strengths.push(zh ? '你给课程的反馈是正面的，继续保持主动学习。' : 'You rated the course positively; keep that active stance.')
  if (!strengths.length && hasActivity) strengths.push(zh ? '已经迈出第一步，开始留下可供反思的学习证据。' : 'You have taken the first step and started producing evidence for reflection.')

  const gaps = []
  const quizPoints = new Map()
  for (const quiz of quizzes) {
    const point = quiz.knowledgePoint
    if (!quizPoints.has(point)) quizPoints.set(point, { attempts: 0, best: 0, sceneIds: [] })
    const item = quizPoints.get(point)
    item.sceneIds.push(quiz.scene.id)
    const list = analytics.attemptsByScene.get(quiz.scene.id) ?? []
    item.attempts += list.length
    if (list.length) item.best = Math.max(item.best, ...list.map(attemptPercent))
  }
  const sortedPoints = Array.from(quizPoints.entries()).sort((a, b) => a[1].best - b[1].best)
  for (const [point, info] of sortedPoints) {
    if (gaps.length >= 5) break
    if (info.attempts === 0) {
      gaps.push({
        knowledgePoint: point,
        evidence: zh ? '尚未提交该知识点的测验，掌握度缺少直接证据。' : 'No quiz attempt for this idea yet, so mastery lacks direct evidence.',
        suggestion: zh ? '完成对应测验，再用一句话向 AI 助教解释这个知识点。' : 'Take the related quiz, then explain the idea in one sentence to the AI tutor.',
      })
    } else if (info.best < 60) {
      gaps.push({
        knowledgePoint: point,
        evidence: zh ? `该知识点的最佳测验成绩为 ${Math.round(info.best)}%，尚未达到掌握线。` : `Best quiz score for this idea is ${Math.round(info.best)}%, below the mastery line.`,
        suggestion: zh ? '回到相关场景复习，并请 AI 助教用一个反例或类比重新讲解。' : 'Revisit the related scene and ask the AI tutor for a counterexample or analogy.',
      })
    }
  }

  const recommendedLessonId = pickRecommendedLesson(course, analytics)
  const recommendedLesson = (course.lessons ?? []).find((l) => l.id === recommendedLessonId)
  const nextSteps = []
  if (hasActivity) {
    if (recommendedLesson) {
      const nextScene = recommendedLesson.scenes?.find((s) => !analytics.completedSet.has(s.id))
      nextSteps.push(nextScene
        ? (zh ? `回到《${recommendedLesson.title}》，完成「${nextScene.title}」。` : `Return to “${recommendedLesson.title}” and complete “${nextScene.title}”.`)
        : (zh ? `重做《${recommendedLesson.title}》中的测验，争取把最佳成绩再提高。` : `Retake the quiz in “${recommendedLesson.title}” to raise your best score.`))
    }
    const weakPoint = sortedPoints.find(([, info]) => info.attempts === 0 || info.best < 60)?.[0]
    if (weakPoint) nextSteps.push(zh ? `向 AI 助教解释「${weakPoint}」，并请它给你一个反例或追问。` : `Explain “${weakPoint}” to the AI tutor and ask for a counterexample or follow-up question.`)
    const activity = flattenScenes(course).find((item) => ['experiment', 'project'].includes(item.scene.type) && !analytics.completedSet.has(item.scene.id))
    if (activity) nextSteps.push(zh ? `动手完成「${activity.scene.title}」，留下至少一条可检查的记录。` : `Complete “${activity.scene.title}” and leave at least one checkable record.`)
  } else {
    nextSteps.push(zh ? '从第一幕开始，先用 15 分钟完成一节课，再回来查看新的评估。' : 'Start with the first lesson for 15 minutes, then come back for a fresh evaluation.')
  }
  if (feedback?.comment && feedback.rating <= 2) nextSteps.push(zh ? '你反馈课程体验欠佳：可以在课程工坊用更具体的受众与目标重新生成一门课。' : 'You rated the experience low: try regenerating with a more specific audience and goals.')
  if (nextSteps.length < 2) nextSteps.push(zh ? '请 AI 助教用苏格拉底式提问检查你的理解，而不是只要一个结论。' : 'Ask the AI tutor to check your understanding with Socratic questions instead of just giving a conclusion.')

  const summary = hasActivity
    ? (zh
      ? `你已经完成 ${completedScenes}/${totalScenes} 个学习场景并提交了 ${attemptCount} 次测验${averageScore === null ? '' : `，测验最佳成绩平均 ${avgText}`}。这是一份基于学习记录生成的本地评估；点击“重新生成”可获得 AI 的个性化解读。`
      : `You completed ${completedScenes}/${totalScenes} scenes and submitted ${attemptCount} quiz attempts${averageScore === null ? '' : `, with an average best score of ${avgText}`}. This is a local evaluation built from your records; regenerate it for an AI-authored interpretation.`)
    : (zh ? '目前还没有足够的学习记录。先完成一幕讲授和一次测验，再让 AI 为你生成更有依据的学情报告。' : 'There is not enough learning evidence yet. Complete one lesson scene and one quiz, then ask for a richer evaluation.')
  const teacherNote = hasActivity
    ? (zh ? '我在看你的学习轨迹时更关心“下一步做什么”，而不是给你贴标签。先把最薄弱的一个知识点讲给别人听，再回来重做一次测验。' : 'I care more about your next move than about labelling you. Explain the weakest idea to someone else, then retake that quiz.')
    : (zh ? '不用急着证明自己。先选一幕你最好奇的场景开始，把问题留在助教面板里。' : 'You do not need to prove anything yet. Pick the scene you are most curious about and leave a question for the tutor.')

  const evaluation = {
    id: newId('eval'),
    courseId: course.id,
    createdAt: nowIso(),
    mode: 'local',
    provider: null,
    model: null,
    overallScore,
    maxScore: 100,
    level: scoreToLevel(overallScore),
    summary,
    criteria,
    strengths: strengths.slice(0, 5),
    gaps: gaps.slice(0, 5),
    nextSteps: nextSteps.slice(0, 5),
    recommendedLessonId,
    teacherNote,
    evidence: {
      completionPercent: round(completionPercent, 1),
      lessonsCompleted: analytics.completedLessonIds.length,
      lessonCount: (course.lessons ?? []).length,
      attemptCount,
      averageScore,
      mastery: mastery.slice(0, 20),
    },
  }
  if (warning) evaluation.warning = text(warning, '', 1000)
  return evaluation
}

export function normalizeAiEvaluation(raw, course, localEval, { provider = null, model = null } = {}) {
  const value = raw && typeof raw === 'object' ? raw : null
  if (!value) throw new Error('AI 评估结果不是对象。')
  const rawScore = typeof value.overallScore === 'number' ? value.overallScore : Number(value.overallScore)
  if (!Number.isFinite(rawScore)) throw new Error('AI 评估缺少有效的 overallScore。')
  const overallScore = Math.round(clampNumber(rawScore, 0, 100))
  const local = localEval
  const criteria = local.criteria.map((base, index) => {
    const match = Array.isArray(value.criteria)
      ? value.criteria.find((item) => item && (item.id === base.id || item.name === base.name)) ?? value.criteria[index]
      : null
    if (!match || typeof match !== 'object') return base
    const sn = Number(match.score)
    return {
      ...base,
      score: Number.isFinite(sn) ? Math.round(clampNumber(sn, 0, 100)) : base.score,
      comment: text(match.comment ?? match.note, base.comment, 800),
    }
  })
  const strengths = stringList(value.strengths, { maxItems: 5, maxLength: 500 })
  let gaps = []
  if (Array.isArray(value.gaps)) {
    for (const item of value.gaps.slice(0, 5)) {
      if (!item || typeof item !== 'object') continue
      const knowledgePoint = text(item.knowledgePoint ?? item.point ?? item.name, '', 160)
      if (!knowledgePoint) continue
      gaps.push({
        knowledgePoint,
        evidence: text(item.evidence ?? item.reason, local.gaps[0]?.evidence ?? '', 600),
        suggestion: text(item.suggestion ?? item.advice ?? item.action, local.gaps[0]?.suggestion ?? '', 600),
      })
    }
  }
  const nextSteps = stringList(value.nextSteps ?? value.recommendations, { maxItems: 5, maxLength: 500 })
  const lessonIds = new Set((course.lessons ?? []).map((l) => l.id))
  const recommendedLessonId = typeof value.recommendedLessonId === 'string' && lessonIds.has(value.recommendedLessonId)
    ? value.recommendedLessonId
    : local.recommendedLessonId
  return {
    ...local,
    id: newId('eval'),
    createdAt: nowIso(),
    mode: 'ai',
    provider: provider ?? null,
    model: model ?? null,
    overallScore,
    level: scoreToLevel(overallScore),
    summary: text(value.summary ?? value.overview, local.summary, 2500),
    criteria,
    strengths: strengths.length ? strengths : local.strengths,
    gaps: gaps.length ? gaps : local.gaps,
    nextSteps: nextSteps.length ? nextSteps : local.nextSteps,
    recommendedLessonId,
    teacherNote: text(value.teacherNote ?? value.note, local.teacherNote, 2000),
    evidence: local.evidence,
    warning: undefined,
  }
}
