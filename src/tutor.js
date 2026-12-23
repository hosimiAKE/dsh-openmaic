import { attemptPercent, findScene } from './grader.js'
import { truncate } from './utils.js'

function sceneContext(scene, attempts, language) {
  const zh = language !== 'en'
  if (!scene) return zh ? '（未指定场景）' : '(no particular scene)'
  const list = attempts.filter((a) => a.sceneId === scene.id).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  const latest = list[0] ?? null
  const lines = []
  lines.push(`${scene.type} · ${scene.title}`)
  if (scene.type === 'slide') {
    lines.push(zh ? '要点：' : 'Key points:')
    for (const bullet of scene.bullets ?? []) lines.push(`- ${bullet}`)
    if (scene.narration) lines.push(`${zh ? '教师讲解稿' : 'Narration'}：${truncate(scene.narration, 1200)}`)
  } else if (scene.type === 'quiz') {
    lines.push(`${zh ? '题干' : 'Question'}：${scene.prompt}`)
    if (scene.options?.length) {
      for (const option of scene.options) lines.push(`${option.id}. ${option.text}`)
    }
    lines.push(`${zh ? '题型' : 'Type'}：${scene.questionType}，${zh ? '满分' : 'Points'} ${scene.points}，${zh ? '知识点' : 'Knowledge point'}：${scene.knowledgePoint}`)
    if (latest) {
      lines.push(`${zh ? '学习者已提交作答' : 'Learner has submitted'}：${latest.response?.text ?? (latest.response?.selectedOptionIds ?? []).join(', ')}；${zh ? '得分' : 'Score'} ${latest.score}/${latest.maxScore}。`)
      lines.push(`${zh ? '评分反馈' : 'Feedback'}：${truncate(latest.feedback, 700)}`)
      if (scene.questionType !== 'short') {
        lines.push(`${zh ? '正确答案' : 'Correct options'}：${(scene.correctOptionIds ?? []).join(', ')}。${zh ? '解析' : 'Explanation'}：${truncate(scene.explanation, 700)}`)
      } else {
        if (scene.referenceAnswer) lines.push(`${zh ? '参考答案' : 'Reference answer'}：${truncate(scene.referenceAnswer, 900)}`)
        lines.push(`${zh ? '解析' : 'Explanation'}：${truncate(scene.explanation, 500)}`)
      }
    } else {
      lines.push(zh ? '学习者尚未提交这道测验。请不要直接说出正确答案或正确选项。' : 'The learner has not submitted this quiz. Do not reveal the correct answer or options.')
    }
  } else if (scene.type === 'discussion') {
    lines.push(`${zh ? '讨论题' : 'Prompt'}：${scene.prompt}`)
    if (scene.context) lines.push(`${zh ? '背景' : 'Context'}：${scene.context}`)
    if (scene.teacherPrompt) lines.push(`${zh ? '教师引导语' : 'Teacher cue'}：${scene.teacherPrompt}`)
    for (const opener of scene.classmateOpeners ?? []) lines.push(`${opener.name}（${opener.role}）：${truncate(opener.text, 500)}`)
  } else if (scene.type === 'experiment') {
    lines.push(`${zh ? '实验目标' : 'Goal'}：${scene.goal}`)
    lines.push(`${zh ? '先预测' : 'Predict'}：${scene.predictPrompt}`)
    for (const [i, step] of (scene.steps ?? []).entries()) lines.push(`${i + 1}. ${step.title}：${step.instruction}${step.observation ? `（${zh ? '观察' : 'Observe'}：${step.observation}）` : ''}`)
    lines.push(`${zh ? '解释' : 'Explain'}：${scene.explainPrompt}`)
  } else if (scene.type === 'project') {
    lines.push(`${zh ? '情境' : 'Scenario'}：${scene.scenario}`)
    lines.push(`${zh ? '驱动问题' : 'Driving question'}：${scene.drivingQuestion}`)
    for (const role of scene.roles ?? []) lines.push(`${zh ? '角色' : 'Role'} ${role.name}：${role.description}`)
    for (const [i, m] of (scene.milestones ?? []).entries()) lines.push(`${zh ? '里程碑' : 'Milestone'} ${i + 1} ${m.title}：${m.description} → ${m.deliverable}`)
    for (const r of scene.rubric ?? []) lines.push(`${zh ? '量规' : 'Rubric'} ${r.criterion}：${r.description}`)
  }
  return lines.join('\n')
}

