# OpenMAIC 学堂 · Host ↔ Client 契约

> 本文件是实现约定，不是最终用户文档。Client 只能通过 Host 的同源 RPC 访问数据；Agent 工具调用同一个 Host 服务。

## 传输

- `POST /api/openmaic/rpc`
- 请求头：`content-type: application/json`
- 请求体：`{ "action": "<action>", "params": { ... } }`（`params` 可省略）
- 成功（HTTP 200）：`{ "ok": true, "data": <data> }`
- 失败（HTTP 4xx/5xx）：`{ "ok": false, "error": { "code": "<CODE>", "message": "<中文可读信息>" } }`
- 认证：沿用 DSH 同源认证（默认 required）。Client 直接 `fetch('/api/openmaic/rpc', { method: 'POST', credentials: 'same-origin', ... })` 即可。
- `GET /api/openmaic/health`：健康检查，无业务数据。

## 通用数据类型

```ts
type Level = 'beginner' | 'intermediate' | 'advanced'
type Language = 'zh' | 'en'
type SceneType = 'slide' | 'quiz' | 'discussion' | 'experiment' | 'project'
type Role = 'teacher' | 'classmate'
type TutorMode = 'auto' | 'explain' | 'socratic' | 'hint' | 'debrief'

interface CourseSummary {
  id: string
  title: string
  subtitle: string
  description: string
  topic: string
  audience: string
  level: Level
  language: Language
  tags: string[]
  estimatedMinutes: number
  lessonCount: number
  sceneCount: number
  quizCount: number
  createdAt: string       // ISO
  updatedAt: string
  generationMode: 'ai' | 'offline'
  generationPipeline: 'plan-expand' | 'single-pass' | 'template' | 'curated'
  enrolled: boolean
  progressPercent: number // 0..100
  completedLessons: number
  completedScenes: number
  averageScore: number | null // 0..100
  lastOpenedAt: string | null
  nextScene: { lessonId: string; sceneId: string; title: string; type: SceneType } | null
}

interface Course {
  id: string
  title: string
  subtitle: string
  description: string
  topic: string
  audience: string
  level: Level
  language: Language
  tags: string[]
  goals: string[]
  estimatedMinutes: number
  createdAt: string
  updatedAt: string
  generation: {
    pipeline: 'plan-expand' | 'single-pass' | 'template' | 'curated'
    mode: 'ai' | 'offline'
    provider: string | null
    model: string | null
    generatedAt: string
    warning?: string
    planSource?: 'ai' | 'local-fallback'   // 规划步骤是否用过本地兜底蓝图；内容仍由 AI 扩写
    lessonPlan?: LessonPlan                // 实际执行的弹性课时规划
    references?: ReferenceMeta[]           // 原始参考资料只存元数据，不存正文
    planCheck?: PlanCheck                  // 生成后的课时密度/结构自检
  }
  teacher: { name: string; title: string; style: string; greeting: string }
  classmates: Array<{ id: string; name: string; persona: string; style: string }>
  lessons: Array<{
    id: string
    title: string
    summary: string
    objectives: string[]
    durationMinutes: number
    order: number
    scenes: Scene[]
  }>
}

type LessonPlan = {
  mode: 'auto' | 'fixed'; requested: 'auto' | number; lessons: number
  sourceChars: number; goalCount: number; loadUnits: number
  averageSourceCharsPerLesson: number | null
  densityStatus: 'topic-led' | 'balanced' | 'light' | 'heavy'
  rationale: string
  bands: { scenesPerLesson: [4, 6]; sourceCharsPerLesson: [2200, 4800]; visibleCharsPerLesson: [900, 3600] }
}

type ReferenceMeta = {
  name: string; kind: 'pdf' | 'docx' | 'txt' | 'md'; bytes: number
  characters: number; pages?: number; includedCharacters: number
  truncated: boolean; warnings?: string[]
}

type PlanCheck = {
  targetLessons: number; actualLessons: number; lessonMode: 'auto' | 'fixed'
  scenesPerLesson: number[]; visibleCharsPerLesson: number[]
  inRange: boolean        // 按目标区间 [4–6 幕 / 900–3600 非空白字符] 判定
  withinGuard: boolean    // 按质量门硬护栏 [4–6 幕 / 550–5000 字符] 判定
  bands: { scenesPerLesson: [4, 6]; visibleCharsPerLesson: [900, 3600] }
  guardBands: { scenesPerLesson: [4, 6]; visibleCharsPerLesson: [550, 5000] }
}

// Scene 公共字段：id, type, title
// slide
interface SlideScene {
  id: string; type: 'slide'; title: string; eyebrow?: string
  bullets: string[]
  narration: string
  board: { title: string; points: string[] } | null
}
// quiz
interface QuizScene {
  id: string; type: 'quiz'; title: string; prompt: string
  questionType: 'single' | 'multiple' | 'short'
  options?: Array<{ id: string; text: string }>   // single/multiple 必有；id 通常为 A/B/C/D
  correctOptionIds?: string[]                     // single/multiple
  referenceAnswer?: string                        // short（供反馈/复习，不直接当作唯一答案）
  rubric?: Array<{ criterion: string; weight: number }>
  points: number                                   // 默认 10
  explanation: string
  knowledgePoint: string
  difficulty?: string
}
// discussion
interface DiscussionScene {
  id: string; type: 'discussion'; title: string; prompt: string
  context?: string; teacherPrompt?: string
  classmateOpeners: Array<{ name: string; role: string; text: string }>
  knowledgePoint?: string
}
// experiment（原生引导式互动实验）
interface ExperimentScene {
  id: string; type: 'experiment'; title: string; goal: string
  steps: Array<{ id: string; title: string; instruction: string; observation?: string }>
  predictPrompt: string; explainPrompt: string
  knowledgePoint?: string
}
// project（PBL）
interface ProjectScene {
  id: string; type: 'project'; title: string
  scenario: string; drivingQuestion: string
  roles: Array<{ name: string; description: string }>
  milestones: Array<{ id: string; title: string; description: string; deliverable: string }>
  rubric: Array<{ criterion: string; description: string; weight: number }>
  knowledgePoint?: string
}

interface CourseProgress {
  courseId: string
  enrolledAt: string
  lastOpenedAt: string | null
  lastLessonId: string | null
  lastSceneId: string | null
  completedLessonIds: string[]
  completedSceneIds: string[]
  bookmarkedSceneIds: string[]
  notes: Record<string, string>
  checklists: Record<string, number[]>   // sceneId -> 已勾选的项目序号（0-based，milestone/step）
  updatedAt: string
}

interface QuizAttempt {
  id: string; courseId: string; lessonId: string; sceneId: string
  knowledgePoint: string
  response: { selectedOptionIds?: string[]; text?: string }
  score: number; maxScore: number; correct: boolean | null
  feedback: string
  criteria?: Array<{ criterion: string; met: boolean; note: string }>
  knowledgeGaps: string[]
  gradedBy: 'deterministic' | 'ai' | 'heuristic'
  warning?: string
  createdAt: string
}

interface Evaluation {
  id: string; courseId: string; createdAt: string
  mode: 'ai' | 'local'; provider: string | null; model: string | null
  overallScore: number; maxScore: 100
  level: 'excellent' | 'good' | 'developing' | 'starting'
  summary: string
  criteria: Array<{ id: string; name: string; score: number; maxScore: 100; comment: string }>
  strengths: string[]
  gaps: Array<{ knowledgePoint: string; evidence: string; suggestion: string }>
  nextSteps: string[]
  recommendedLessonId: string | null
  teacherNote: string
  evidence: {
    completionPercent: number
    lessonsCompleted: number; lessonCount: number
    attemptCount: number
    averageScore: number | null
    mastery: Array<{ knowledgePoint: string; bestPercent: number; attempts: number }>
  }
  warning?: string
}

interface TutorMessage {
  id: string
  role: 'user' | 'assistant'
  speaker: 'student' | 'teacher' | 'classmate'
  speakerName: string
  text: string
  mode: TutorMode | null
  sceneId: string | null
  createdAt: string
  modelUsed?: 'ai' | 'offline' | null
  warning?: string
}

interface Feedback {
  courseId: string
  rating: number            // 1..5
  difficulty: 'too_easy' | 'just_right' | 'too_hard' | null
  comment: string
  updatedAt: string
}
```

