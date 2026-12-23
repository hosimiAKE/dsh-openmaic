import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { JsonStore } from '../src/store.js'
import { OpenMaicService } from '../src/service.js'
import { buildDemoCourseRaw } from '../src/demo.js'
import { generateOfflineCourse, normalizeCourse, normalizeGenerationInput } from '../src/curriculum.js'
import { OpenMaicError } from '../src/errors.js'

class FakeAi {
  constructor({ available = true, handlers = {} } = {}) {
    this.available = available
    this.handlers = handlers
    this.calls = []
  }
  modelInfo() {
    return { available: this.available, provider: this.available ? 'fake' : null, model: this.available ? 'fake-1' : null, configured: false, label: this.available ? 'fake · fake-1' : '未配置可用模型' }
  }
  async completeText(opts) {
    this.calls.push({ kind: 'text', opts })
    if (this.handlers.text) return await this.handlers.text(opts)
    return { text: '这是 AI 老师的回答。先回到题干，找出你已经确定的部分，再说明你的理由。', provider: 'fake', model: 'fake-1' }
  }
  async completeJson(opts) {
    this.calls.push({ kind: 'json', opts })
    if (this.handlers.json) {
      const result = await this.handlers.json(opts)
      if (opts.validate) await opts.validate(result.value)
      return result
    }
    throw new Error(`FakeAi: no JSON handler for ${opts.purpose}`)
  }
}

const rawAiCourse = () => ({
  title: 'AI 测试课程：从问题到证据',
  subtitle: '一门用于验证的互动课程',
  description: '这是一门由测试模型生成的课程，用来验证两阶段生成链路与学习闭环。',
  tags: ['测试', '证据'],
  goals: ['能区分事实与解释', '能用证据检验一个判断'],
  estimatedMinutes: 30,
  teacher: { name: '艾老师', title: '测试教练', style: '先问再讲', greeting: '你好，我们一起用证据检验想法。' },
  classmates: [{ name: '小明', persona: '爱提问', style: '先给反例' }, { name: '小华', persona: '行动派', style: '先做小实验' }],
  lessons: [
    {
      title: '第一课：区分事实与解释',
      summary: '学会辨认观察与解释。',
      objectives: ['能区分观察与解释'],
      durationMinutes: 15,
      scenes: [
        { type: 'slide', title: '事实不是解释', bullets: ['观察是可被多人核对的记录', '解释是对观察的说明'], narration: '我们先看一个例子。窗外地面是湿的，这是观察；昨晚下雨了，这是解释。', board: { title: '观察 vs 解释', points: ['地面湿 = 观察', '昨晚下雨 = 解释'] } },
        { type: 'quiz', title: '检查理解：哪一句是观察？', prompt: '下面哪一句最接近“观察”？', questionType: 'single', options: [{ id: 'A', text: '学生很焦虑' }, { id: 'B', text: '学生连续三次没有交作业' }, { id: 'C', text: '老师不喜欢这个学生' }], correctOptionIds: ['B'], points: 10, explanation: '连续三次未交作业是可核对的事实，其余是对内心状态的解释。', knowledgePoint: '观察与解释' },
        { type: 'discussion', title: '讨论：同一事实的不同解释', prompt: '连续三次未交作业，还有哪些可能的解释？', classmateOpeners: [{ name: '小明', role: '爱提问', text: '会不会是因为题目太难？' }, { name: '小华', role: '行动派', text: '我们可以先问问他卡在哪里。' }] },
        { type: 'experiment', title: '压力测试：把判断写成可验证的句子', goal: '练习把解释改写成可被检验的判断。', steps: [{ title: '写下判断', instruction: '把一句解释改写成可能被事实推翻的判断。', observation: '圈出其中的证据标准。' }, { title: '找反例', instruction: '想一个会推翻这个判断的结果。' }, { title: '修订', instruction: '根据反例修改判断。' }], predictPrompt: '哪一句更容易被验证？', explainPrompt: '修订前后最大的变化是什么？', knowledgePoint: '可验证判断' },
        { type: 'quiz', title: '简答：事实还是解释？', prompt: '将“学生很焦虑”改写成一句观察，并说明理由。', questionType: 'short', referenceAnswer: '学生连续三次没有交作业，这是可核对的记录，而焦虑是对内心状态的解释。', rubric: [{ criterion: '改写为可观察的事实', weight: 2 }, { criterion: '说明了事实与解释的区别', weight: 1 }], points: 10, explanation: '观察可以被多人核对，解释是对观察的说明。', knowledgePoint: '观察与解释' },
      ],
    },
    {
      title: '第二课：用证据检验判断',
      summary: '用小实验检验一个判断。',
      objectives: ['设计一个可验证的小检查'],
      durationMinutes: 15,
      scenes: [
        { type: 'slide', title: '什么证据会改变你的想法？', bullets: ['写下判断', '找出反例'], narration: '请你先写下判断，再问：什么结果会让我改变看法？', board: null },
        { type: 'quiz', title: '多选：什么证据更可靠？', prompt: '下面哪些证据更便于多人核对？', questionType: 'multiple', options: [{ id: 'A', text: '连续的作业提交记录' }, { id: 'B', text: '老师的直觉感受' }, { id: 'C', text: '课堂观察记录表' }], correctOptionIds: ['A', 'C'], points: 10, explanation: '可追溯的记录比直觉感受更容易被多人核对。', knowledgePoint: '证据质量' },
        { type: 'project', title: '小项目：一次证据检验', scenario: '为一条校园传言设计一次小检查。', drivingQuestion: '什么证据会支持或推翻这条传言？', roles: ['探索者', '验证者'], milestones: [{ title: '写下判断', description: '明确要检验的说法。', deliverable: '一句话判断' }, { title: '收集证据', description: '找两条可核对的记录。', deliverable: '两条证据' }, { title: '写出结论', description: '根据证据修正判断。', deliverable: '三句话反思' }], rubric: [{ criterion: '判断可验证', description: '能被证据支持或推翻。', weight: 2 }, { criterion: '证据可追溯', description: '记录具体来源。', weight: 1 }], knowledgePoint: '证据检验' },
        { type: 'quiz', title: '简答：验证标准', prompt: '写出一条判断证据是否可信的标准。', questionType: 'short', referenceAnswer: '证据应当可追溯，并且存在可以被反驳的检验。', rubric: [{ criterion: '提出可操作标准', weight: 2 }, { criterion: '说明它为何有用', weight: 1 }], points: 10, explanation: '关键在于标准能否指导具体验证。', knowledgePoint: '验证标准' },
      ],
    },
  ],
})