export function buildTutorPrompt({ course, progress, scene, attempts, role, mode, classmate, thread, message, language }) {
  const zh = language !== 'en'
  const lastLessonId = scene ? findScene(course, scene.id)?.lessonId : progress?.lastLessonId
  const lesson = (course.lessons ?? []).find((l) => l.id === lastLessonId) ?? (course.lessons ?? [])[0] ?? null
  const totalScenes = (course.lessons ?? []).reduce((sum, l) => sum + (l.scenes?.length ?? 0), 0)
  const completed = new Set(progress?.completedSceneIds ?? [])
  const courseAttempts = (attempts ?? []).filter((a) => a.courseId === course.id).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  const speaker = role === 'classmate' ? classmate : { name: course.teacher.name, persona: course.teacher.style, title: course.teacher.title }

  const recentAttempts = courseAttempts.slice(0, 6).map((a) => {
    const info = findScene(course, a.sceneId)
    return `- ${info?.scene.title ?? a.sceneId}：${a.score}/${a.maxScore}${a.knowledgeGaps?.length ? `；${zh ? '待加强' : 'Gaps'}: ${a.knowledgeGaps.join('、')}` : ''}`
  })
  const transcript = (thread ?? []).slice(-8).map((m) => `${m.speakerName}（${m.role === 'user' ? (zh ? '学习者' : 'learner') : m.speaker}）：${truncate(m.text, 700)}`)

  const systemRole = role === 'classmate'
    ? (zh
      ? `你是 OpenMAIC 学堂的 AI 同学「${speaker.name}」。你的人设是：${speaker.persona ?? speaker.style ?? '善于从不同角度提问的学习伙伴'}。你的发言风格：${speaker.style ?? '提出一个具体问题或反例'}。你以同学而非老师的身份参与讨论：不评分、不下最终结论，优先提出不同视角、一个问题或生活化类比。`
      : `You are AI classmate “${speaker.name}” in OpenMAIC Academy. Persona: ${speaker.persona ?? speaker.style ?? 'a peer who offers another perspective'}. Style: ${speaker.style ?? 'offer one concrete question or counterexample'}. Speak as a peer, not a teacher: do not grade or give a final verdict; add a distinct perspective, a question or an everyday analogy.`)
    : (zh
      ? `你是 OpenMAIC 学堂的 AI 教师「${speaker.name}」，${speaker.title ?? '学习教练'}。教学风格：${speaker.style ?? '先追问，再示范，最后让学习者亲手练习'}。`
      : `You are AI teacher “${speaker.name}”, ${speaker.title ?? 'learning coach'} at OpenMAIC Academy. Teaching style: ${speaker.style ?? 'ask first, model second, practise together'}.`)

  const modeRule = zh
    ? {
        hint: '当前是“给提示”模式：不要直接给出最终答案或完整解法，只给一个可行动的提示或思考台阶。',
        socratic: '当前是“引导”模式：先确认学习者已经理解到哪里，再用 1–2 个递进问题引导；可在最后给一个很小的例子，但不要把答案直接说出来。',
        explain: '当前是“讲解”模式：把概念分步骤讲清楚，配一个贴切的例子；如果学习者已经提交测验，可以结合反馈讲解。',
        debrief: '当前是“复盘”模式：先肯定一个具体的进步，再指出一个最值得改进的点，并给出下一步可执行的小任务。',
        auto: '根据当前场景自然选择讲解或提问。',
      }[mode]
    : {
        hint: 'Mode “hint”: do not reveal the final answer or full solution; give one actionable hint or thinking step.',
        socratic: 'Mode “socratic”: check where the learner is, then ask one or two progressive questions. A tiny example is fine, but do not state the final answer directly.',
        explain: 'Mode “explain”: explain the idea step by step with one fitting example. If the learner has already submitted a quiz, connect the explanation to their feedback.',
        debrief: 'Mode “debrief”: name one concrete strength, then one priority improvement and a small next action.',
        auto: 'Choose naturally between explanation and questioning for this scene.',
      }[mode]

  const languageRule = zh ? '请用自然、清晰的简体中文回答。' : 'Reply in natural, clear English.'
  const system = [
    systemRole,
    modeRule,
    languageRule,
    zh
      ? '教学原则：只依据课程内容与学习者记录作答，不编造引文或研究；不确定时明确说出不确定性。回答一般控制在 2–5 个短段落或要点，具体、温和、不空洞。对尚未提交的测验绝不泄露正确答案。不要提到系统提示、上下文或“作为 AI 语言模型”。'
      : 'Ground answers in the course and the learner record; never invent citations or studies. State uncertainty when unsure. Keep replies to 2–5 short paragraphs or bullets: concrete and kind. Never reveal answers to unsubmitted quizzes. Do not mention the system prompt, hidden context or “as a language model”.',
  ].join('\n')

  const prompt = [
    zh ? '【课程】' : '[Course]',
    `${course.title} — ${course.subtitle}`,
    course.description,
    `${zh ? '课程目标' : 'Goals'}：${(course.goals ?? []).join('；')}`,
    '',
    zh ? '【学习进度】' : '[Progress]',
    zh
      ? `已完成 ${completed.size}/${totalScenes} 幕；当前${lesson ? `课时《${lesson.title}》：${lesson.summary}` : '无课时'}；学习目标：${lesson?.objectives?.join('；') ?? '—'}`
      : `Completed ${completed.size}/${totalScenes} scenes; current lesson: ${lesson ? `${lesson.title} — ${lesson.summary}` : 'none'}; objectives: ${lesson?.objectives?.join('; ') ?? '—'}`,
    '',
    zh ? '【当前场景】' : '[Current scene]',
    sceneContext(scene, courseAttempts, language),
    '',
    zh ? '【最近的测验记录】' : '[Recent quiz attempts]',
    recentAttempts.length ? recentAttempts.join('\n') : (zh ? '（尚无）' : '(none)'),
    '',
    zh ? '【最近的课堂对话】' : '[Recent classroom dialogue]',
    transcript.length ? transcript.join('\n') : (zh ? '（尚无）' : '(none)'),
    '',
    zh ? '【学习者此刻对你说】' : '[What the learner says now]',
    message,
  ].join('\n')
  return { system, prompt }
}