## Actions

| action | params | data |
|---|---|---|
| `bootstrap` | `{}` | `{ model: { available, provider, model, configured, label }, stats, courses: CourseSummary[], lastActiveCourseId: string \| null, plugin: { version, storage: 'local' } }` |
| `get_course` | `{ courseId }` | `{ course, progress, attempts, lastEvaluation, evaluationStale, tutorMessages, feedback }`；`evaluationStale` 表示上次报告生成后又有新作答、完成场景或反馈，UI 应展示过期提示并引导重新生成 |
| `generate_course` | `{ topic?, audience?, goals?: string[] \| string, level?, language?, lessonCount?: 3..12 \| 'auto', sourceText?, useAi?, referenceFiles?: Array<{ name, dataBase64 }>, referencePaths?: string[], pdfPageRanges?: string }`；`referencePaths` 仅原生 Agent 工具可用，`referenceFiles` 供 UI/RPC；`pdfPageRanges` 是如 `24-26,75-89` 的 PDF 物理页码范围（对本次提供的 PDF 生效）；有可读资料时 `topic` 可省略 | `{ courseId, course, summary, generation }` |
| `create_demo_course` | `{}` | 同上；载入内置策展示例课（不调用 AI） |
| `delete_course` | `{ courseId }` | `{ deleted: true }` |
| `enroll_course` | `{ courseId }` | `{ progress }` |
| `set_scene_progress` | `{ courseId, sceneId, status?: 'in_progress'\|'completed', note?: string, bookmarked?: boolean, checklist?: number[] }` | `{ progress }` |
| `submit_quiz` | `{ courseId, sceneId, selectedOptionIds?: string[], text?: string }` | `{ attempt, progress, bestScore, evaluationStale: true }` |
| `ask_tutor` | `{ courseId, message, lessonId?, sceneId?, role?: 'teacher'\|'classmate', mode?: TutorMode, classmateId? }` | `{ reply: TutorMessage, messages: TutorMessage[] }`（messages 为包括开场问候的最近记录，最多 60 条） |
| `evaluate_course` | `{ courseId, useAi?: boolean }` | `{ evaluation, progress }` |
| `submit_feedback` | `{ courseId, rating: 1..5, difficulty?: 'too_easy'\|'just_right'\|'too_hard', comment?: string }` | `{ feedback }` |
| `get_archive` | `{}` | `{ evaluations: Evaluation[], attempts: QuizAttempt[], feedback: Feedback[], stats }` |