// Helpers for the elastic lesson-count pipeline: enough distinct lessons and
// scene types to satisfy the density gate at any target from 3 to 12.
function rawCourseWithLessons(count) {
  const base = rawAiCourse()
  return {
    ...base,
    lessons: Array.from({ length: count }, (_, index) => {
      const source = structuredClone(base.lessons[index % base.lessons.length])
      source.title = `第 ${index + 1} 课：${source.title}`
      for (const scene of source.scenes) {
        const added = ' 请先暂停一下，用自己的话复述这个要点，并说明它为什么值得被检验。再找一个生活中的例子，说出它成立的条件，并写下在什么条件下这个判断可能不成立；也可以邀请同学补充一个不同的视角，比较谁的证据更可核对。'
        if (scene.type === 'slide') scene.narration = `${scene.narration || ''}${added}`
        else if (scene.type === 'quiz') scene.explanation = `${scene.explanation || ''}${added}`
        else if (scene.type === 'discussion') scene.prompt = `${scene.prompt || ''}${added}`
        else if (scene.type === 'experiment') scene.goal = `${scene.goal || ''}${added}`
        else if (scene.type === 'project') scene.scenario = `${scene.scenario || ''}${added}`
      }
      return source
    }),
  }
}

function planWithLessons(count) {
  return {
    title: '弹性课时测试课', subtitle: '测试', description: '用于验证规划与扩写。', goals: ['理解弹性课时'],
    lessons: Array.from({ length: count }, (_, index) => ({
      title: `第 ${index + 1} 课：规划课时`, summary: '测试规划', objectives: ['完成本课'], durationMinutes: 15,
      scenePlan: [
        { type: 'slide', title: '讲解', focus: '理解概念' },
        { type: 'quiz', quizType: index % 3 === 0 ? 'single' : index % 3 === 1 ? 'multiple' : 'short', title: '检测', focus: '检验理解' },
        { type: 'discussion', title: '讨论', focus: '辨析观点' },
        { type: 'experiment', title: '实验', focus: '动手练习' },
      ],
    })),
  }
}