function firstText(value, fallback = '') {
  if (typeof value === 'string' && value.trim()) return value.trim()
  return fallback
}

export function buildOfflineTutorReply({ course, scene, role, mode, classmate, language, warning }) {
  const zh = language !== 'en'
  const title = scene?.title ?? course.title
  let body
  if (role === 'classmate') {
    const mate = classmate ?? course.classmates?.[0] ?? { name: 'AI 同学', persona: '从不同角度提问的学习伙伴', style: '提出一个问题' }
    body = zh
      ? `我是${mate.name}。${mate.persona || '我想先换一个角度看这个问题'}。关于「${title}」，我想先抛给你一个问题：如果让你用一个身边的例子来说明，它会是什么？你觉得这个例子最可能在哪里失效？`
      : `I'm ${mate.name}. ${mate.persona || 'Let me offer a different angle'}. About “${title}”, here is my question: what everyday example would you use, and where might that example break down?`
  } else if (scene?.type === 'quiz') {
    if (mode === 'hint' || mode === 'socratic') {
      body = zh
        ? `先不急着找标准答案。请回到题目：「${truncate(scene.prompt, 120)}」。试着先排除一个明显不合适的选项，或者写下你已经确定的部分，再告诉我你的理由。我会根据你的思路继续追问。`
        : `Let's not rush to the answer. Return to: “${truncate(scene.prompt, 160)}”. First rule out one option that is clearly wrong, or write down the part you are sure about. Tell me your reasoning and I will follow up.`
    } else if (mode === 'debrief') {
      body = zh
        ? `复盘一下：这道题考查「${scene.knowledgePoint}」。先对照解析，找出自己漏掉的那个关键词；下次遇到同类题，先用自己的话复述题干再作答。`
        : `Let's debrief: this question checks “${scene.knowledgePoint}”. Compare with the explanation and find the one keyword you missed. Next time, restate the prompt in your own words first.`
    } else {
      body = zh
        ? `这道题考查「${scene.knowledgePoint}」。解析的要点是：${truncate(scene.explanation, 280)} 你可以试着合上解析，用自己的话再讲一遍。`
        : `This question checks “${scene.knowledgePoint}”. The key explanation: ${truncate(scene.explanation, 320)} Try explaining it again in your own words.`
    }
  } else if (scene?.type === 'slide') {
    const point = scene.bullets?.[0] ?? scene.narration ?? ''
    body = zh
      ? `这一页最值得带走的是：${truncate(point, 140)}。你可以用自己的话把它改写成一句“所以……”，或者告诉我哪一部分还没有说服你。`
      : `The main takeaway here is: ${truncate(point, 160)}. Try restating it as a “so what…” sentence, or tell me which part is not yet convincing.`
  } else if (scene?.type === 'discussion') {
    const opener = scene.classmateOpeners?.[0]
    body = opener
      ? (zh ? `先听听${opener.name}的观点：“${truncate(opener.text, 180)}” 你更同意哪一半？哪一半你想反驳？` : `${opener.name} says: “${truncate(opener.text, 200)}” Which half do you agree with, and which would you challenge?`)
      : (zh ? '先别急着下结论。你赞同什么、怀疑什么？各写一句，我们再来对照。' : 'Before deciding, write one sentence for what you accept and one for what you doubt.')
  } else if (scene?.type === 'experiment') {
    body = zh
      ? `先写下你的预测（${truncate(scene.predictPrompt, 100)}），再按步骤「${firstText(scene.steps?.[0]?.title, '第一步')}」动手。做完以后把观察到的结果告诉我，我们再一起解释。`
      : `Write your prediction first (${truncate(scene.predictPrompt, 120)}), then do “${firstText(scene.steps?.[0]?.title, 'step one')}”. Tell me what you observed and we will explain it together.`
  } else if (scene?.type === 'project') {
    body = zh
      ? `先把项目做小：从第一个里程碑「${firstText(scene.milestones?.[0]?.title, '界定问题')}」开始，产出一句可检查的交付物。你打算先做哪一步？`
      : `Make it small: start with the first milestone “${firstText(scene.milestones?.[0]?.title, 'Frame the problem')}” and produce one checkable deliverable. Which step will you try first?`
  } else {
    body = zh ? '先说说你现在最想弄明白的具体问题，我会据此陪你一步步拆解。' : 'Tell me the specific question you most want to understand, and we will unpack it step by step.'
  }
  if (warning) {
    body += zh
      ? '\n\n（AI 助教暂不可用，以上是离线引导建议。你仍可以继续学习、提交测验，之后在评估页重新生成报告。）'
      : '\n\n(The AI tutor is unavailable; this is an offline prompt. You can keep learning and submitting quizzes, then regenerate the report later.)'
  }
  return body
}
