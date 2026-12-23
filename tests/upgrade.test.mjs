import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs, readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { JsonStore } from '../src/store.js'
import { OpenMaicService } from '../src/service.js'
import { generateOfflineCourse, normalizeCourse, normalizeGenerationInput } from '../src/curriculum.js'
import {
  REFERENCE_LIMITS,
  buildReferenceContext,
  countReferenceMaterial,
  decodeReferenceBase64,
  extractReferenceBuffer,
  parsePdfPageRanges,
  prepareReferenceInputs,
  referenceRpcBodyLimit,
  suggestTopicFromDocs,
} from '../src/documents.js'
import { assessCourseDensity, autoLessonCountForLoad, resolveLessonPlan } from '../src/planning.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const fixturesDir = path.join(here, 'fixtures', 'references')
const fixtureFiles = [
  '01-热岛成因与尺度.pdf',
  '02-材料与遮阴.docx',
  '03-热健康与社区参与.txt',
  '04-测量与评估：怎么知道降温有用.md',
]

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
    return { text: '示例回复', provider: 'fake', model: 'fake-1' }
  }
  async completeJson(opts) {
    this.calls.push({ kind: 'json', opts })
    const result = await this.handlers.json(opts)
    if (opts.validate) await opts.validate(result.value)
    return result
  }
}

function rawCourseWithLessons(count) {
  const base = {
    title: '参考材料测试课', subtitle: '从资料到课堂', description: '用于验证参考材料接入与弹性课时。',
    tags: ['测试'], goals: ['能解释核心观点', '能用证据检查观点'], estimatedMinutes: 60,
    teacher: { name: '艾老师', title: '教练', style: '先问再讲', greeting: '你好。' },
    classmates: [{ name: '小明', persona: '提问者', style: '追问' }, { name: '小华', persona: '行动派', style: '做实验' }],
    lessons: [],
  }
  for (let index = 0; index < count; index += 1) {
    const quizType = index % 3 === 0 ? 'single' : index % 3 === 1 ? 'multiple' : 'short'
    const lesson = {
      title: `第 ${index + 1} 课：把资料变成理解`,
      summary: '从材料中提炼问题、概念与证据。', objectives: ['理解一个核心观点', '用证据检验它'], durationMinutes: 20,
      scenes: [
        { type: 'slide', title: '看到的不等于解释', bullets: ['观察和解释需要分开', '一个结论必须说明条件', '反例能帮助我们修正判断'], narration: '我们先从一个具体情境出发。请留意哪些是能被人核对的记录，哪些是对记录的解释。没有条件的结论听起来很顺，却很难被检验。' },
        { type: 'slide', title: '把主张写成可以检验的问题', bullets: ['说出你的主张', '写出会改变你判断的证据', '为证据设置可观察的标准'], narration: '现在把你的主张改写成可检验的问题。如果任何结果都不能改变你的判断，那么它可能只是一个态度，而不是一个可以被事实检验的主张。' },
        { type: 'quiz', title: '检查理解', prompt: '下面哪一种做法更能帮助我们检验一个主张？', questionType: quizType === 'short' ? 'single' : quizType, options: quizType === 'short' ? [{ id: 'A', text: '提前写下什么结果会改变判断' }, { id: 'B', text: '只找支持自己的例子' }, { id: 'C', text: '把结论说得更肯定' }, { id: 'D', text: '记住更多术语' }] : [{ id: 'A', text: '提前写下什么结果会改变判断' }, { id: 'B', text: '只找支持自己的例子' }, { id: 'C', text: '把结论说得更肯定' }, { id: 'D', text: '记住更多术语' }], correctOptionIds: quizType === 'multiple' ? ['A', 'D'] : ['A'], explanation: '预先写清可反驳的条件，能减少只找支持证据的倾向；其他做法更多是在加强原有判断。', knowledgePoint: '可检验的主张' },
        { type: 'experiment', title: '小实验：哪些证据会改变你', goal: '为一条主张写出可能的反例和检验结果。', steps: [{ title: '写主张', instruction: '写下一句你相信的关于本主题的话，并说明它成立的条件。' }, { title: '找反例', instruction: '想一个若出现就会削弱这句话的结果。' }, { title: '修订', instruction: '根据反例修改你的主张，使它可以被检验。' }], predictPrompt: '你预计自己的主张会在哪种条件下站不住脚？', explainPrompt: '反例让你修改了哪一部分？为什么？', knowledgePoint: '证伪' },
        { type: 'quiz', title: '简答：写出你的验证', prompt: '请写出一条能检验本课主张的证据，并说明为什么它有效。', questionType: 'short', referenceAnswer: '证据应当能在事先约定的条件下被观察或复现，如果结果与预期不符，就能提示我们修正判断。', rubric: [{ criterion: '给出可观察的证据', weight: 2 }, { criterion: '说明它为什么能检验主张', weight: 1 }], explanation: '有效证据不是让人更安心，而是有可能让人改变看法。', knowledgePoint: '证据标准' },
      ],
    }
    if (index % 2 === 0) {
      lesson.scenes.push({ type: 'discussion', title: '讨论：同一事实的不同解释', prompt: '同一份记录可能支持哪些不同解释？请说出两种并说明差异。', teacherPrompt: '先复述对方最有道理的部分。', classmateOpeners: [{ name: '小明', role: '提问者', text: '我想先确认这条记录是谁观察到的，以及当时有没有别的因素同时发生。' }, { name: '小华', role: '行动派', text: '我们可以先做一个小检验，只改变一个条件，再看结果会不会随之变化。' }], knowledgePoint: '解释的多样性' })
    } else {
      lesson.scenes.push({ type: 'project', title: '小项目：一次证据检验', scenario: '为一个你关心的说法设计一次小检查。', drivingQuestion: '什么证据会让这个说法更可信或被推翻？', roles: ['探索者', '验证者'], milestones: [{ title: '写下主张', description: '把说法写成可检验的句子。', deliverable: '一句话主张' }, { title: '收集证据', description: '记录两个可以核对的结果。', deliverable: '证据记录' }, { title: '写出修正', description: '说明结论如何变化。', deliverable: '三句话反思' }], rubric: [{ criterion: '主张可检验', description: '能被证据支持或反驳。', weight: 2 }, { criterion: '证据可追溯', description: '记录具体步骤。', weight: 1 }], knowledgePoint: '证据检验' })
    }
    base.lessons.push(lesson)
  }
  return base
}