async function makeEnv(t, ai = new FakeAi()) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-openmaic-test-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const store = new JsonStore(path.join(dir, 'data.json'))
  await store.init()
  const service = new OpenMaicService({ store, ai, config: {}, logger: process.env.OMA_TEST_LOG ? console : null, version: '0.2.0' })
  return { dir, store, service, ai }
}

test('demo course is complete and works offline', async (t) => {
  const { service, store } = await makeEnv(t, new FakeAi({ available: false }))
  const demo = await service.createDemoCourse()
  assert.equal(demo.course.lessons.length, 3)
  const types = new Set(demo.course.lessons.flatMap((l) => l.scenes.map((s) => s.type)))
  assert.deepEqual([...types].sort(), ['discussion', 'experiment', 'project', 'quiz', 'slide'])
  assert.equal(demo.course.generation.pipeline, 'curated')
  assert.equal(demo.course.generation.mode, 'offline')
  assert.match(demo.generation.warning, /示例课/)
  assert.ok(demo.summary.quizCount >= 4)

  const boot = await service.bootstrap()
  assert.equal(boot.courses.length, 1)
  assert.equal(boot.stats.enrolledCount, 1)
  assert.equal(boot.model.available, false)
  assert.equal(boot.lastActiveCourseId, demo.courseId)

  const detail = await service.getCourse({ courseId: demo.courseId })
  assert.equal(detail.course.id, demo.courseId)
  assert.equal(detail.progress.courseId, demo.courseId)
  assert.equal(detail.tutorMessages.length, 1)
  assert.equal(detail.tutorMessages[0].speakerName, '林知远')
  assert.equal(detail.attempts.length, 0)
  assert.equal(detail.lastEvaluation, null)

  const firstScene = demo.course.lessons[0].scenes[0]
  const updated = await service.setSceneProgress({ courseId: demo.courseId, sceneId: firstScene.id, status: 'completed', note: '我的笔记', bookmarked: true, checklist: [2, 0, 2, 99, -1] })
  assert.deepEqual(updated.progress.completedSceneIds, [firstScene.id])
  assert.equal(updated.progress.notes[firstScene.id], '我的笔记')
  assert.deepEqual(updated.progress.bookmarkedSceneIds, [firstScene.id])
  assert.deepEqual(updated.progress.checklists[firstScene.id], [0, 2])
  assert.equal(updated.progress.lastSceneId, firstScene.id)

  await assert.rejects(() => service.setSceneProgress({ courseId: demo.courseId, sceneId: 'nope', status: 'completed' }), (e) => e instanceof OpenMaicError && e.code === 'NOT_FOUND')
  await store.close()
})

test('objective quiz grading, attempts, best score and lesson completion', async (t) => {
  const { service } = await makeEnv(t, new FakeAi({ available: false }))
  const demo = await service.createDemoCourse()
  const course = demo.course
  const lesson = course.lessons[0]
  const quiz = lesson.scenes.find((s) => s.type === 'quiz')
  assert.equal(quiz.questionType, 'multiple')

  await assert.rejects(() => service.submitQuiz({ courseId: course.id, sceneId: quiz.id, selectedOptionIds: [] }), (e) => e.code === 'INVALID_ARGS')
  await assert.rejects(() => service.submitQuiz({ courseId: course.id, sceneId: quiz.id, selectedOptionIds: ['Z'] }), (e) => e.code === 'INVALID_ARGS')
  const wrong = await service.submitQuiz({ courseId: course.id, sceneId: quiz.id, selectedOptionIds: ['A'] })
  assert.equal(wrong.attempt.score, 0)
  assert.equal(wrong.attempt.correct, false)
  assert.equal(wrong.attempt.gradedBy, 'deterministic')
  assert.equal(wrong.bestScore, 0)
  assert.ok(wrong.attempt.knowledgeGaps.length > 0)
  assert.equal(wrong.evaluationStale, true)
  assert.ok(wrong.progress.completedSceneIds.includes(quiz.id))

  const right = await service.submitQuiz({ courseId: course.id, sceneId: quiz.id, selectedOptionIds: ['D', 'B', 'A', 'A'] })
  assert.equal(right.attempt.score, 10)
  assert.equal(right.attempt.correct, true)
  assert.equal(right.bestScore, 100)
  assert.equal(right.attempt.response.selectedOptionIds.join(','), 'A,B,D')
  assert.equal((await service.getCourse({ courseId: course.id })).attempts.length, 2)

  // Completing every scene of the first lesson derives the completed lesson.
  for (const scene of lesson.scenes) {
    if (scene.id !== quiz.id) await service.setSceneProgress({ courseId: course.id, sceneId: scene.id, status: 'completed' })
  }
  await service.setSceneProgress({ courseId: course.id, sceneId: quiz.id, status: 'completed' })
  const detail = await service.getCourse({ courseId: course.id })
  assert.ok(detail.progress.completedLessonIds.includes(lesson.id))
  const summary = (await service.bootstrap()).courses.find((c) => c.id === course.id)
  assert.equal(summary.progressPercent, 36) // 4 of 11 scenes
  assert.equal(summary.averageScore, 100)
  assert.equal(summary.quizCount, 4)
})