`bootstrap.stats`：
```ts
{
  courseCount: number; enrolledCount: number
  completedLessons: number; completedScenes: number; totalScenes: number
  attempts: number; averageScore: number | null
  evaluations: number; studyMinutes: number
}
```

`get_archive` 中 `evaluations` 每门课只保留最新一条，按 `createdAt` 倒序；`attempts` 最近 50 条，倒序；`feedback` 全部（最新在前）。

## 行为约定

- 错误统一抛 `OpenMaicError`（Host 内），HTTP 映射：`NOT_FOUND` → 404，`INVALID_ARGS` → 400，`MODEL_UNAVAILABLE` → 503，其他 500。Client 只需展示 `error.message`。
- 所有 action 都可能返回 JSON 错误；Client 不得假定成功。
- `generate_course` 的规划与扩写：规划最多尝试 2 次；扩写固定按 2 课时一批进行，每批最多 2 次，连续失败会拆成单课时再试；规划模型不可用时使用本地结构化蓝图，AI 规划路线失败时再用该蓝图重试一轮。只有所有 AI 路线都失败或调用方指定 `useAi:false` 时才回退离线课程模板，此时 `generation.mode === 'offline'`、`pipeline === 'template'` 且带 `generation.warning`；UI 必须展示这个状态，不能说成 AI 生成成功。离线模板不会声称使用了参考正文。
- `generate_course` 的参考资料限制：最多 6 个文件，单个 ≤128 MB，总量 ≤128 MB（RPC JSON 信封由 `referenceRpcBodyLimit()` 同步留足 base64 余量）；支持 PDF / DOCX / TXT / MD。`pdfPageRanges`（或 `extractReferenceBuffer({ pageRanges })`）按 PDF 物理页码只提取指定页（最多 400 页，越界/格式错/最大页数超限报 `INVALID_ARGS`），并在文本前插入 `[PDF 第 N 页]`；未选页不提取正文、不发送给模型。PDF 只读内嵌文本层，不做图像 OCR。解析失败是显式 `INVALID_ARGS` / `REFERENCE_*` 错误（400/413），不会降级成离线模板。原始文字只用于本次提示，不写入 `course.generation.references`；`generation.references` 记录名称、类型、字节数、提取字数、页数、`pageSelection`、实际节选字数和警告。
- `lessonCount:'auto'`（或省略）根据 `sourceChars + 250×目标数` 在 4–12 之间取整（每课目标约 3,200 字参考正文）；手动 3–12 原样保留。质量门要求 AI 生成的实际课时数等于 `lessonCount`、每课 4–6 幕、每课 550–5,000 个非空白可见字符，且场景/题型覆盖齐全；生成后写入 `generation.planCheck`，未通过时会先尝试本地蓝图再重试，不会直接冒充成功。
- `evaluate_course` 在 AI 不可用/失败时返回本地统计评估（`mode === 'local'`, `warning`）。
- `submit_quiz` 对单选/多选做确定性判分 + 即时反馈；简答题优先 AI 按 rubric 评分，失败时启发式评分并带 `warning`，`gradedBy` 标明实际方式。
- `ask_tutor` 在 AI 不可用时返回离线引导回复（`modelUsed === 'offline'`），不抛错；messages 中会保留 user 与 assistant 两条。
- 提交测验、改变完成场景或更新反馈后，`progress`/`attempts` 是服务端最新值；Client 应直接用返回值更新界面，并把已有的 `lastEvaluation` 标记为过期（提交测试/更新反馈的本地状态与之后 `get_course.evaluationStale` 均为 true；重新生成评估成功后清除）。
- `get_course` 可能更新 `lastOpenedAt` 与最近课程指针，不改变完成状态。
- 生成课程后自动报名（progress 已存在）。
- `nextScene` / 继续学习落点：`lastSceneId` 指向的场景尚未完成时留在该幕；已完成则从其后的下一幕开始找首个未完成场景（循环到开头）；全部完成时取最后一幕。卡片“下一幕”、Hero“继续学习”、评估推荐课时的跳转与桌面/服务端使用同一规则。

## UI 壳层约定

- 侧栏入口 `sidebar.panellist`：id `openmaic`，order 15，label 随 locale 返回 `OpenMAIC 学堂` / `OpenMAIC Academy`，图标自绘。
- 主面板 `main`：key `openmaic`；占满可用区域，内部自行滚动。
- 仅依赖 `react`（通过 `require('react')`），不要 import 任何 DSH Client 包，不要访问/修改其他插件 DOM。
- 颜色只能使用 DSH 主题 token（`var(--dsw-alias-*)`）或 `transparent`/`currentColor`/`color-mix(in srgb, var(--dsw-alias-...) X%, transparent)`；不要硬编码颜色值（图标艺术品内联 SVG 例外，可少量用色）。
- 所有样式使用 `.oma-` 前缀，随组件渲染一个 `<style>` 元素，不写 document.head。
- 所有可见文案走内部 i18n 字典（中文默认；可跟 `ctx.locale` 的当前 locale 切换英文，非必须完整英文，但至少中文可用）；不要拆分多个文件——Client 只有一个 `client.js`。
- 必须支持常见宽度（约 720px–1400px）与窄屏；左右栏可以折叠/堆叠，不能出现横向页面滚动或按钮被遮挡。