function planWithLessons(count) {
  return {
    title: '规划课程', subtitle: '计划', description: '测试', goals: [],
    lessons: Array.from({ length: count }, (_, index) => ({
      title: `第 ${index + 1} 课：规划`, summary: '计划摘要', objectives: ['目标'], durationMinutes: 20,
      scenePlan: [{ type: 'slide', title: '讲授', focus: '概念' }, { type: 'quiz', quizType: 'single', title: '检测', focus: '理解' }],
    })),
  }
}

async function makeEnv(t, ai) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-openmaic-upgrade-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const store = new JsonStore(path.join(dir, 'data.json'))
  await store.init()
  const service = new OpenMaicService({ store, ai, config: {}, logger: null, version: '0.2.0' })
  return { service, store, dir }
}

function uploads(files = fixtureFiles) {
  return files.map((name) => ({ name, dataBase64: readFileSync(path.join(fixturesDir, name)).toString('base64') }))
}

function fixtureDocs() {
  return fixtureFiles.map((name) => {
    const buffer = readFileSync(path.join(fixturesDir, name))
    return { name, buffer }
  })
}

test('reference documents: PDF, DOCX, TXT and Markdown are extracted to readable text', async () => {
  const texts = {}
  for (const item of fixtureDocs()) {
    const doc = await extractReferenceBuffer(item)
    texts[doc.kind] = doc
    assert.ok(doc.characters > 1500, `${item.name} extracted enough text`)
    assert.ok(doc.text.length > 500)
  }
  assert.ok(texts.pdf.pages >= 2)
  assert.match(texts.pdf.text, /边界层/)
  assert.match(texts.pdf.text, /反射率/)
  assert.match(texts.docx.text, /高反射屋面/)
  assert.match(texts.docx.text, /绿色屋顶/)
  assert.match(texts.docx.text, /屋顶试点/) // table cell text
  assert.match(texts.docx.text, /^# /m) // heading style retained
  assert.match(texts.txt.text, /凉爽空间/)
  assert.match(texts.txt.text, /热行动计划/)
  assert.match(texts.md.text, /百叶箱/)
  assert.match(texts.md.text, /对照/)
  assert.equal(countReferenceMaterial(texts.pdf, texts.txt), texts.pdf.characters + texts.txt.characters)
})

test('reference upload validation is actionable and size/type/path guarded', async () => {
  await assert.rejects(() => extractReferenceBuffer({ name: 'notes.exe', buffer: Buffer.from('MZ') }), (error) => error.code === 'UNSUPPORTED_REFERENCE_TYPE')
  await assert.rejects(() => extractReferenceBuffer({ name: 'empty.txt', buffer: Buffer.alloc(0) }), (error) => error.code === 'REFERENCE_EMPTY')
  await assert.rejects(() => extractReferenceBuffer({ name: 'fake.pdf', buffer: Buffer.from('not a pdf') }), (error) => error.code === 'REFERENCE_INVALID')
  applyRejection(await captureRejection(() => prepareReferenceInputs({ files: uploads(['03-热健康与社区参与.txt']), paths: ['C:/tmp/a.txt'], allowPaths: false })), 'INVALID_ARGS')
  assert.throws(() => decodeReferenceBase64('not***valid***base64', '测试文件'), (error) => error.code === 'INVALID_ARGS')
  const one = await prepareReferenceInputs({ files: uploads(['03-热健康与社区参与.txt']) })
  assert.equal(one.length, 1)
  const viaPath = await prepareReferenceInputs({ paths: [path.join(fixturesDir, '04-测量与评估：怎么知道降温有用.md')], allowPaths: true })
  assert.equal(viaPath[0].kind, 'md')
  assert.match(viaPath[0].text, /体感/)
})


test('large uploads are accepted up to 128 MB and the RPC envelope agrees with the limit', async () => {
  assert.equal(REFERENCE_LIMITS.maxFileBytes, 128 * 1024 * 1024)
  assert.equal(REFERENCE_LIMITS.maxTotalBytes, 128 * 1024 * 1024)
  assert.ok(referenceRpcBodyLimit() >= Math.ceil(REFERENCE_LIMITS.maxTotalBytes / 3) * 4)
  const bigText = Buffer.alloc(9 * 1024 * 1024, 65)
  const decoded = decodeReferenceBase64(bigText.toString('base64'), 'big.txt')
  assert.equal(decoded.length, bigText.length)
  const doc = await extractReferenceBuffer({ name: 'big.txt', buffer: bigText })
  assert.equal(doc.characters, REFERENCE_LIMITS.maxExtractedChars)
  assert.ok(doc.warnings.some((line) => /240,000/.test(line)))
})

test('PDF page ranges are parsed and only the selected physical pages are extracted', async () => {
  assert.equal(parsePdfPageRanges('   '), null)
  assert.deepEqual(parsePdfPageRanges(' 1，3-4，4-5 '), {
    ranges: ['1', '3-5'], label: '1,3-5', pages: [1, 3, 4, 5], pageCount: 4,
  })
  assert.throws(() => parsePdfPageRanges('0'), (error) => error.code === 'INVALID_ARGS')
  assert.throws(() => parsePdfPageRanges('3-2'), (error) => error.code === 'INVALID_ARGS')
  assert.throws(() => parsePdfPageRanges('1-4', 3), (error) => error.code === 'INVALID_ARGS' && /超出/.test(error.message))
  const name = '01-热岛成因与尺度.pdf'
  const buffer = readFileSync(path.join(fixturesDir, name))
  const focused = await extractReferenceBuffer({ name, buffer, pageRanges: '1' })
  assert.equal(focused.pages, 3)
  assert.deepEqual(focused.pageSelection, { ranges: '1', requestedPages: 1, readPages: 1, totalPages: 3 })
  assert.match(focused.text, /^\[PDF 第 1 页\]/)
  assert.match(focused.text, /先分清三种/)
  assert.doesNotMatch(focused.text, /四个常见误区/)
  assert.ok(focused.characters < 1500)
  assert.match(focused.warnings.join(' '), /未选页面未提取正文/)
  await assert.rejects(
    () => extractReferenceBuffer({ name, buffer, pageRanges: '4' }),
    (error) => error.code === 'INVALID_ARGS' && /超出/.test(error.message),
  )
})

async function captureRejection(fn) {
  try { await fn(); return null } catch (error) { return error }
}
function applyRejection(error, code) {
  assert.ok(error, 'expected an error')
  assert.equal(error.code, code)
}

test('reference prompt context is bounded, traceable and derives a topic when missing', async () => {
  const docs = []
  for (const item of fixtureDocs()) docs.push(await extractReferenceBuffer(item))
  const context = buildReferenceContext(docs, { budget: 6000 })
  assert.equal(context.references.length, 4)
  assert.ok(context.totalCharacters > 6000)
  assert.ok(context.includedCharacters <= 6200)
  assert.equal(context.truncated, true)
  for (const name of fixtureFiles) assert.ok(context.text.includes(name))
  assert.match(context.text, /\[资料 1/)
  assert.equal(suggestTopicFromDocs(docs, ''), '01 热岛成因与尺度')
  const small = buildReferenceContext(docs.slice(2), { budget: 100000 })
  assert.equal(small.truncated, false)
  assert.match(small.text, /凉爽空间/)
})

test('elastic lesson plan scales with reference volume and keeps per-lesson bands', async () => {
  assert.equal(autoLessonCountForLoad(0), 4)
  assert.equal(autoLessonCountForLoad(12000), 4)
  assert.equal(autoLessonCountForLoad(20000), 6)
  assert.equal(autoLessonCountForLoad(24000), 8)
  assert.equal(autoLessonCountForLoad(40000), 12)
  assert.equal(autoLessonCountForLoad(90000), 12)
  const docs = []
  for (const item of fixtureDocs()) docs.push(await extractReferenceBuffer(item))
  const context = buildReferenceContext(docs)
  const auto = resolveLessonPlan({ sourceText: '', goals: [], lessonCountMode: 'auto', referenceInfo: context })
  assert.equal(auto.mode, 'auto')
  assert.equal(auto.lessons, 4) // the fixture pack is about 11k characters
  assert.equal(auto.densityStatus, 'balanced')
  const fixed = resolveLessonPlan({ sourceText: 'x'.repeat(20000), goals: [], lessonCountMode: 'fixed', lessonCount: 9 })
  assert.equal(fixed.lessons, 9)
  assert.equal(fixed.mode, 'fixed')
  const clamped = resolveLessonPlan({ sourceText: '', goals: [], lessonCount: 99 })
  assert.equal(clamped.lessons, 12)
  for (const count of [3, 4, 5, 6, 8, 10, 12]) {
    const input = normalizeGenerationInput({ topic: '城市热岛', language: 'zh', lessonCount: count })
    const raw = generateOfflineCourse(input)
    const course = normalizeCourse(raw, { input, generation: { pipeline: 'template', mode: 'offline' } })
    assert.equal(course.lessons.length, count)
    const density = assessCourseDensity(course)
    assert.ok(density.withinGuard, `offline count ${count} should stay in the load guard`)
    for (const lesson of course.lessons) assert.ok(lesson.scenes.length >= 4 && lesson.scenes.length <= 6)
  }
})

test('generate_course reads all four uploaded file types and uses them in the AI prompts', async (t) => {
  let planPrompt = ''
  let expandPrompt = ''
  const ai = new FakeAi({
    handlers: {
      json: async (opts) => {
        if (opts.purpose === 'openmaic-plan') { planPrompt = opts.prompt; return { value: planWithLessons(4), provider: 'fake', model: 'fake-1' } }
        const batch = /^openmaic-expand-(\d+)-(\d+)$/.exec(opts.purpose)
        if (batch) {
          expandPrompt = expandPrompt || opts.prompt
          const start = Number(batch[1]) - 1
          const end = Number(batch[2])
          return { value: { lessons: rawCourseWithLessons(4).lessons.slice(start, end) }, provider: 'fake', model: 'fake-1' }
        }
        throw new Error(`unexpected ${opts.purpose}`)
      },
    },
  })
  const { service } = await makeEnv(t, ai)
  const result = await service.generateCourse({ referenceFiles: uploads(), lessonCount: 'auto', audience: '社区工作者', language: 'zh' })
  assert.equal(result.generation.pipeline, 'plan-expand')
  assert.equal(result.generation.planSource, 'ai')
  assert.equal(result.generation.mode, 'ai')
  assert.equal(result.course.lessons.length, 4)
  assert.equal(result.course.lessons.flatMap((lesson) => lesson.scenes).length, 24)
  assert.match(result.course.topic, /热岛/)
  assert.equal(result.course.generation.references.length, 4)
  assert.deepEqual(result.course.generation.references.map((ref) => ref.kind).sort(), ['docx', 'md', 'pdf', 'txt'])
  assert.equal(result.generation.lessonPlan.mode, 'auto')
  assert.equal(result.generation.lessonPlan.lessons, 4)
  assert.equal(result.generation.planCheck.withinGuard, true)
  for (const needle of ['边界层', '高反射屋面', '凉爽空间', '百叶箱']) {
    assert.ok(planPrompt.includes(needle), `plan prompt should include ${needle}`)
    assert.ok(expandPrompt.includes(needle), `expand prompt should include ${needle}`)
  }
  assert.ok(!('text' in result.course.generation.references[0]), 'raw extracted text must not be persisted')
})

test('fixed 6-lesson generation uses batched expansion and remains density-checked', async (t) => {
  const six = rawCourseWithLessons(6)
  const prompts = []
  const ai = new FakeAi({
    handlers: {
      json: async (opts) => {
        if (opts.purpose === 'openmaic-plan') return { value: planWithLessons(6), provider: 'fake', model: 'fake-1' }
        const match = /^openmaic-expand-(\d+)-(\d+)$/.exec(opts.purpose)
        if (match) {
          prompts.push(opts.prompt)
          const start = Number(match[1]) - 1
          const end = Number(match[2])
          return { value: { lessons: six.lessons.slice(start, end) }, provider: 'fake', model: 'fake-1' }
        }
        throw new Error(`unexpected ${opts.purpose}`)
      },
    },
  })
  const { service } = await makeEnv(t, ai)
  const result = await service.generateCourse({ topic: '证据思维进阶', lessonCount: 6 })
  assert.equal(result.generation.pipeline, 'plan-expand')
  assert.equal(result.generation.mode, 'ai')
  assert.equal(result.course.lessons.length, 6)
  assert.equal(prompts.length, 3)
  assert.ok(!ai.calls.some((call) => call.opts.purpose === 'openmaic-course'), 'large courses must not fall back to a huge single pass when batches work')
  assert.match(prompts[0], /第 1–2 课/)
  assert.match(prompts[0], /第 1\/3 批/)
  assert.match(prompts[1], /第 3–4 课/)
  assert.match(prompts[2], /第 5–6 课/)
  assert.equal(result.generation.lessonPlan.mode, 'fixed')
  assert.equal(result.generation.planCheck.withinGuard, true)
  assert.deepEqual(result.generation.planCheck.scenesPerLesson.length, 6)
  for (const count of result.generation.planCheck.scenesPerLesson) assert.ok(count >= 4 && count <= 6)
})

test('reference material survives AI failure only as an honest offline fallback', async (t) => {
  const ai = new FakeAi({ handlers: { json: async () => { throw new Error('simulated outage') } } })
  const { service } = await makeEnv(t, ai)
  const result = await service.generateCourse({ referenceFiles: uploads(['03-热健康与社区参与.txt']), useAi: true })
  assert.equal(result.generation.mode, 'offline')
  assert.equal(result.generation.pipeline, 'template')
  assert.ok(result.course.lessons.length === 4, 'auto lesson count still honoured in fallback')
  assert.match(result.generation.warning, /离线模板不会使用其中的具体正文/)
  assert.match(result.generation.warning, /03-热健康与社区参与\.txt/)
  assert.equal(result.course.generation.references.length, 1)
  for (const lesson of result.course.lessons) assert.ok(lesson.scenes.length >= 4 && lesson.scenes.length <= 6)
})

test('reference reading fails closed for scanned, encrypted, legacy and damaged files; GBK text is decoded', async () => {
  const readEdge = (name) => readFileSync(path.join(fixturesDir, name))
  await assert.rejects(() => extractReferenceBuffer({ name: 'edge-blank.pdf', buffer: readEdge('edge-blank.pdf') }), (error) => error.code === 'REFERENCE_UNREADABLE' && /扫描件|OCR/.test(error.message))
  await assert.rejects(() => extractReferenceBuffer({ name: 'edge-password.pdf', buffer: readEdge('edge-password.pdf') }), (error) => error.code === 'REFERENCE_PASSWORD' && /加密/.test(error.message))
  await assert.rejects(() => extractReferenceBuffer({ name: 'broken.docx', buffer: readEdge('broken.docx') }), (error) => error.code === 'REFERENCE_INVALID' && /DOCX/.test(error.message))
  const gbk = await extractReferenceBuffer({ name: 'gbk-notes.txt', buffer: readEdge('gbk-notes.txt') })
  assert.match(gbk.text, /社区热岛观察笔记/)
  assert.match(gbk.text, /对照点和重复测量/)
  const tooMany = Array.from({ length: 7 }, () => uploads(['03-热健康与社区参与.txt'])[0])
  await assert.rejects(() => prepareReferenceInputs({ files: tooMany }), (error) => error.code === 'REFERENCE_TOO_MANY')
  const formerlyOversized = Buffer.alloc(8 * 1024 * 1024 + 1, 65).toString('base64')
  assert.equal(decodeReferenceBase64(formerlyOversized, 'big.txt').length, 8 * 1024 * 1024 + 1)
  const oversized = Buffer.alloc(REFERENCE_LIMITS.maxFileBytes + 1, 65).toString('base64')
  assert.throws(() => decodeReferenceBase64(oversized, 'big.txt'), (error) => error.code === 'REFERENCE_TOO_LARGE')
})

test('generation retries a transient batch failure instead of falling back to the offline template', async (t) => {
  const attempts = {}
  const ai = new FakeAi({
    handlers: {
      json: async (opts) => {
        if (opts.purpose === 'openmaic-plan') return { value: planWithLessons(3), provider: 'fake', model: 'fake-1' }
        const match = /^openmaic-expand-(\d+)-(\d+)$/.exec(opts.purpose)
        if (!match) throw new Error(`unexpected ${opts.purpose}`)
        attempts[opts.purpose] = (attempts[opts.purpose] || 0) + 1
        if (opts.purpose === 'openmaic-expand-1-2' && attempts[opts.purpose] === 1) throw new Error('simulated transient JSON error')
        return { value: { lessons: rawCourseWithLessons(3).lessons.slice(Number(match[1]) - 1, Number(match[2])) }, provider: 'fake', model: 'fake-1' }
      },
    },
  })
  const { service } = await makeEnv(t, ai)
  const result = await service.generateCourse({ topic: '重试测试', lessonCount: 3 })
  assert.equal(result.generation.mode, 'ai')
  assert.equal(result.generation.pipeline, 'plan-expand')
  assert.equal(result.generation.planSource, 'ai')
  assert.equal(attempts['openmaic-expand-1-2'], 2)
  assert.equal(result.course.lessons.length, 3)
})

test('generation splits a failed two-lesson batch into single-lesson retries', async (t) => {
  const ai = new FakeAi({
    handlers: {
      json: async (opts) => {
        if (opts.purpose === 'openmaic-plan') return { value: planWithLessons(3), provider: 'fake', model: 'fake-1' }
        const match = /^openmaic-expand-(\d+)-(\d+)$/.exec(opts.purpose)
        if (!match) throw new Error(`unexpected ${opts.purpose}`)
        const start = Number(match[1]) - 1
        const end = Number(match[2])
        if (start === 0 && end === 2) throw new Error('batch of two keeps failing')
        return { value: { lessons: rawCourseWithLessons(3).lessons.slice(start, end) }, provider: 'fake', model: 'fake-1' }
      },
    },
  })
  const { service } = await makeEnv(t, ai)
  const result = await service.generateCourse({ topic: '拆批测试', lessonCount: 3 })
  assert.equal(result.generation.mode, 'ai')
  assert.equal(result.generation.pipeline, 'plan-expand')
  assert.equal(result.course.lessons.length, 3)
  assert.ok(ai.calls.some((call) => call.opts.purpose === 'openmaic-expand-1-1'))
  assert.ok(ai.calls.some((call) => call.opts.purpose === 'openmaic-expand-2-2'))
  assert.ok(ai.calls.some((call) => call.opts.purpose === 'openmaic-expand-3-3'))
})

test('generation rescues a broken planning model with a local blueprint while content stays AI-written', async (t) => {
  let planCalls = 0
  let batchPrompt = ''
  const ai = new FakeAi({
    handlers: {
      json: async (opts) => {
        if (opts.purpose === 'openmaic-plan') { planCalls += 1; throw new Error('planned JSON cannot be parsed') }
        const match = /^openmaic-expand-(\d+)-(\d+)$/.exec(opts.purpose)
        if (!match) throw new Error(`unexpected ${opts.purpose}`)
        batchPrompt = opts.prompt
        return { value: { lessons: rawCourseWithLessons(3).lessons.slice(Number(match[1]) - 1, Number(match[2])) }, provider: 'fake', model: 'fake-1' }
      },
    },
  })
  const { service } = await makeEnv(t, ai)
  const result = await service.generateCourse({ topic: '规划失败救援', lessonCount: 3 })
  assert.equal(planCalls, 2)
  assert.equal(result.generation.mode, 'ai')
  assert.equal(result.generation.pipeline, 'plan-expand')
  assert.equal(result.generation.planSource, 'local-fallback')
  assert.match(result.course.title, /从问题到行动/)
  assert.match(batchPrompt, /全课大纲/)
  assert.equal(result.course.lessons.length, 3)
})

test('successful-generation UI discloses sampled references/local plan and keeps upload accessibility', () => {
  const client = readFileSync(path.join(here, '..', 'client.js'), 'utf8')
  assert.match(client, /const sampledRefs = arr\(generation\.references\)/) // populated for every classroom render
  assert.match(client, /ref\.truncated \|\| arr\(ref\.warnings\)\.length > 0/)
  assert.match(client, /let referenceNotice = null/)
  assert.match(client, /为适配模型上下文或读取上限/)
  assert.match(client, /未被使用的部分不会发送给模型/)
  assert.match(client, /generation\.planSource === 'local-fallback'/)
  assert.match(client, /referenceNotice,/)
  assert.match(client, /aria-hidden': 'true'/) // hidden file input is not a second screen-reader button
  assert.match(client, /role: 'status', 'aria-live': 'polite'/) // added-file count is announced
  assert.match(client, /files\.length >= REFERENCE_MAX_FILES/) // add control stops at six files
  assert.match(client, /生成时正文节选会发送给当前 DSH 模型/)
})

test('focused PDF pages flow into both generation prompts and metadata only use selected text', async (t) => {
  let planPrompt = ''
  const expandPrompts = []
  const ai = new FakeAi({
    handlers: {
      json: async (opts) => {
        if (opts.purpose === 'openmaic-plan') { planPrompt = opts.prompt; return { value: planWithLessons(3), provider: 'fake', model: 'fake-1' } }
        const batch = /^openmaic-expand-(\d+)-(\d+)$/.exec(opts.purpose)
        if (!batch) throw new Error(`unexpected ${opts.purpose}`)
        expandPrompts.push(opts.prompt)
        return { value: { lessons: rawCourseWithLessons(3).lessons.slice(Number(batch[1]) - 1, Number(batch[2])) }, provider: 'fake', model: 'fake-1' }
      },
    },
  })
  const { service } = await makeEnv(t, ai)
  const result = await service.generateCourse({
    topic: '热岛的证据', lessonCount: 3,
    referenceFiles: uploads(['01-热岛成因与尺度.pdf']),
    pdfPageRanges: '1',
  })
  const reference = result.generation.references[0]
  assert.deepEqual(reference.pageSelection, { ranges: '1', requestedPages: 1, readPages: 1, totalPages: 3 })
  assert.equal(reference.truncated, false)
  assert.ok(reference.warnings.some((line) => /已按所选物理页读取 1 页/.test(line)))
  assert.ok(!('text' in reference), 'selected raw text must not be persisted')
  for (const prompt of [planPrompt, ...expandPrompts]) {
    assert.match(prompt, /\[PDF 第 1 页\]/)
    assert.match(prompt, /页码引用规则/)
    assert.match(prompt, /先分清三种/)
    assert.doesNotMatch(prompt, /四个常见误区/)
  }
})

test('large-upload client exposes focus pages and sends them with generation', () => {
  const client = readFileSync(path.join(here, '..', 'client.js'), 'utf8')
  assert.match(client, /const REFERENCE_MAX_BYTES = 128 \* 1024 \* 1024;/)
  assert.match(client, /const REFERENCE_MAX_TOTAL_BYTES = 128 \* 1024 \* 1024;/)
  assert.match(client, /id: 'oma-ws-pdf-pages'/)
  assert.match(client, /params\.pdfPageRanges = pdfPageRanges/)
  assert.match(client, /未选页不提取正文/)
})

test('theme CSS: solid controls keep an opaque paired foreground and a zero-specificity reset', () => {
  const client = readFileSync(path.join(here, '..', 'client.js'), 'utf8')
  assert.match(client, /--oma-solid-bg: var\(--dsw-alias-label-primary\);/)
  assert.match(client, /--oma-solid-fg: var\(--dsw-alias-label-primary-foreground\);/)
  assert.doesNotMatch(client, /--oma-solid-fg: var\(--dsw-alias-bg-base\)/,
    'bg-base is overridden to transparent by the wallpaper engine and cannot be a readable foreground')
  assert.match(client, /--oma-solid-hover: color-mix\(in srgb, var\(--oma-solid-bg\) 86%, var\(--oma-solid-fg\)\);/)
  assert.match(client, /\.oma-root :where\(button, input, textarea, select\) \{ font: inherit; color: inherit; \}/,
    'form-control reset is zero-specificity so component button/input rules win the cascade')
  assert.doesNotMatch(client, /^\.oma-root button, \.oma-root input, \.oma-root textarea, \.oma-root select \{/m,
    'the old high-specificity reset overrode .oma-btn-primary colour and font weight')
  assert.ok(client.indexOf('.oma-btn-primary {') > client.indexOf('.oma-root :where('),
    'the later, equal-specificity .oma-btn-primary rule is the one that sets the solid foreground')
  for (const selector of ['.oma-btn-primary', '.oma-tutor-send', '.oma-msg-user .oma-msg-bubble']) {
    const at = client.indexOf(selector + ' {')
    assert.ok(at >= 0, `${selector} style present`)
    const line = client.slice(at, client.indexOf('\n', at))
    assert.match(line, /var\(--oma-solid-bg\)/, `${selector} uses inverted solid background`)
    assert.match(line, /var\(--oma-solid-fg\)/, `${selector} uses inverted solid foreground`)
  }
  assert.match(client, /body\[data-ds-dark-theme\]/)
  const literalColors = Array.from(client.matchAll(/(?:#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\()/g)).map((match) => match[0])
  assert.deepEqual(literalColors, [], 'new theme styles must not introduce literal colours')
})