test('short-answer quiz uses AI rubric grading and falls back to heuristic', async (t) => {
  let gradeBehavior = 'ok'
  const ai = new FakeAi({
    handlers: {
      json: async (opts) => {
        assert.equal(opts.purpose, 'openmaic-grade')
        if (gradeBehavior === 'throw') throw new Error('simulated grader outage')
        return {
          value: { score: 8, criteria: [{ criterion: '提出可操作标准', met: true, note: '标准清晰' }, { criterion: '说明它为何有用', met: false, note: '理由略少' }], feedback: '你的标准清晰，建议补一句它为什么能减少偏差。', knowledgeGaps: ['标准的用途'] },
          provider: 'fake', model: 'fake-1',
        }
      },
    },
  })
  const { service, ai: aiRef } = await makeEnv(t, ai)
  const demo = await service.createDemoCourse()
  const lesson = demo.course.lessons[0]
  const quiz = lesson.scenes.find((s) => s.type === 'quiz' && s.questionType === 'short')
  await assert.rejects(() => service.submitQuiz({ courseId: demo.courseId, sceneId: quiz.id, text: '' }), (e) => e.code === 'INVALID_ARGS')
  const graded = await service.submitQuiz({ courseId: demo.courseId, sceneId: quiz.id, text: '我会检查证据是否可以追溯，并且能否被别人复核；这比感觉可信更可靠，因为可以减少确认偏误。' })
  assert.equal(graded.attempt.gradedBy, 'ai')
  assert.equal(graded.attempt.score, 8)
  assert.equal(graded.attempt.maxScore, 10)
  assert.equal(graded.attempt.criteria[0].met, true)
  assert.deepEqual(graded.attempt.knowledgeGaps, ['标准的用途'])
  assert.match(graded.attempt.feedback, /标准清晰/)
  assert.ok(aiRef.calls.some((c) => c.opts.purpose === 'openmaic-grade'))

  // A second attempt after the model fails falls back transparently.
  gradeBehavior = 'throw'
  const fallback = await service.submitQuiz({ courseId: demo.courseId, sceneId: quiz.id, text: '可追溯的证据、可被反驳的检验，以及能说明它为何帮助减少偏差。' })
  assert.equal(fallback.attempt.gradedBy, 'heuristic')
  assert.match(fallback.attempt.warning, /AI 评分暂不可用/)
  assert.equal(typeof fallback.attempt.score, 'number')
  assert.ok(fallback.attempt.criteria.length >= 2)
  assert.equal(fallback.bestScore, 80) // first attempt 8/10

  // Explicit offline grading skips the AI entirely.
  const offline = await service.submitQuiz({ courseId: demo.courseId, sceneId: quiz.id, text: '可追溯的证据和可被反驳的检验。', useAi: false })
  assert.equal(offline.attempt.gradedBy, 'heuristic')
  assert.match(offline.attempt.warning, /未启用 AI/)
})

test('tutor remembers context, supports teacher/classmate roles, and falls back offline', async (t) => {
  let failTutor = false
  const ai = new FakeAi({
    handlers: {
      text: async (opts) => {
        if (failTutor) throw new Error('simulated tutor outage')
        return { text: '先别急着给答案。你觉得“对象”这一项还可以怎么补充？', provider: 'fake', model: 'fake-1' }
      },
    },
  })
  const { service, ai: aiRef } = await makeEnv(t, ai)
  const demo = await service.createDemoCourse()
  const quiz = demo.course.lessons[0].scenes.find((s) => s.type === 'quiz')
  const first = await service.askTutor({ courseId: demo.courseId, sceneId: quiz.id, message: '能直接告诉我选什么吗？', role: 'teacher', mode: 'hint' })
  assert.equal(first.reply.modelUsed, 'ai')
  assert.equal(first.reply.speaker, 'teacher')
  assert.equal(first.reply.mode, 'hint')
  assert.equal(first.messages.length, 3)
  assert.equal(first.messages[1].text, '能直接告诉我选什么吗？')
  const prompt = aiRef.calls[0].opts.prompt
  assert.match(prompt, /尚未提交/)
  assert.doesNotMatch(prompt, /正确答案：A、B、D/)
  assert.match(aiRef.calls[0].opts.system, /给提示/)

  const mate = await service.askTutor({ courseId: demo.courseId, sceneId: quiz.id, message: '你是怎么想的？', role: 'classmate', mode: 'socratic' })
  assert.equal(mate.reply.modelUsed, 'ai')
  assert.equal(mate.reply.speaker, 'classmate')
  assert.equal(mate.reply.mode, 'socratic')
  assert.ok(['苏小疑', '程小做'].includes(mate.reply.speakerName))

  failTutor = true
  const offline = await service.askTutor({ courseId: demo.courseId, sceneId: quiz.id, message: '我卡住了', role: 'teacher', mode: 'socratic' })
  assert.equal(offline.reply.modelUsed, 'offline')
  assert.match(offline.reply.warning, /AI 助教暂不可用/)
  assert.match(offline.reply.text, /离线引导建议/)
  assert.equal(offline.messages.length, 7)
  const detail = await service.getCourse({ courseId: demo.courseId })
  assert.equal(detail.tutorMessages.length, detail.tutorMessages.length)
  assert.equal(detail.tutorMessages.at(-1).text, offline.reply.text)

  const noAi = await makeEnv(t, new FakeAi({ available: false }))
  const demo2 = await noAi.service.createDemoCourse()
  const reply = await noAi.service.askTutor({ courseId: demo2.courseId, message: '从哪里开始？' })
  assert.equal(reply.reply.modelUsed, 'offline')
  assert.match(reply.reply.text, /离线/)
})

test('evaluation works locally and with AI, feedback and archive persist', async (t) => {
  let failEval = true
  const ai = new FakeAi({
    handlers: {
      json: async (opts) => {
        assert.equal(opts.purpose, 'openmaic-evaluation')
        if (failEval) throw new Error('simulated evaluation outage')
        return {
          value: {
            overallScore: 88,
            summary: '你已建立良好基础，能区分事实与解释。',
            criteria: [
              { id: 'concept', score: 90, comment: '概念清楚' },
              { id: 'progress', score: 80, comment: '完成大部分场景' },
              { id: 'application', score: 78, comment: '有讨论参与' },
              { id: 'reflection', score: 86, comment: '反思具体' },
            ],
            strengths: ['能识别观察与解释的区别'],
            gaps: [{ knowledgePoint: '验证标准', evidence: '简答题理由略少', suggestion: '补充标准为何能减少偏差' }],
            nextSteps: ['重做一次简答题并写出理由'],
            recommendedLessonId: null,
            teacherNote: '继续保持证据意识，下一步把标准写得更可操作。',
          },
          provider: 'fake', model: 'fake-1',
        }
      },
    },
  })
  const { service, ai: aiRef } = await makeEnv(t, ai)
  const demo = await service.createDemoCourse()
  const quiz = demo.course.lessons[0].scenes.find((s) => s.type === 'quiz')
  await service.submitQuiz({ courseId: demo.courseId, sceneId: quiz.id, selectedOptionIds: ['A', 'B', 'D'] })
  await service.submitFeedback({ courseId: demo.courseId, rating: 4, difficulty: 'just_right', comment: '讨论环节很有帮助' })
  await assert.rejects(() => service.submitFeedback({ courseId: demo.courseId, rating: 8 }), (e) => e.code === 'INVALID_ARGS')

  const local = await service.evaluateCourse({ courseId: demo.courseId, useAi: true })
  assert.equal(local.evaluation.mode, 'local')
  assert.match(local.evaluation.warning, /AI 学情评估暂不可用/)
  assert.ok(local.evaluation.evidence.attemptCount === 1)
  assert.equal(local.evaluation.criteria.length, 4)
  assert.ok(local.evaluation.overallScore > 0)
  assert.ok(local.evaluation.recommendedLessonId)
  assert.ok(local.evaluation.nextSteps.length >= 1)

  failEval = false
  const aiEval = await service.evaluateCourse({ courseId: demo.courseId, useAi: true })
  assert.equal(aiEval.evaluation.mode, 'ai')
  assert.equal(aiEval.evaluation.overallScore, 88)
  assert.equal(aiEval.evaluation.level, 'excellent')
  assert.equal(aiEval.evaluation.criteria[0].comment, '概念清楚')
  assert.equal(aiEval.evaluation.warning, undefined)
  assert.equal(aiEval.evaluation.recommendedLessonId, local.evaluation.recommendedLessonId)
  assert.ok(aiRef.calls.some((c) => c.opts.purpose === 'openmaic-evaluation'))

  const archive = await service.getArchive()
  assert.equal(archive.evaluations.length, 1)
  assert.equal(archive.evaluations[0].overallScore, 88)
  assert.equal(archive.evaluations[0].courseTitle, demo.course.title)
  assert.equal(archive.attempts.length, 1)
  assert.equal(archive.attempts[0].courseTitle, demo.course.title)
  assert.equal(archive.feedback.length, 1)
  assert.equal(archive.feedback[0].rating, 4)
  assert.equal(archive.feedback[0].courseTitle, demo.course.title)
  const detail = await service.getCourse({ courseId: demo.courseId })
  assert.equal(detail.feedback.rating, 4)
  assert.equal(detail.lastEvaluation.overallScore, 88)
})

test('generation uses plan→expand, reports fallback honestly, and persists across reload', async (t) => {
  let mode = 'success'
  const ai = new FakeAi({
    handlers: {
      json: async (opts) => {
        if (opts.purpose === 'openmaic-plan') return { value: planWithLessons(3), provider: 'fake', model: 'fake-1' }
        const batch = /^openmaic-expand-(\d+)-(\d+)$/.exec(opts.purpose)
        if (batch) {
          const start = Number(batch[1]) - 1
          const end = Number(batch[2])
          return { value: { lessons: rawCourseWithLessons(3).lessons.slice(start, end) }, provider: 'fake', model: 'fake-1' }
        }
        throw new Error(`unexpected ${opts.purpose}`)
      },
    },
  })
  const { service, store, dir, ai: aiRef } = await makeEnv(t, ai)
  const ok = await service.generateCourse({ topic: '证据思维', audience: '大学生', goals: ['区分事实与解释'], level: 'intermediate', language: 'zh', lessonCount: 3 })
  assert.equal(ok.generation.pipeline, 'plan-expand')
  assert.equal(ok.generation.mode, 'ai')
  assert.equal(ok.generation.provider, 'fake')
  assert.equal(ok.course.title, '弹性课时测试课')
  assert.equal(ok.summary.quizCount, 6)
  assert.equal(ok.course.lessons.length, 3)
  assert.ok(aiRef.calls.some((c) => c.opts.purpose === 'openmaic-plan'))
  assert.ok(aiRef.calls.some((c) => String(c.opts.purpose).startsWith('openmaic-expand-')))
  assert.equal(ok.generation.planSource, 'ai')

  // Force both expansion paths to fail → honest offline template.
  mode = 'failure'
  ai.handlers.json = async () => { throw new Error('simulated module outage') }
  const fallback = await service.generateCourse({ topic: '时间管理', lessonCount: 3 })
  assert.equal(fallback.generation.pipeline, 'template')
  assert.equal(fallback.generation.mode, 'offline')
  assert.match(fallback.generation.warning, /离线模板课程/)
  assert.equal(fallback.course.lessons.length, 3)
  assert.ok(fallback.summary.quizCount >= 3)

  const forcedOffline = await service.generateCourse({ topic: '阅读方法', useAi: false })
  assert.equal(forcedOffline.generation.pipeline, 'template')
  assert.match(forcedOffline.generation.warning, /未调用 AI/)
  assert.equal(forcedOffline.course.language, 'zh')

  await store.flush()
  const reloadedStore = new JsonStore(path.join(dir, 'data.json'))
  await reloadedStore.init()
  const reloadedService = new OpenMaicService({ store: reloadedStore, ai: new FakeAi({ available: false }), config: {}, logger: null })
  const after = await reloadedService.bootstrap()
  assert.equal(after.courses.length, 3)
  assert.ok(after.courses.some((c) => c.id === ok.courseId))
  await reloadedStore.close()
})

test('offline generator supports English, five lessons, and normalizes model edge cases', async () => {
  const raw = generateOfflineCourse(normalizeGenerationInput({ topic: 'Systems thinking', language: 'en', level: 'advanced', lessonCount: 5, goals: ['Map feedback loops'] }))
  const course = normalizeCourse(raw, { input: { topic: 'Systems thinking', language: 'en', level: 'advanced', lessonCount: 5 }, generation: { pipeline: 'template', mode: 'offline', provider: null, model: null } })
  assert.equal(course.lessons.length, 5)
  assert.equal(course.language, 'en')
  assert.ok(course.title.length > 3)
  assert.ok(course.lessons.flatMap((l) => l.scenes).some((s) => s.type === 'project'))

  // A messy model response is coerced into a safe, complete structure.
  const messy = normalizeCourse({
    title: '  Messy course  ',
    lessons: [
      {
        title: 'L1',
        scenes: [
          { type: 'slide', bullets: '第一条\n- 第二条\n第三条', narration: 'hello' },
          { type: 'quiz', prompt: 'Pick one', options: ['One', 'Two'], correctAnswer: 'B', explanation: 'Because.' },
          { type: 'quiz', prompt: 'Explain', questionType: 'short', rubric: ['Clear'], referenceAnswer: 'A good explanation.' },
          { type: 'discussion', title: 'Talk', prompt: 'What do you think?', classmateOpeners: [] },
          { type: 'project', title: 'Make', scenario: 'S', drivingQuestion: 'Q', milestones: ['Start'], roles: ['Builder'] },
        ],
      },
    ],
  }, { input: { topic: 'Messy', language: 'zh' }, generation: { pipeline: 'single-pass', mode: 'ai', provider: 'x', model: 'y' } })
  const scenes = messy.lessons[0].scenes
  assert.equal(scenes.length, 5)
  assert.equal(scenes[0].type, 'slide')
  assert.equal(scenes[0].bullets.length, 3)
  assert.equal(scenes[1].questionType, 'single')
  assert.deepEqual(scenes[1].correctOptionIds, ['B'])
  assert.equal(scenes[1].options.length, 2)
  assert.equal(scenes[2].questionType, 'short')
  assert.ok(scenes[2].rubric.length >= 1)
  assert.ok(scenes[3].classmateOpeners.length >= 1)
  assert.ok(scenes[4].roles.length >= 1)
  assert.ok(scenes[4].milestones.length >= 2)
  assert.equal(new Set(scenes.map((s) => s.id)).size, 5)
  assert.equal(messy.generation.pipeline, 'single-pass')
})

test('delete removes course and all related learner data; validation errors are stable', async (t) => {
  const { service } = await makeEnv(t, new FakeAi({ available: false }))
  const demo = await service.createDemoCourse()
  const quiz = demo.course.lessons[0].scenes.find((s) => s.type === 'quiz')
  await service.submitQuiz({ courseId: demo.courseId, sceneId: quiz.id, selectedOptionIds: ['A', 'B', 'D'] })
  await service.askTutor({ courseId: demo.courseId, message: 'hello' })
  await service.evaluateCourse({ courseId: demo.courseId, useAi: false })
  await service.submitFeedback({ courseId: demo.courseId, rating: 5 })
  const deleted = await service.deleteCourse({ courseId: demo.courseId })
  assert.equal(deleted.deleted, true)
  const boot = await service.bootstrap()
  assert.equal(boot.courses.length, 0)
  assert.equal(boot.stats.attempts, 0)
  assert.equal(boot.lastActiveCourseId, null)
  const archive = await service.getArchive()
  assert.equal(archive.evaluations.length, 0)
  assert.equal(archive.attempts.length, 0)
  assert.equal(archive.feedback.length, 0)
  await assert.rejects(() => service.getCourse({ courseId: demo.courseId }), (e) => e.code === 'NOT_FOUND')
  await assert.rejects(() => service.generateCourse({}), (e) => e.code === 'INVALID_ARGS')
  await assert.rejects(() => service.dispatch('nope'), (e) => e.code === 'INVALID_ARGS')
})

test('demo raw data fits the public course contract', () => {
  const raw = buildDemoCourseRaw()
  assert.equal(raw.lessons.length, 3)
  for (const lesson of raw.lessons) {
    for (const scene of lesson.scenes) {
      assert.ok(['slide', 'quiz', 'discussion', 'experiment', 'project'].includes(scene.type))
      if (scene.type === 'quiz' && scene.questionType !== 'short') {
        const ids = new Set(scene.options.map((o) => o.id))
        for (const id of scene.correctOptionIds) assert.ok(ids.has(id), `missing option ${id} in ${scene.title}`)
      }
    }
  }
})

test('generation enforces the structural quality gate and falls back honestly', async (t) => {
  const incomplete = rawAiCourse()
  // Build a course with the expected count but no experiment/project and very thin lessons.
  incomplete.lessons = Array.from({ length: 3 }, (_, index) => ({
    ...structuredClone(incomplete.lessons[0]),
    title: `第 ${index + 1} 课：缺少项目与实验`,
    scenes: incomplete.lessons[0].scenes.filter((scene) => scene.type !== 'experiment'),
  }))
  let calls = 0
  const ai = new FakeAi({
    handlers: {
      json: async (opts) => {
        calls++
        if (opts.purpose === 'openmaic-plan') return { value: planWithLessons(3), provider: 'fake', model: 'fake-1' }
        const batch = /^openmaic-expand-(\d+)-(\d+)$/.exec(opts.purpose)
        if (batch) return { value: { lessons: incomplete.lessons.slice(Number(batch[1]) - 1, Number(batch[2])) }, provider: 'fake', model: 'fake-1' }
        throw new Error(`unexpected ${opts.purpose}`)
      },
    },
  })
  const { service } = await makeEnv(t, ai)
  const result = await service.generateCourse({ topic: '结构门槛测试', lessonCount: 3 })
  // plan→expand is rejected, the local-plan retry is also rejected, and the template is accepted with a warning.
  assert.ok(calls >= 3)
  assert.ok(!ai.calls.some((call) => call.opts.purpose === 'openmaic-course'))
  assert.equal(result.generation.pipeline, 'template')
  assert.equal(result.generation.mode, 'offline')
  assert.match(result.generation.warning, /最低结构|离线模板课程/)
  const types = new Set(result.course.lessons.flatMap((lesson) => lesson.scenes.map((scene) => scene.type)))
  assert.deepEqual([...types].sort(), ['discussion', 'experiment', 'project', 'quiz', 'slide'])
  const quizTypes = new Set(result.course.lessons.flatMap((lesson) => lesson.scenes.filter((scene) => scene.type === 'quiz').map((scene) => scene.questionType)))
  assert.deepEqual([...quizTypes].sort(), ['multiple', 'short', 'single'])
  for (const lesson of result.course.lessons) assert.ok(lesson.scenes.some((scene) => scene.type === 'quiz'))
  assert.ok(result.summary.sceneCount >= 9)
})

test('next-scene continuation skips completed scenes and keeps an in-progress scene; evaluations become stale after new evidence', async (t) => {
  const { service } = await makeEnv(t, new FakeAi({ available: false }))
  const demo = await service.createDemoCourse()
  const courseId = demo.courseId
  const firstLesson = demo.course.lessons[0]
  const scenes = firstLesson.scenes

  await service.setSceneProgress({ courseId, sceneId: scenes[0].id, status: 'completed' })
  let detail = await service.getCourse({ courseId })
  assert.equal(detail.evaluationStale, false)
  let summary = (await service.bootstrap()).courses.find((c) => c.id === courseId)
  assert.equal(summary.nextScene.sceneId, scenes[1].id, 'completed last scene must not be suggested again')

  await service.setSceneProgress({ courseId, sceneId: scenes[1].id, status: 'in_progress' })
  summary = (await service.bootstrap()).courses.find((c) => c.id === courseId)
  assert.equal(summary.nextScene.sceneId, scenes[1].id, 'an unfinished current scene stays the continuation target')

  await service.evaluateCourse({ courseId, useAi: false })
  detail = await service.getCourse({ courseId })
  assert.equal(detail.evaluationStale, false)

  const quiz = firstLesson.scenes.find((s) => s.type === 'quiz')
  await service.submitQuiz({ courseId, sceneId: quiz.id, selectedOptionIds: ['A', 'B', 'D'] })
  detail = await service.getCourse({ courseId })
  assert.equal(detail.evaluationStale, true, 'a new attempt makes the old report stale')

  await service.evaluateCourse({ courseId, useAi: false })
  detail = await service.getCourse({ courseId })
  assert.equal(detail.evaluationStale, false)
  await service.submitFeedback({ courseId, rating: 4, difficulty: 'just_right' })
  detail = await service.getCourse({ courseId })
  assert.equal(detail.evaluationStale, true, 'changed feedback makes the old report stale')
  assert.equal(detail.feedback.difficulty, 'just_right')
})
