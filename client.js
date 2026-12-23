// dsh-openmaic — native DSH Client entry (browser module).
// OpenMAIC Academy: a native course studio, classroom, AI tutor and learning archive.
// Only depends on React (through the DSH module loader); all business data comes from
// the Host plugin's same-origin RPC endpoint. See docs/CONTRACT.md.
window.__ModuleLoader__.load({
  id: 'dsh-openmaic',
  factory(require) {
    'use strict';
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useCallback, useMemo } = React;

    const ENDPOINT = '/api/openmaic/rpc';

    // ---------------------------------------------------------------------------
    // Labels & constants
    // ---------------------------------------------------------------------------
    const TYPE_LABEL = { slide: '讲授', quiz: '测验', discussion: '讨论', experiment: '实验', project: '项目' };
    const TYPE_ICON = { slide: 'bookOpen', quiz: 'clipboard', discussion: 'message', experiment: 'flask', project: 'flag' };
    const LEVEL_LABEL = { beginner: '入门', intermediate: '进阶', advanced: '高阶' };
    const EVAL_LEVEL = { excellent: '卓越', good: '良好', developing: '成长中', starting: '起步' };
    const DIFFICULTY_LABEL = { too_easy: '偏简单', just_right: '刚好', too_hard: '偏难' };
    const QTYPE_LABEL = { single: '单选题', multiple: '多选题', short: '简答题' };
    const GRADED_LABEL = { deterministic: '自动判分', ai: 'AI 评分', heuristic: '参考评分' };
    const MODE_LABEL = { socratic: '引导', hint: '给提示', explain: '讲解', debrief: '复盘', auto: '自动' };
    const MODE_HINT = {
      socratic: '用提问带我一步步思考',
      hint: '卡住时给我一点线索',
      explain: '把这个难点讲清楚',
      debrief: '帮我回顾与复盘刚才所学',
    };
    const GEN_STAGES = [
      { title: '规划课程大纲', desc: '梳理学习目标，安排课时与节奏' },
      { title: '扩展教学场景', desc: '为每一幕撰写讲解、讨论或实验' },
      { title: '设计测验与评价', desc: '设计测验评分标准与学情反馈' },
    ];
    const LEVEL_ORDER = ['excellent', 'good', 'developing', 'starting'];

    // ---------------------------------------------------------------------------
    // Tiny i18n layer: Chinese source strings are the dictionary keys, English
    // translations are optional (fallback to Chinese when a key is missing).
    // The Host content (courses, tutor replies, reports) is shown as returned.
    // ---------------------------------------------------------------------------
    const EN = {
      '学堂': 'Academy',
      '主导航': 'Main navigation',
      '课程库': 'Library',
      '课程工坊': 'Studio',
      '学习档案': 'Archive',
      '刷新': 'Refresh',
      '刷新模型状态与课程数据': 'Refresh model status and course data',
      '模型状态未知': 'Model status unknown',
      'AI 已就绪': 'AI ready',
      'AI 就绪 · {name}': 'AI ready · {name}',
      'AI 暂不可用 · 离线模式': 'AI unavailable · Offline',
      '未配置 AI · 离线模式': 'AI not configured · Offline',
      '关闭提示': 'Dismiss',
      '让好奇心变成一堂好课': 'Turn curiosity into a great lesson',
      '课程': 'Courses',
      '已学课时': 'Lessons learned',
      '已掌握场景': 'Scenes mastered',
      '平均测验分': 'Avg quiz score',
      '学习时长': 'Study time',
      '分钟': 'min',
      '小时': 'h',
      '按课时累计': 'Completed lessons',
      '共 {n} 幕': '{n} scenes in total',
      '完成测验后生成': 'Appears after your first quiz',
      '累计投入': 'Time invested',
      '我的课程': 'My courses',
      '生成新课程': 'New course',
      '继续学习': 'Continue learning',
      '回顾课程': 'Review course',
      '开始学习': 'Start learning',
      '查看': 'View',
      '删除': 'Delete',
      '取消': 'Cancel',
      '确认删除': 'Delete',
      '正在删除…': 'Deleting…',
      '载入示例课': 'Load demo course',
      '正在载入示例课…': 'Loading demo…',
      '生成我的第一门课': 'Create my first course',
      '学习进度': 'Progress',
      '已完成 {a} / {b} 幕': '{a} / {b} scenes done',
      '平均分 {s}': 'Average {s}',
      '上次学习：{when}': 'Last studied {when}',
      '尚未开始': 'Not started yet',
      '下一幕：{title}': 'Next: {title}',
      '刚刚': 'just now',
      '{n} 分钟前': '{n} min ago',
      '{n} 小时前': '{n} h ago',
      '{n} 天前': '{n} d ago',
      '{n} 课时': '{n} lessons',
      '{n} 幕': '{n} scenes',
      '{n} 个测验': '{n} quizzes',
      '约 {n} 分钟': '~{n} min',
      '离线模板': 'Offline template',
      '离线': 'Offline',
      '未命名课程': 'Untitled course',
      '课程工坊': 'Course studio',
      '把想法，变成一门可以学的课。': 'Turn an idea into a course you can learn from.',
      '课程主题': 'Course topic',
      '必填': 'Required',
      '学习受众': 'Audience',
      '难度': 'Level',
      '入门': 'Beginner',
      '进阶': 'Intermediate',
      '高阶': 'Advanced',
      '授课语言': 'Language',
      '中文': '中文',
      '课时数': 'Lessons',
      '3 课时': '3 lessons',
      '4 课时': '4 lessons',
      '5 课时': '5 lessons',
      '自动（按资料体量）': 'Auto (by material volume)',
      '选“自动”会按参考资料体量与目标安排 4–12 课时；手动可选 3–12。每课时目标 4–6 幕，教学负荷相近。': '“Auto” sizes 4–12 lessons from the reference volume and goals; you can also pick 3–12 manually. Each lesson targets 4–6 scenes with a similar teaching load.',
      '添加文件': 'Add files',
      '正在读取文件…': 'Reading files…',
      '支持 PDF、DOCX、TXT、MD；最多 6 个，每个不超过 128 MB，合计不超过 128 MB。': 'PDF, DOCX, TXT and MD supported; up to 6 files, 128 MB each, 128 MB total.',
      '参考资料总量超过 128 MB，请减少文件后再试。': 'Reference files exceed the 128 MB total limit. Remove some files and try again.',
      '已添加的参考资料文件': 'Added reference files',
      '尚未添加文件。也可以只粘贴文本。': 'No files added yet. You can also paste text only.',
      '移除文件 {name}': 'Remove file {name}',
      '已添加 {n} / 6 份文件；提交生成时会在本机解析正文。': 'Added {n} / 6 files. Text is parsed locally when you generate.',
      '添加参考资料文件': 'Add reference files',
      '暂不支持这个文件类型：{name}。请使用 PDF、DOCX、TXT 或 MD。': 'This file type is not supported: {name}. Use PDF, DOCX, TXT or MD.',
      '「{name}」超过 128 MB，无法添加。': '“{name}” is larger than 128 MB and cannot be added.',
      'PDF 精读页码（可选）': 'PDF focus pages (optional)',
      '只读取所选物理页，例如 17-27,106-114；未选页不提取正文，也不发送给模型。大文件建议先填页码。': 'Only the selected physical pages are read, e.g. 17-27,106-114. Unselected pages yield no text and are not sent to the model. Recommended for large files.',
      '例如：17-27,106-114': 'e.g. 17-27,106-114',
      '最多添加 6 个参考资料文件。': 'You can add up to 6 reference files.',
      '读取文件失败：{msg}': 'Could not read the file: {msg}',
      '请先填写课程主题，或添加参考资料，再开始生成。': 'Enter a course topic or add reference material before generating.',
      '可留空：将使用第一份资料的文件名作为课程主题。': 'Optional here: the first file’s name becomes the course topic.',
      '文件在本机提取文字；生成时正文节选会发送给当前 DSH 模型，原文不保存到课程数据。': 'Text is extracted on this machine; an excerpt is sent to the current DSH model during generation, and raw files are not saved with course data.',
      '课程通常需要 20–60 秒；资料较多时会分课时生成，可能需要 2–3 分钟。请保持页面开启，生成完成后会自动进入课堂。': 'A course usually takes 20–60 seconds; with many references it is generated in lesson batches and may take 2–3 minutes. Keep this page open — the classroom opens automatically when ready.',
      '课程已生成（{n} 课时），开始学习吧。': 'Course ready with {n} lessons — start learning.',
      '本次使用了离线模板生成课程，请查看课程中的生成提示。': 'An offline template was used for this course — see the generation note inside the course.',
      '文件读取失败，请重试。': 'Could not read the file — please try again.',
      '未知错误': 'Unknown error',
      '学习目标': 'Learning goals',
      '生成课程': 'Generate course',
      '正在生成课程…': 'Generating…',
      '正在生成课程': 'Generating your course',
      '参考资料': 'Reference material',
      '选填': 'Optional',
      '生成没有完成': 'Generation did not finish',
      'AI 模型当前不可用': 'The AI model is currently unavailable',
      'AI 模型当前不可用。离线模板不会使用你添加或粘贴的参考资料；配置好模型后再来，才能按资料生成。仍可用内置示例课体验学习与测验。': 'The AI model is currently unavailable. Offline templates do not use your attached or pasted reference material; configure a model to generate from your material. You can still explore the built-in demo course.',
      '参考资料使用说明': 'Reference usage notes',
      '为适配模型上下文或读取上限，以下资料仅使用可用部分：{items}。未被使用的部分不会发送给模型；原文不会保存到课程数据。': 'To fit the model context or reader limits, only the available part of some references was used: {items}. Unused parts are not sent to the model, and raw text is not saved with the course.',
      '《{name}》约 {used} / {total} 字': '“{name}”: about {used} of {total} characters',
      '本次规划模型未返回可用 JSON，系统改用本地结构化蓝图，课程内容仍由 AI 分批扩写。': 'The planning model did not return usable JSON, so a local structured outline was used; the course content was still expanded by AI in batches.',
      '读取提示：{msg}': 'Reading note: {msg}',
      '规划课程大纲': 'Planning the outline',
      '扩展教学场景': 'Expanding teaching scenes',
      '设计测验与评价': 'Designing quizzes and assessment',
      '生成之后': 'After generation',
      '学习档案': 'Learning archive',
      '每一次学习，都留下痕迹。': 'Every step of learning leaves a trace.',
      '刷新档案': 'Refresh archive',
      '正在刷新…': 'Refreshing…',
      '最新评估报告': 'Latest evaluations',
      '最近答题记录': 'Recent quiz attempts',
      '全部反馈': 'All feedback',
      '查看完整报告': 'Open full report',
      '暂无记录': 'No records yet',
      '返回课堂': 'Back to class',
      '返回课堂继续学习': 'Back to class',
      'AI 学情评估': 'AI learning review',
      '重新生成评估': 'Regenerate review',
      '生成评估': 'Generate review',
      '正在生成…': 'Generating…',
      '维度表现': 'Dimension scores',
      '优势亮点': 'Strengths',
      '下一步学习建议': 'Next steps',
      '需要补强的知识点': 'Knowledge to strengthen',
      '知识点掌握': 'Knowledge mastery',
      '教师寄语': 'Teacher note',
      '综合得分': 'Overall score',
      '本地评估': 'Local review',
      'AI 评估': 'AI review',
      '课程完成度': 'Completion',
      '完成课时': 'Lessons completed',
      '测验次数': 'Quiz attempts',
      '平均测验分': 'Average score',
      '课程目录': 'Course outline',
      '正在学习': 'Now learning',
      '总进度': 'Overall progress',
      '课程总进度': 'Overall course progress',
      'AI 助教': 'AI tutor',
      '上一幕': 'Previous',
      '下一幕': 'Next',
      '完成本幕': 'Complete scene',
      '已完成本幕': 'Scene complete',
      '正在保存…': 'Saving…',
      '收藏本幕': 'Bookmark scene',
      '已收藏': 'Bookmarked',
      '本幕笔记': 'Scene notes',
      '输入即自动保存': 'Autosaves as you type',
      '保存中…': 'Saving…',
      '未保存 · 自动保存中': 'Unsaved · autosaving soon',
      '已保存': 'Saved',
      '保存失败：{msg}。内容已保留，可点击重试。': 'Save failed: {msg}. Your text is kept — try again.',
      '重试': 'Retry',
      '朗读讲解': 'Read aloud',
      '停止朗读': 'Stop reading',
      '白板': 'Whiteboard',
      '老师讲解': 'Teacher explanation',
      '上一幕 / 下一幕': 'Previous / next scene',
      '提交答案': 'Submit answer',
      '提交中…': 'Submitting…',
      '正在批改…': 'Grading…',
      '再试一次': 'Try again',
      '反馈': 'Feedback',
      '解析': 'Explanation',
      '评分要点': 'Criteria',
      '需要巩固': 'To strengthen',
      '你的作答': 'Your answer',
      '你的回答': 'Your answer',
      '本幕最佳 {p}%': 'Best {p}%',
      '已作答 {n} 次': '{n} attempts',
      '评分方式：{m}': 'Graded by {m}',
      '回答正确，做得漂亮！': 'Correct — well done!',
      '还差一点，看看反馈再试一次。': 'Not quite — read the feedback and try again.',
      '已收到你的回答': 'Answer received',
      '请选择一个选项。': 'Choose one option.',
      '请至少选择一个选项。': 'Choose at least one option.',
      '写下你的回答后即可提交。': 'Write your answer to submit.',
      '单选题': 'Single choice',
      '多选题': 'Multiple choice',
      '简答题': 'Short answer',
      '满分 {n} 分': '{n} points',
      '邀请 AI 老师点评': 'Invite the AI teacher',
      '邀请 AI 同学发言': 'Invite the AI classmate',
      '正在邀请 AI 老师…': 'Inviting the AI teacher…',
      '正在邀请 AI 同学…': 'Inviting the AI classmate…',
      '同学们先说了什么': 'What classmates said first',
      'AI 的回复会出现在 AI 助教面板中；你也可以在下方笔记里写下自己的观点。': 'Replies appear in the AI tutor panel — or jot your own view in the notes below.',
      '实验目标': 'Experiment goal',
      '先预测一下': 'Make a prediction',
      '存入笔记': 'Save to notes',
      '已写入下方笔记': 'Saved to notes below',
      '实验步骤': 'Experiment steps',
      '已完成 {a} / {b} 步': '{a} / {b} steps done',
      '观察': 'Observation',
      '已完成': 'Done',
      '解释一下': 'Explain it',
      '项目情景': 'Project scenario',
      '驱动问题': 'Driving question',
      '团队角色': 'Team roles',
      '里程碑清单': 'Milestones',
      '已完成 {a} / {b} 项': '{a} / {b} done',
      '产出': 'Deliverable',
      '评价量规': 'Rubric',
      '权重 {w}': 'Weight {w}',
      'AI 助教': 'AI tutor',
      'AI 老师': 'AI teacher',
      'AI 同学': 'AI classmate',
      '我': 'Me',
      '正在思考…': 'Thinking…',
      '发送给 AI 助教': 'Send to the AI tutor',
      '给 AI 助教的留言': 'Message for the AI tutor',
      'Enter 发送 · Shift+Enter 换行 · 回复仅供学习参考': 'Enter to send · Shift+Enter for a new line · For learning reference only',
      '引导': 'Guide',
      '给提示': 'Hint',
      '讲解': 'Explain',
      '复盘': 'Debrief',
      '助教角色': 'Tutor role',
      '对话模式': 'Tutor mode',
      '正在重新生成评估，已先展示上一次的报告…': 'Regenerating the review — showing the previous report meanwhile…',
      '重新生成失败，已保留上一次报告': 'Regeneration failed — the previous report is kept',
      'AI 正在回顾你的学习轨迹…': 'AI is reviewing your learning journey…',
      '本地统计评估': 'Local statistics review',
      '建议回看': 'Suggested review',
      '建议回看：{title}': 'Suggested review: {title}',
      '前往第 {n} 课': 'Open lesson {n}',
      '下一步': 'Next step',
      '按自己的节奏继续学习': 'Keep going at your own pace',
      '这门课，你学得怎么样？': 'How was this course for you?',
      '课程评分（1–5 星）': 'Course rating (1–5 stars)',
      '{n} 星': '{n} stars',
      '1 星': '1 star',
      '2 星': '2 stars',
      '3 星': '3 stars',
      '4 星': '4 stars',
      '5 星': '5 stars',
      '偏简单': 'Too easy',
      '刚好': 'Just right',
      '偏难': 'Too hard',
      '课程难度感受': 'How difficult was the course?',
      '想对课程说的话（选填）': 'Anything to tell us? (optional)',
      '提交反馈': 'Submit feedback',
      '更新反馈': 'Update feedback',
      '正在提交…': 'Submitting…',
      '反馈已保存，谢谢你的认真建议。': 'Feedback saved — thank you for your thoughtful note.',
      '请先点击星星，为这门课打个分。': 'Please pick a star rating first.',
      '关闭错误提示': 'Dismiss error',
      '知道了': 'Got it',
      '正在加载…': 'Loading…',
      '重试加载': 'Retry',
      '暂无数据': 'Nothing here yet',
      '去课程库': 'Open library',
      '去课程工坊': 'Open studio',
    };
    let activeLang = 'zh';

    function t(text, vars) {
      let out = text == null ? '' : String(text);
      if (activeLang === 'en' && Object.prototype.hasOwnProperty.call(EN, out)) out = EN[out];
      if (vars) {
        out = out.replace(/\{(\w+)\}/g, function (m, key) {
          return vars[key] == null ? '' : String(vars[key]);
        });
      }
      return out;
    }

    function readLocaleId(ctx) {
      try {
        const loc = ctx && ctx.locale;
        let value = null;
        if (loc && typeof loc.getLocale === 'function') value = loc.getLocale();
        else if (loc && typeof loc.current === 'function') value = loc.current();
        else if (loc && loc.current) value = loc.current;
        else if (loc && loc.locale) value = loc.locale;
        if (value && typeof value === 'object') value = value.id || value.locale || value.name || '';
        return String(value || 'zh-CN');
      } catch (e) {
        return 'zh-CN';
      }
    }

    function readLang(ctx) {
      return /^en/i.test(readLocaleId(ctx)) ? 'en' : 'zh';
    }

    function sidebarLabel(ctx) {
      return /^zh/i.test(readLocaleId(ctx)) ? 'OpenMAIC 学堂' : 'OpenMAIC Academy';
    }

    // ---------------------------------------------------------------------------
    // Formatting & pure helpers
    // ---------------------------------------------------------------------------
    const pad2 = function (n) { return String(n).padStart(2, '0'); };
    const arr = function (v) { return Array.isArray(v) ? v : []; };
    function cx() {
      const out = [];
      for (let i = 0; i < arguments.length; i++) if (arguments[i]) out.push(arguments[i]);
      return out.join(' ');
    }
    function clamp(n, min, max) { const v = Number(n); if (!isFinite(v)) return min; return Math.max(min, Math.min(max, v)); }
    const REFERENCE_MAX_FILES = 6;
    const REFERENCE_MAX_BYTES = 128 * 1024 * 1024;
    const REFERENCE_MAX_TOTAL_BYTES = 128 * 1024 * 1024;
    const REFERENCE_ACCEPT = '.pdf,.docx,.txt,.md,.markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown';
    function referenceKindOf(name) {
      const m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
      const ext = m ? m[1].toLowerCase() : '';
      if (ext === 'pdf') return 'pdf';
      if (ext === 'docx') return 'docx';
      if (ext === 'txt') return 'txt';
      if (ext === 'md' || ext === 'markdown') return 'md';
      return null;
    }
    function fmtFileSize(bytes) {
      const n = Number(bytes) || 0;
      if (n >= 1024 * 1024) return (Math.round((n / 1024 / 1024) * 10) / 10) + ' MB';
      return Math.max(1, Math.round(n / 1024)) + ' KB';
    }
    function readFileBase64(file) {
      return new Promise(function (resolve, reject) {
        const reader = new FileReader();
        reader.onerror = function () { reject(new Error(t('文件读取失败，请重试。'))); };
        reader.onload = function () {
          const dataUrl = String(reader.result || '');
          const comma = dataUrl.indexOf(',');
          resolve(comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl);
        };
        reader.readAsDataURL(file);
      });
    }
    function toDate(value) {
      if (!value) return null;
      const d = value instanceof Date ? value : new Date(value);
      return isNaN(d.getTime()) ? null : d;
    }
    function fmtShortDate(value, withTime) {
      const d = toDate(value);
      if (!d) return t('暂无记录');
      const now = new Date();
      const sameYear = d.getFullYear() === now.getFullYear();
      const date = (sameYear ? '' : d.getFullYear() + '年') + (d.getMonth() + 1) + '月' + d.getDate() + '日';
      return withTime ? date + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) : date;
    }
    function fmtRelative(value) {
      const d = toDate(value);
      if (!d) return t('暂无记录');
      const diff = Date.now() - d.getTime();
      if (diff < 0) return fmtShortDate(d, false);
      if (diff < 60000) return t('刚刚');
      if (diff < 3600000) return t('{n} 分钟前', { n: Math.floor(diff / 60000) });
      if (diff < 86400000) return t('{n} 小时前', { n: Math.floor(diff / 3600000) });
      if (diff < 7 * 86400000) return t('{n} 天前', { n: Math.floor(diff / 86400000) });
      return fmtShortDate(d, false);
    }
    function fmtClock(value) {
      const d = toDate(value);
      return d ? pad2(d.getHours()) + ':' + pad2(d.getMinutes()) : '';
    }
    function fmtNum(n) {
      const v = Number(n);
      if (!isFinite(v)) return '—';
      return Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10);
    }
    function fmtScore(n) { return fmtNum(n); }
    function attemptPercent(a) {
      if (!a) return 0;
      const max = Number(a.maxScore);
      const score = Number(a.score);
      if (!isFinite(max) || max <= 0 || !isFinite(score)) return 0;
      return Math.round(clamp((score / max) * 100, 0, 100));
    }
    function studyTime(minutes) {
      const n = Math.max(0, Number(minutes) || 0);
      if (n < 60) return { value: String(Math.round(n)), unit: t('分钟') };
      const h = n / 60;
      return { value: h >= 10 ? String(Math.round(h)) : String(Math.round(h * 10) / 10), unit: t('小时') };
    }
    function initialOf(name) {
      const s = String(name == null ? '' : name).trim();
      if (!s) return '?';
      const first = Array.from(s)[0];
      return /[a-z]/i.test(first) ? first.toUpperCase() : first;
    }
    function truncate(text, max) {
      const s = String(text == null ? '' : text);
      const chars = Array.from(s);
      return chars.length > max ? chars.slice(0, max).join('') + '…' : s;
    }
    function flatScenes(course) {
      const out = [];
      const lessons = arr(course && course.lessons).slice().sort(function (a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); });
      lessons.forEach(function (lesson, li) {
        arr(lesson.scenes).forEach(function (scene, si) {
          out.push(Object.assign({}, scene, {
            lessonId: lesson.id,
            lessonTitle: lesson.title || '',
            lessonIndex: li,
            lessonOrder: Number(lesson.order) || 0,
            sceneIndex: si,
            sceneOrder: out.length,
          }));
        });
      });
      return out;
    }
    function nextSceneFor(course, progress) {
      const scenes = flatScenes(course);
      if (!scenes.length) return null;
      const p = progress || {};
      const completed = arr(p.completedSceneIds);
      const land = function (pick) { return { lessonId: pick.lessonId, sceneId: pick.id, title: pick.title || '', type: pick.type }; };
      const idx = scenes.findIndex(function (s) { return s.id === p.lastSceneId; });
      if (idx >= 0 && !completed.includes(scenes[idx].id)) return land(scenes[idx]);
      if (idx >= 0) {
        for (let step = 1; step < scenes.length; step++) {
          const candidate = scenes[(idx + step) % scenes.length];
          if (!completed.includes(candidate.id)) return land(candidate);
        }
      }
      const first = scenes.find(function (s) { return !completed.includes(s.id); }) || scenes[scenes.length - 1];
      return land(first);
    }
    function plainProse(value) {
      let s = String(value == null ? '' : value).replace(/\r\n/g, '\n');
      s = s.replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/__([^_\n]+)__/g, '$1').replace(/`([^`\n]+)`/g, '$1');
      s = s.replace(/^\s{0,3}#{1,6}\s+/gm, '').replace(/^\s*[-*]\s+/gm, '• ');
      return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    }
    function cleanEvaluation(ev) {
      if (!ev || typeof ev !== 'object') return ev || null;
      const next = Object.assign({}, ev, { summary: plainProse(ev.summary), teacherNote: plainProse(ev.teacherNote) });
      next.strengths = arr(ev.strengths).map(plainProse);
      next.nextSteps = arr(ev.nextSteps).map(plainProse);
      next.criteria = arr(ev.criteria).map(function (c) { return Object.assign({}, c, { comment: plainProse(c && c.comment) }); });
      next.gaps = arr(ev.gaps).map(function (g) { return Object.assign({}, g, { knowledgePoint: plainProse(g && g.knowledgePoint), evidence: plainProse(g && g.evidence), suggestion: plainProse(g && g.suggestion) }); });
      return next;
    }
    function cleanAttempt(a) {
      if (!a || typeof a !== 'object') return a;
      return Object.assign({}, a, {
        feedback: plainProse(a.feedback),
        knowledgeGaps: arr(a.knowledgeGaps).map(plainProse),
        criteria: arr(a.criteria).map(function (c) { return Object.assign({}, c, { note: plainProse(c && c.note) }); }),
        warning: a.warning ? plainProse(a.warning) : a.warning,
      });
    }
    function cleanTutorMessages(messages) {
      return arr(messages).map(function (m) {
        return m ? Object.assign({}, m, { text: plainProse(m.text), warning: m.warning ? plainProse(m.warning) : m.warning }) : m;
      });
    }
    function emptyProgress(courseId) {
      return {
        courseId: courseId, enrolledAt: '', lastOpenedAt: null, lastLessonId: null, lastSceneId: null,
        completedLessonIds: [], completedSceneIds: [], bookmarkedSceneIds: [], notes: {}, checklists: {}, updatedAt: '',
      };
    }
    function patchBootProgress(boot, progress, course) {
      if (!boot || !progress) return boot;
      const completedScenes = arr(progress.completedSceneIds).length;
      const completedLessons = arr(progress.completedLessonIds).length;
      let changed = false;
      const courses = arr(boot.courses).map(function (c) {
        if (c.id !== progress.courseId) return c;
        changed = true;
        const next = Object.assign({}, c, { completedScenes: completedScenes, completedLessons: completedLessons, lastOpenedAt: progress.lastOpenedAt || c.lastOpenedAt });
        if (course) {
          const total = flatScenes(course).length;
          next.progressPercent = total ? Math.round((completedScenes / total) * 100) : 0;
          next.nextScene = nextSceneFor(course, progress);
        }
        return next;
      });
      return changed ? Object.assign({}, boot, { courses: courses }) : boot;
    }
    function levelKey(level) { return EVAL_LEVEL[level] ? level : 'starting'; }
    function optionId(opt, index) {
      if (opt && opt.id != null && String(opt.id) !== '') return String(opt.id);
      return String.fromCharCode(65 + index);
    }

    // ---------------------------------------------------------------------------
    // Inline icons (all drawn with currentColor; no external assets)
    // ---------------------------------------------------------------------------
    const ICONS = {
      bookOpen: ['M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z', 'M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z'],
      sparkles: ['M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z', 'M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z'],
      refresh: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 4v7h-7'],
      arrowLeft: ['M19 12H5', 'M12 19l-7-7 7-7'],
      arrowRight: ['M5 12h14', 'M12 5l7 7-7 7'],
      star: ['M12 2.8l2.8 5.7 6.3.9-4.5 4.4 1 6.2L12 17.1 6.4 20l1-6.2L2.9 9.4l6.3-.9z'],
      check: ['M20 6L9 17l-5-5'],
      checkCircle: ['M22 11.1V12a10 10 0 1 1-5.9-9.1', 'M22 4L12 14l-3-3'],
      circle: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z'],
      close: ['M18 6L6 18', 'M6 6l12 12'],
      message: ['M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z'],
      clipboard: ['M9 3h6v4H9z', 'M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3', 'M9 13l2 2 4-4'],
      flask: ['M9 3h6', 'M10 3v6l-5.5 10a1.5 1.5 0 0 0 1.3 2h12.4a1.5 1.5 0 0 0 1.3-2L14 9V3', 'M7.5 15h9'],
      flag: ['M5 22V4', 'M5 4h13l-2 4 2 4H5'],
      send: ['M22 2L11 13', 'M22 2l-7 20-4-9-9-4z'],
      trash: ['M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14H6L5 6', 'M10 11v6', 'M14 11v6'],
      clock: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 6v6l4 2'],
      award: ['M8 21h8', 'M12 17v4', 'M7 4h10v5a5 5 0 0 1-10 0V4z', 'M7 6H4a2 2 0 0 0 2 4h1', 'M17 6h3a2 2 0 0 1-2 4h-1'],
      chart: ['M6 20V10', 'M12 20V4', 'M18 20v-7'],
      volume: ['M11 5L6 9H2v6h4l5 4V5z', 'M15.5 8.5a5 5 0 0 1 0 7', 'M18.5 5.5a9 9 0 0 1 0 13'],
      volumeX: ['M11 5L6 9H2v6h4l5 4V5z', 'M22 9l-6 6', 'M16 9l6 6'],
      alert: ['M12 3l10 18H2L12 3z', 'M12 9v5', 'M12 17.5v.5'],
      info: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 11v5', 'M12 7.5v.5'],
      bulb: ['M9 18h6', 'M10 22h4', 'M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2V17h6v-.3c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z'],
      bot: ['M12 2v3', 'M5 8h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z', 'M9 13h.01', 'M15 13h.01', 'M9 17h6', 'M2 12h1', 'M21 12h1'],
      users: ['M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M23 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
      user: ['M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'],
      chevronDown: ['M6 9l6 6 6-6'],
      chevronRight: ['M9 6l6 6-6 6'],
      list: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01'],
      note: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'],
      folder: ['M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z'],
      play: ['M8 5.5v13l11-6.5z'],
      target: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12z', 'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
      layers: ['M12 2L2 7l10 5 10-5z', 'M2 17l10 5 10-5', 'M2 12l10 5 10-5'],
      compass: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M16.2 7.8l-2.1 6.3-6.3 2.1 2.1-6.3z'],
      edit: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'],
      eye: ['M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
      plus: ['M12 5v14', 'M5 12h14'],
    };

    function Icon(props) {
      const name = props.name || 'circle';
      const paths = ICONS[name] || ICONS.circle;
      return h('svg', {
        className: cx('oma-icon', props.className),
        width: props.size || 18,
        height: props.size || 18,
        viewBox: '0 0 24 24',
        fill: props.fill || 'none',
        stroke: 'currentColor',
        strokeWidth: props.strokeWidth || 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: 'false',
        style: props.style,
      }, paths.map(function (d, i) { return h('path', { key: i, d: d }); }));
    }

    // Sidebar icon & brand mark. Drawing only with currentColor so it follows DSH themes.
    function OpenMaicIcon(props) {
      const size = (props && props.size) || 20;
      return h('svg', {
        width: size, height: size, viewBox: '0 0 36 36', fill: 'none', 'aria-hidden': true,
        focusable: 'false', style: { display: 'block', flex: 'none' },
        className: props && props.className,
      },
        h('path', { d: 'M5 10.4c4.7-1.6 8.8-.6 13 2.4v15.7c-4.3-2.7-8.5-3.5-13-2.3V10.4Z', fill: 'currentColor', opacity: 0.9 }),
        h('path', { d: 'M31 10.4c-4.7-1.6-8.8-.6-13 2.4v15.7c4.3-2.7 8.5-3.5 13-2.3V10.4Z', fill: 'currentColor', opacity: 0.55 }),
        h('path', { d: 'M27.8 3.7l1.1 2.5 2.5 1.1-2.5 1.1-1.1 2.5-1.1-2.5L24.2 7.3l2.5-1.1 1.1-2.5Z', fill: 'currentColor' })
      );
    }

    // ---------------------------------------------------------------------------
    // RPC transport
    // ---------------------------------------------------------------------------
    class RpcError extends Error {
      constructor(code, message) {
        super(message);
        this.name = 'RpcError';
        this.code = code;
      }
    }

    async function rpc(action, params) {
      let res;
      try {
        res = await fetch(ENDPOINT, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json', 'accept': 'application/json' },
          body: JSON.stringify(params === undefined ? { action: action } : { action: action, params: params }),
        });
      } catch (err) {
        throw new RpcError('NETWORK', t('无法连接 OpenMAIC 服务，请确认插件已启用、网络正常后再试。'));
      }
      let payload = null;
      try { payload = await res.json(); } catch (err) { payload = null; }
      if (!payload || typeof payload !== 'object') {
        throw new RpcError('BAD_RESPONSE', t('服务返回了无法识别的响应（HTTP {status}）。', { status: res.status }));
      }
      if (!res.ok || payload.ok !== true) {
        const e = payload.error && typeof payload.error === 'object' ? payload.error : {};
        const msg = typeof e.message === 'string' && e.message.trim() ? e.message : t('请求失败（HTTP {status}）。', { status: res.status });
        throw new RpcError(typeof e.code === 'string' ? e.code : 'RPC_ERROR', msg);
      }
      return payload.data;
    }

    // ---------------------------------------------------------------------------
    // Small UI primitives
    // ---------------------------------------------------------------------------
    function Btn(props) {
      const variant = props.variant || 'ghost';
      const size = props.size || 'md';
      const rest = Object.assign({}, props);
      delete rest.variant; delete rest.size; delete rest.icon; delete rest.iconRight; delete rest.children; delete rest.className; delete rest.type;
      const hasChildren = props.children != null && props.children !== '' && !(Array.isArray(props.children) && props.children.length === 0);
      return h('button', Object.assign({
        type: props.type || 'button',
        className: cx('oma-btn', 'oma-btn-' + variant, size === 'sm' && 'oma-btn-sm', size === 'lg' && 'oma-btn-lg', !hasChildren && 'oma-btn-icon', props.className),
      }, rest),
        props.icon ? h(Icon, { name: props.icon, size: size === 'sm' ? 15 : 16 }) : null,
        hasChildren ? h('span', { className: 'oma-btn-label' }, props.children) : null,
        props.iconRight ? h(Icon, { name: props.iconRight, size: size === 'sm' ? 15 : 16 }) : null
      );
    }

    function Spinner(props) {
      const size = props.size || 16;
      return h('span', {
        className: cx('oma-spinner', props.className),
        style: { width: size, height: size },
        role: props.label ? 'status' : undefined,
        'aria-label': props.label || undefined,
        'aria-hidden': props.label ? undefined : true,
      });
    }

    function Notice(props) {
      const kind = props.kind || 'info';
      const icons = { info: 'info', success: 'checkCircle', warn: 'alert', error: 'alert' };
      return h('div', {
        className: cx('oma-notice', 'oma-notice-' + kind, props.className),
        role: kind === 'error' ? 'alert' : 'status',
      },
        h('span', { className: 'oma-notice-icon' }, h(Icon, { name: props.icon || icons[kind] || 'info', size: 17 })),
        h('div', { className: 'oma-notice-body' },
          props.title ? h('strong', { className: 'oma-notice-title' }, props.title) : null,
          props.children ? h('div', { className: 'oma-notice-text' }, props.children) : null
        ),
        props.onClose ? h('button', { type: 'button', className: 'oma-notice-close', onClick: props.onClose, 'aria-label': t('关闭提示') }, h(Icon, { name: 'close', size: 15 })) : null
      );
    }

    function ProgressBar(props) {
      const value = clamp(Math.round(Number(props.value) || 0), 0, 100);
      return h('div', {
        className: cx('oma-progress', props.tone && props.tone !== 'brand' && ('oma-progress-' + props.tone), props.className),
        role: 'progressbar',
        'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': value,
        'aria-label': props.label || t('学习进度'),
        style: { height: (props.height || 6) + 'px' },
      }, h('span', { className: 'oma-progress-fill', style: { width: value + '%' } }));
    }

    function Avatar(props) {
      const size = props.size || 32;
      const tone = props.tone || 'brand';
      return h('span', {
        className: cx('oma-avatar', 'oma-avatar-' + tone, props.className),
        style: { width: size + 'px', height: size + 'px', fontSize: Math.max(11, Math.round(size * 0.4)) + 'px' },
        'aria-hidden': true,
      }, props.icon ? h(Icon, { name: props.icon, size: Math.round(size * 0.52) }) : initialOf(props.name));
    }

    function Stars(props) {
      const value = clamp(Math.round(Number(props.value) || 0), 0, 5);
      const size = props.size || 14;
      return h('span', { className: cx('oma-stars', props.className), role: 'img', 'aria-label': t('{n} 星', { n: value }) },
        [1, 2, 3, 4, 5].map(function (n) {
          return h('span', { key: n, className: cx('oma-star', n <= value && 'oma-star-on') },
            h(Icon, { name: 'star', size: size, fill: n <= value ? 'currentColor' : 'none', strokeWidth: 1.6 }));
        })
      );
    }

    function Field(props) {
      return h('div', { className: cx('oma-field', props.className) },
        (props.label || props.aside) ? h('div', { className: 'oma-field-top' },
          props.label ? h('label', { className: 'oma-label', htmlFor: props.htmlFor || undefined }, props.label,
            props.required ? h('span', { className: 'oma-required' }, t('必填')) : null) : null,
          props.aside ? h('span', { className: 'oma-field-aside' }, props.aside) : null
        ) : null,
        props.children,
        props.error ? h('p', { className: 'oma-field-error', role: 'alert' }, h(Icon, { name: 'alert', size: 13 }), h('span', null, props.error)) : null,
        (props.hint && !props.error) ? h('p', { className: 'oma-field-hint' }, props.hint) : null
      );
    }

    function StatCard(props) {
      return h('div', { className: 'oma-stat' },
        h('span', { className: 'oma-stat-icon' }, h(Icon, { name: props.icon || 'chart', size: 18 })),
        h('div', { className: 'oma-stat-body' },
          h('div', { className: 'oma-stat-value' }, h('strong', null, props.value), props.unit ? h('span', { className: 'oma-stat-unit' }, props.unit) : null),
          h('div', { className: 'oma-stat-label' }, props.label),
          props.sub ? h('div', { className: 'oma-stat-sub' }, props.sub) : null
        )
      );
    }

    function EmptyState(props) {
      return h('div', { className: 'oma-empty' },
        h('span', { className: 'oma-empty-icon' }, h(Icon, { name: props.icon || 'bookOpen', size: 28 })),
        h('h3', { className: 'oma-empty-title' }, props.title),
        props.text ? h('p', { className: 'oma-empty-text' }, props.text) : null,
        props.children ? h('div', { className: 'oma-empty-actions' }, props.children) : null
      );
    }

    function ModelChip(props) {
      const model = props.model;
      let tone = 'idle'; let text = t('模型状态未知'); let detail = '';
      if (model) {
        const name = model.label || [model.provider, model.model].filter(Boolean).join(' / ');
        detail = name || '';
        if (model.available) { tone = 'success'; text = name ? t('AI 就绪 · {name}', { name: name }) : t('AI 已就绪'); }
        else if (model.configured) { tone = 'warn'; text = t('AI 暂不可用 · 离线模式'); }
        else { tone = 'warn'; text = t('未配置 AI · 离线模式'); }
      }
      return h('span', {
        className: cx('oma-model-chip', 'oma-model-chip-' + tone, props.compact && 'oma-model-chip-compact', props.className),
        title: detail || text,
      },
        h('span', { className: 'oma-model-dot', 'aria-hidden': true }),
        h('span', { className: 'oma-model-text' }, text)
      );
    }

    function Toast(props) {
      const toast = props.toast;
      const onClose = props.onClose;
      useEffect(function () {
        const ms = toast.kind === 'error' ? 8000 : toast.kind === 'warn' ? 6500 : 4200;
        const timer = setTimeout(function () { onClose(); }, ms);
        return function () { clearTimeout(timer); };
      }, [toast.id]);
      const icons = { success: 'checkCircle', error: 'alert', warn: 'alert', info: 'info' };
      return h('div', { className: cx('oma-toast', 'oma-toast-' + toast.kind), role: toast.kind === 'error' ? 'alert' : 'status' },
        h('span', { className: 'oma-toast-icon' }, h(Icon, { name: icons[toast.kind] || 'info', size: 17 })),
        h('span', { className: 'oma-toast-text' }, toast.text),
        h('button', { type: 'button', className: 'oma-toast-close', onClick: onClose, 'aria-label': t('关闭提示') }, h(Icon, { name: 'close', size: 14 }))
      );
    }

    // ---------------------------------------------------------------------------
    // Shell: brand bar + primary navigation (library / workshop / archive)
    // ---------------------------------------------------------------------------
    function Shell(props) {
      const { boot, view, onNavigate, onRefresh, refreshing } = props;
      const tabs = [
        { id: 'library', label: t('课程库'), icon: 'bookOpen' },
        { id: 'workshop', label: t('课程工坊'), icon: 'sparkles' },
        { id: 'archive', label: t('学习档案'), icon: 'chart' },
      ];
      const tabRefs = useRef({});
      function onTabKey(e, index) {
        let next = null;
        if (e.key === 'ArrowRight') next = (index + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next == null) return;
        e.preventDefault();
        const tab = tabs[next];
        onNavigate(tab.id);
        const el = tabRefs.current[tab.id];
        if (el && typeof el.focus === 'function') el.focus();
      }
      return h(React.Fragment, null,
        h('header', { className: 'oma-topbar' },
          h('div', { className: 'oma-brand' },
            h('span', { className: 'oma-brand-mark' }, h(OpenMaicIcon, { size: 22 })),
            h('div', { className: 'oma-brand-copy' },
              h('span', { className: 'oma-brand-name' }, 'OpenMAIC ', h('span', { className: 'oma-brand-name-soft' }, t('学堂'))),
              h('span', { className: 'oma-brand-sub' }, t('让好奇心变成一堂好课'))
            )
          ),
          h('div', { className: 'oma-tabs', role: 'tablist', 'aria-label': t('主导航') },
            tabs.map(function (tab, i) {
              const active = view === tab.id;
              return h('button', {
                key: tab.id, type: 'button', role: 'tab', id: 'oma-tab-' + tab.id,
                'aria-selected': active, 'aria-controls': 'oma-panel', tabIndex: active ? 0 : -1,
                className: cx('oma-tab', active && 'oma-tab-active'),
                ref: function (el) { tabRefs.current[tab.id] = el; },
                onClick: function () { onNavigate(tab.id); },
                onKeyDown: function (e) { onTabKey(e, i); },
              }, h(Icon, { name: tab.icon, size: 15 }), h('span', null, tab.label));
            })
          ),
          h('div', { className: 'oma-topbar-right' },
            h(ModelChip, { model: boot.model }),
            h(Btn, {
              variant: 'ghost', size: 'sm', icon: 'refresh', className: cx('oma-refresh', refreshing && 'oma-is-busy'),
              onClick: onRefresh, disabled: !!refreshing, 'aria-label': t('刷新'), title: t('刷新模型状态与课程数据'),
            }, refreshing ? t('正在刷新…') : t('刷新'))
          )
        ),
        h('div', { className: 'oma-scroll', id: 'oma-panel', role: 'tabpanel', 'aria-labelledby': 'oma-tab-' + (view === 'workshop' || view === 'archive' ? view : 'library'), tabIndex: -1 }, props.children)
      );
    }

    // ---------------------------------------------------------------------------
    // Library view
    // ---------------------------------------------------------------------------
    function CourseCard(props) {
      const course = props.course;
      const confirming = props.confirming;
      const deleting = !!props.deleting;
      const progress = clamp(Math.round(Number(course.progressPercent) || 0), 0, 100);
      const done = progress >= 100;
      const primaryLabel = done ? t('回顾课程') : progress > 0 ? t('继续学习') : t('开始学习');
      const tags = arr(course.tags);
      const offline = course.generationMode === 'offline';
      const curated = course.generationPipeline === 'curated';
      return h('article', {
        className: cx('oma-course', confirming && 'oma-course-confirming'),
        onClick: function () { if (!confirming) props.onOpen(); },
      },
        h('div', { className: 'oma-course-tags' },
          course.level ? h('span', { className: 'oma-badge oma-badge-level' }, t(LEVEL_LABEL[course.level] || course.level)) : null,
          offline ? h('span', { className: 'oma-badge oma-badge-warn' }, h(Icon, { name: 'info', size: 12 }), curated ? t('内置示例') : t('离线模板')) : null,
          tags.slice(0, 3).map(function (tag, i) { return h('span', { key: i, className: 'oma-badge' }, tag); })
        ),
        h('button', { type: 'button', className: 'oma-course-title', onClick: function (e) { e.stopPropagation(); props.onOpen(); } }, course.title || t('未命名课程')),
        (course.subtitle || course.description) ? h('p', { className: 'oma-course-sub' }, course.subtitle || course.description) : null,
        h('div', { className: 'oma-course-meta' },
          h('span', null, h(Icon, { name: 'bookOpen', size: 13 }), t('{n} 课时', { n: course.lessonCount == null ? 0 : course.lessonCount })),
          h('span', null, h(Icon, { name: 'layers', size: 13 }), t('{n} 幕', { n: course.sceneCount == null ? 0 : course.sceneCount })),
          h('span', null, h(Icon, { name: 'clipboard', size: 13 }), t('{n} 个测验', { n: course.quizCount == null ? 0 : course.quizCount })),
          course.estimatedMinutes ? h('span', null, h(Icon, { name: 'clock', size: 13 }), t('约 {n} 分钟', { n: course.estimatedMinutes })) : null
        ),
        h('div', { className: 'oma-course-progress' },
          h('div', { className: 'oma-course-progress-head' }, h('span', null, t('学习进度')), h('strong', null, progress + '%')),
          h(ProgressBar, { value: progress, label: t('学习进度') }),
          h('div', { className: 'oma-course-progress-foot' },
            h('span', null, t('已完成 {a} / {b} 幕', { a: course.completedScenes == null ? 0 : course.completedScenes, b: course.sceneCount == null ? 0 : course.sceneCount })),
            h('span', null, t('平均分 {s}', { s: course.averageScore == null ? '—' : Math.round(Number(course.averageScore)) }))
          )
        ),
        h('div', { className: 'oma-course-foot' },
          h('span', null, h(Icon, { name: 'clock', size: 13 }), course.lastOpenedAt ? t('上次学习：{when}', { when: fmtRelative(course.lastOpenedAt) }) : t('尚未开始')),
          course.nextScene ? h('span', { className: 'oma-course-next' }, h(Icon, { name: TYPE_ICON[course.nextScene.type] || 'play', size: 13 }), t('下一幕：{title}', { title: course.nextScene.title || '' })) : null
        ),
        confirming
          ? h('div', { className: 'oma-course-confirm', onClick: function (e) { e.stopPropagation(); } },
              h('p', { className: 'oma-course-confirm-text' }, h(Icon, { name: 'alert', size: 15 }), h('span', null, t('删除后，这门课程的学习进度、测验与评估记录将一并移除，且无法恢复。'))),
              props.error ? h('p', { className: 'oma-inline-error', role: 'alert' }, h(Icon, { name: 'alert', size: 14 }), h('span', null, props.error)) : null,
              h('div', { className: 'oma-course-confirm-actions' },
                h(Btn, { variant: 'ghost', size: 'sm', onClick: props.onCancelDelete, disabled: deleting }, t('取消')),
                h(Btn, { variant: 'danger', size: 'sm', icon: 'trash', onClick: props.onConfirmDelete, disabled: deleting, 'aria-label': t('确认删除课程') }, deleting ? t('正在删除…') : t('确认删除'))
              )
            )
          : h('div', { className: 'oma-course-actions', onClick: function (e) { e.stopPropagation(); } },
              h(Btn, { variant: 'primary', size: 'sm', icon: done ? 'refresh' : progress > 0 ? 'play' : 'sparkles', onClick: props.onOpen }, primaryLabel),
              h(Btn, { variant: 'ghost', size: 'sm', icon: 'eye', onClick: props.onOpen }, t('查看')),
              h(Btn, { variant: 'plain', size: 'sm', icon: 'trash', className: 'oma-course-delete', onClick: props.onRequestDelete, 'aria-label': t('删除课程') }, t('删除'))
            )
      );
    }

    function LibraryView(props) {
      const { boot, onOpen, onGoWorkshop, onDemo, demo, onDelete } = props;
      const [confirmId, setConfirmId] = useState(null);
      const [deletingId, setDeletingId] = useState(null);
      const [deleteError, setDeleteError] = useState({ id: null, message: '' });
      const courses = arr(boot.courses);
      const stats = boot.stats || {};
      const lastActive = courses.find(function (c) { return c.id === boot.lastActiveCourseId; }) || null;
      const hasStats = ['courseCount', 'completedLessons', 'completedScenes', 'attempts', 'averageScore', 'studyMinutes'].some(function (k) { return Number(stats[k]) > 0; });
      const study = studyTime(stats.studyMinutes || 0);
      const statCards = [
        { icon: 'bookOpen', label: t('课程'), value: String(stats.courseCount == null ? courses.length : stats.courseCount), sub: t('{n} 门已报名', { n: stats.enrolledCount == null ? 0 : stats.enrolledCount }) },
        { icon: 'layers', label: t('已学课时'), value: String(stats.completedLessons || 0), sub: t('按课时累计') },
        { icon: 'target', label: t('已掌握场景'), value: String(stats.completedScenes || 0), sub: t('共 {n} 幕', { n: stats.totalScenes || 0 }) },
        { icon: 'award', label: t('平均测验分'), value: stats.averageScore == null ? '—' : String(Math.round(Number(stats.averageScore) || 0)), unit: stats.averageScore == null ? '' : '/ 100', sub: stats.averageScore == null ? t('完成测验后生成') : t('按每次作答均分') },
        { icon: 'clock', label: t('学习时长'), value: study.value, unit: study.unit, sub: t('累计投入') },
      ];
      const requestDelete = function (course) { setDeleteError({ id: null, message: '' }); setConfirmId(course.id); };
      const cancelDelete = function () { if (deletingId) return; setConfirmId(null); setDeleteError({ id: null, message: '' }); };
      const confirmDelete = async function (course) {
        if (deletingId) return;
        setDeletingId(course.id); setDeleteError({ id: null, message: '' });
        try {
          await onDelete(course.id);
          if (confirmId === course.id) setConfirmId(null);
        } catch (e) {
          setDeleteError({ id: course.id, message: (e && e.message) || t('删除失败，请稍后重试。') });
        } finally {
          setDeletingId(null);
        }
      };
      const primaryHero = lastActive
        ? h(Btn, { variant: 'primary', size: 'lg', icon: (Number(lastActive.progressPercent) || 0) >= 100 ? 'refresh' : 'play', onClick: function () { onOpen(lastActive); } }, t('继续学习'))
        : h(Btn, { variant: 'primary', size: 'lg', icon: 'sparkles', onClick: onGoWorkshop }, t('生成我的第一门课'));
      return h('div', { className: 'oma-container' },
        h('section', { className: 'oma-hero' },
          h('div', { className: 'oma-hero-copy' },
            h('span', { className: 'oma-eyebrow' }, h('span', { className: 'oma-eyebrow-dot' }), 'OPENMAIC ACADEMY · ', t('你的 AI 学习空间')),
            h('h1', { className: 'oma-hero-title' }, t('把任何一个好奇的问题，'), h('br'), h('span', { className: 'oma-hero-accent' }, t('变成一堂好课。'))),
            h('p', { className: 'oma-hero-sub' }, t('从课程工坊开始，让 AI 为你规划大纲、编排场景、设计测验。在课堂里讲授、讨论、动手实验，再让 AI 助教与学情评估陪你走完每一步。')),
            h('div', { className: 'oma-hero-actions' },
              primaryHero,
              h(Btn, { variant: 'ghost', size: 'lg', icon: 'bookOpen', onClick: onDemo, disabled: !!(demo && demo.busy) }, demo && demo.busy ? t('正在载入示例课…') : t('载入示例课')),
              (lastActive && courses.length > 0) ? h(Btn, { variant: 'plain', size: 'lg', icon: 'plus', onClick: onGoWorkshop }, t('生成新课程')) : null
            ),
            (demo && demo.error) ? h('p', { className: 'oma-inline-error oma-hero-error', role: 'alert' }, h(Icon, { name: 'alert', size: 14 }), h('span', null, demo.error)) : null,
            (lastActive && lastActive.nextScene) ? h('p', { className: 'oma-hero-next' }, h(Icon, { name: 'play', size: 13 }), h('span', null, t('上次学到：{title}', { title: lastActive.nextScene.title || '' }))) : null
          ),
          h('div', { className: 'oma-hero-art', 'aria-hidden': true },
            h('span', { className: 'oma-hero-orb oma-hero-orb-a' }),
            h('span', { className: 'oma-hero-orb oma-hero-orb-b' }),
            h('div', { className: 'oma-hero-board' },
              h('div', { className: 'oma-hero-board-top' }, h('span', { className: 'oma-hero-board-dot' }), h('span', null, t('今日课堂'))),
              h('div', { className: 'oma-hero-board-title' }, t('从问题出发，'), h('br'), t('在场景中学会。')),
              h('div', { className: 'oma-hero-board-row' }, h('span', { className: 'oma-hero-board-line', style: { width: '78%' } }), h('span', { className: 'oma-hero-board-line', style: { width: '56%' } }), h('span', { className: 'oma-hero-board-line', style: { width: '66%' } })),
              h('div', { className: 'oma-hero-board-foot' },
                ['讲授', '测验', '讨论', '实验'].map(function (label, i) { return h('span', { key: label, className: cx('oma-hero-board-chip', i === 0 && 'oma-hero-board-chip-on') }, t(label)); })
              )
            ),
            h('div', { className: 'oma-hero-float oma-hero-float-1' }, h(Icon, { name: 'sparkles', size: 15 }), t('AI 助教在线')),
            h('div', { className: 'oma-hero-float oma-hero-float-2' }, h(Icon, { name: 'chart', size: 15 }), t('学情评估'))
          )
        ),
        hasStats ? h('div', { className: 'oma-stats', 'aria-label': t('学习统计') },
          statCards.map(function (card) { return h(StatCard, { key: card.label, icon: card.icon, label: card.label, value: card.value, unit: card.unit, sub: card.sub }); })
        ) : null,
        h('div', { className: 'oma-section-head' },
          h('h2', { className: 'oma-section-title' }, t('我的课程'), h('span', { className: 'oma-count' }, courses.length)),
          courses.length > 0 ? h(Btn, { variant: 'ghost', size: 'sm', icon: 'plus', onClick: onGoWorkshop }, t('生成新课程')) : null
        ),
        courses.length === 0
          ? h(EmptyState, {
              icon: 'bookOpen', title: t('还没有课程，先从一个问题开始'),
              text: t('告诉我们你想学什么，AI 会帮你搭好大纲、场景与测验；也可以先载入一门示例课，感受一下 OpenMAIC 的课堂。'),
            },
              h(Btn, { variant: 'primary', icon: 'sparkles', onClick: onGoWorkshop }, t('生成我的第一门课')),
              h(Btn, { variant: 'ghost', icon: 'bookOpen', onClick: onDemo, disabled: !!(demo && demo.busy) }, demo && demo.busy ? t('正在载入示例课…') : t('载入示例课'))
            )
          : h('div', { className: 'oma-course-grid' },
              courses.map(function (course) {
                return h(CourseCard, {
                  key: course.id, course: course,
                  confirming: confirmId === course.id,
                  deleting: deletingId === course.id,
                  error: deleteError.id === course.id ? deleteError.message : '',
                  onOpen: function () { onOpen(course); },
                  onRequestDelete: function () { requestDelete(course); },
                  onCancelDelete: cancelDelete,
                  onConfirmDelete: function () { confirmDelete(course); },
                });
              })
            )
      );
    }

    // ---------------------------------------------------------------------------
    // Workshop view
    // ---------------------------------------------------------------------------
    function SegGroup(props) {
      return h('div', { className: 'oma-seg', role: 'radiogroup', 'aria-label': props.name },
        props.options.map(function (opt) {
          const on = props.value === opt.value;
          return h('button', {
            key: String(opt.value), type: 'button', role: 'radio', 'aria-checked': on,
            className: cx('oma-seg-opt', on && 'oma-seg-active'), disabled: !!props.disabled,
            onClick: function () { if (!props.disabled && !on) props.onChange(opt.value); },
          }, opt.label);
        })
      );
    }

    function GeneratingPanel(props) {
      const active = Math.max(0, Math.min(GEN_STAGES.length - 1, Number(props.stage) || 0));
      return h('div', { className: 'oma-gen', role: 'status', 'aria-live': 'polite', 'aria-busy': true },
        h('div', { className: 'oma-gen-head' },
          h('span', { className: 'oma-gen-orb' }, h(Icon, { name: 'sparkles', size: 20 })),
          h('div', { className: 'oma-gen-headcopy' },
            h('strong', { className: 'oma-gen-title' }, t('正在生成课程')),
            h('p', { className: 'oma-gen-sub' }, t('主题：{topic}', { topic: props.topic || t('未填写') }))
          )
        ),
        h('ol', { className: 'oma-gen-stages' },
          GEN_STAGES.map(function (stage, i) {
            const done = i < active; const current = i === active;
            return h('li', { key: i, className: cx('oma-gen-stage', done && 'oma-gen-stage-done', current && 'oma-gen-stage-active') },
              h('span', { className: 'oma-gen-dot' }, done ? h(Icon, { name: 'check', size: 12 }) : current ? h('span', { className: 'oma-gen-dot-core' }) : null),
              h('div', { className: 'oma-gen-stage-copy' }, h('strong', null, t(stage.title)), h('span', null, t(stage.desc)))
            );
          })
        ),
        h('div', { className: 'oma-gen-bar', 'aria-hidden': true }, h('span', { className: 'oma-gen-bar-fill' })),
        h('p', { className: 'oma-gen-foot' }, t('课程通常需要 20–60 秒；资料较多时会分课时生成，可能需要 2–3 分钟。请保持页面开启，生成完成后会自动进入课堂。'))
      );
    }

    function WorkshopView(props) {
      const { boot, draft, onChange, gen, onGenerate } = props;
      const [topicError, setTopicError] = useState('');
      const [fileError, setFileError] = useState('');
      const [fileBusy, setFileBusy] = useState(false);
      const topicRef = useRef(null);
      const fileRef = useRef(null);
      const busy = !!(gen && gen.busy);
      const modelAvailable = !!(boot.model && boot.model.available);
      const files = arr(draft.referenceFiles);
      const hasMaterial = files.length > 0 || !!String(draft.sourceText || '').trim();
      const hasPdf = files.some(function (f) { return f.kind === 'pdf' || referenceKindOf(f.name) === 'pdf'; });
      const set = function (patch) { onChange(patch); };
      const addFiles = async function (e) {
        const picked = Array.prototype.slice.call(e && e.target && e.target.files ? e.target.files : []);
        if (e && e.target) e.target.value = '';
        if (!picked.length || busy || fileBusy) return;
        const existing = arr(draft.referenceFiles);
        if (existing.length + picked.length > REFERENCE_MAX_FILES) {
          setFileError(t('最多添加 6 个参考资料文件。'));
          return;
        }
        const accepted = [];
        let firstError = '';
        for (let i = 0; i < picked.length; i++) {
          const f = picked[i];
          if (!referenceKindOf(f.name)) {
            firstError = firstError || t('暂不支持这个文件类型：{name}。请使用 PDF、DOCX、TXT 或 MD。', { name: f.name });
            continue;
          }
          if (f.size > REFERENCE_MAX_BYTES) {
            firstError = firstError || t('「{name}」超过 128 MB，无法添加。', { name: f.name });
            continue;
          }
          accepted.push(f);
        }
        const currentBytes = existing.reduce(function (sum, f) { return sum + (Number(f.size) || 0); }, 0);
        const incomingBytes = accepted.reduce(function (sum, f) { return sum + (Number(f.size) || 0); }, 0);
        if (currentBytes + incomingBytes > REFERENCE_MAX_TOTAL_BYTES) {
          setFileError(t('参考资料总量超过 128 MB，请减少文件后再试。'));
          return;
        }
        if (!accepted.length) { setFileError(firstError); return; }
        setFileBusy(true);
        setFileError('');
        try {
          const ready = [];
          for (let i = 0; i < accepted.length; i++) {
            const f = accepted[i];
            const dataBase64 = await readFileBase64(f);
            ready.push({
              id: 'ref_' + Date.now() + '_' + i + '_' + Math.random().toString(36).slice(2, 8),
              name: f.name,
              size: f.size,
              kind: referenceKindOf(f.name),
              dataBase64: dataBase64,
            });
          }
          set(function (prev) {
            const current = arr(prev.referenceFiles);
            const room = Math.max(0, REFERENCE_MAX_FILES - current.length);
            return Object.assign({}, prev, { referenceFiles: current.concat(ready.slice(0, room)) });
          });
          if (firstError) setFileError(firstError);
        } catch (err) {
          setFileError(t('读取文件失败：{msg}', { msg: (err && err.message) || '未知错误' }));
        } finally {
          setFileBusy(false);
        }
      };
      const removeFile = function (id) {
        set(function (prev) {
          return Object.assign({}, prev, { referenceFiles: arr(prev.referenceFiles).filter(function (f) { return f.id !== id; }) });
        });
        setFileError('');
      };
      const submit = function (e) {
        if (e && e.preventDefault) e.preventDefault();
        if (busy || fileBusy) return;
        if (!String(draft.topic || '').trim() && !hasMaterial) {
          setTopicError(t('请先填写课程主题，或添加参考资料，再开始生成。'));
          if (topicRef.current && typeof topicRef.current.focus === 'function') topicRef.current.focus();
          return;
        }
        setTopicError('');
        onGenerate();
      };
      return h('div', { className: 'oma-container' },
        h('header', { className: 'oma-page-head' },
          h('span', { className: 'oma-eyebrow' }, h(Icon, { name: 'sparkles', size: 13 }), t('课程工坊')),
          h('h1', { className: 'oma-page-title' }, t('把想法，变成一门可以学的课。')),
          h('p', { className: 'oma-page-sub' }, t('描述你想学的内容，AI 会帮你梳理目标、设计教学场景与测验。你随时可以回到课堂继续学习，或者去学习档案回看自己的进步。'))
        ),
        h('div', { className: 'oma-workshop-grid' },
          h('form', { className: 'oma-panel oma-workshop-form', onSubmit: submit, 'aria-busy': busy || fileBusy },
            (!modelAvailable && !busy) ? h(Notice, { kind: 'warn', icon: 'info', title: t('AI 模型当前不可用') }, t('AI 模型当前不可用。离线模板不会使用你添加或粘贴的参考资料；配置好模型后再来，才能按资料生成。仍可用内置示例课体验学习与测验。')) : null,
            busy ? h(GeneratingPanel, { stage: gen.stage, topic: draft.topic }) : null,
            (gen && gen.error) ? h(Notice, { kind: 'error', icon: 'alert', title: t('生成没有完成') }, gen.error) : null,
            h(Field, {
              label: t('课程主题'), required: !hasMaterial, htmlFor: 'oma-ws-topic', error: topicError,
              hint: hasMaterial ? t('可留空：将使用第一份资料的文件名作为课程主题。') : t('越具体越好，例如“用生活案例理解复利与通货膨胀”。'),
            },
              h('textarea', {
                id: 'oma-ws-topic', ref: topicRef, className: 'oma-input oma-textarea', rows: 3,
                value: draft.topic || '', placeholder: t('你想学什么？想解决什么问题？'), disabled: busy,
                'aria-required': !hasMaterial, 'aria-invalid': topicError ? true : undefined,
                onChange: function (e) { set({ topic: e.target.value }); if (topicError) setTopicError(''); },
              })
            ),
            h('div', { className: 'oma-form-row' },
              h(Field, { label: t('学习受众'), htmlFor: 'oma-ws-audience', hint: t('选填，帮助 AI 把握讲解的深度与例子。') },
                h('input', { id: 'oma-ws-audience', className: 'oma-input', type: 'text', value: draft.audience || '', placeholder: t('例如：零基础职场人、高二学生'), disabled: busy, onChange: function (e) { set({ audience: e.target.value }); } })
              ),
              h(Field, { label: t('难度'), hint: t('选择最适合你的起点。') },
                h(SegGroup, {
                  name: t('难度'), disabled: busy, value: draft.level,
                  options: [{ value: 'beginner', label: t('入门') }, { value: 'intermediate', label: t('进阶') }, { value: 'advanced', label: t('高阶') }],
                  onChange: function (v) { set({ level: v }); },
                })
              )
            ),
            h('div', { className: 'oma-form-row' },
              h(Field, { label: t('授课语言') },
                h(SegGroup, {
                  name: t('授课语言'), disabled: busy, value: draft.language,
                  options: [{ value: 'zh', label: t('中文') }, { value: 'en', label: 'English' }],
                  onChange: function (v) { set({ language: v }); },
                })
              ),
              h(Field, { label: t('课时数'), htmlFor: 'oma-ws-lessons', hint: t('选“自动”会按参考资料体量与目标安排 4–12 课时；手动可选 3–12。每课时目标 4–6 幕，教学负荷相近。') },
                h('select', {
                  id: 'oma-ws-lessons', className: 'oma-input oma-select',
                  value: draft.lessonCountMode === 'fixed' ? String(Number(draft.lessonCount) || 4) : 'auto',
                  disabled: busy || fileBusy,
                  onChange: function (e) {
                    const next = e.target.value;
                    if (next === 'auto') set({ lessonCountMode: 'auto' });
                    else set({ lessonCountMode: 'fixed', lessonCount: Number(next) });
                  },
                },
                  h('option', { value: 'auto' }, t('自动（按资料体量）')),
                  [3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (n) {
                    return h('option', { key: n, value: String(n) }, t('{n} 课时', { n: n }));
                  })
                )
              )
            ),
            h(Field, { label: t('学习目标'), htmlFor: 'oma-ws-goals', hint: t('选填，每行写一个目标。例如：能用自己的话解释复利效应。') },
              h('textarea', { id: 'oma-ws-goals', className: 'oma-input oma-textarea', rows: 3, value: draft.goals || '', placeholder: t('每行一个学习目标'), disabled: busy, onChange: function (e) { set({ goals: e.target.value }); } })
            ),
            h('div', { className: 'oma-source' },
              h('button', {
                type: 'button', className: 'oma-source-toggle', 'aria-expanded': !!draft.sourceOpen, 'aria-controls': 'oma-ws-source',
                onClick: function () { set({ sourceOpen: !draft.sourceOpen }); }, disabled: busy || fileBusy,
              },
                h(Icon, { name: 'folder', size: 15 }), h('span', null, t('参考资料')), h('span', { className: 'oma-source-optional' }, t('选填')),
                h(Icon, { name: draft.sourceOpen ? 'chevronDown' : 'chevronRight', size: 15, className: 'oma-source-caret' })
              ),
              draft.sourceOpen ? h('div', { id: 'oma-ws-source', className: 'oma-source-body' },
                h('p', { className: 'oma-field-hint' }, t('添加文件或粘贴讲义、文章摘录、课堂笔记。AI 会优先围绕这些材料设计课程。')),
                h('div', { className: 'oma-file-tools' },
                  h('button', {
                    type: 'button', className: 'oma-btn oma-btn-ghost oma-btn-sm',
                    disabled: busy || fileBusy || files.length >= REFERENCE_MAX_FILES,
                    onClick: function () { if (fileRef.current) fileRef.current.click(); },
                  }, h(Icon, { name: 'folder', size: 15 }), h('span', { className: 'oma-btn-label' }, fileBusy ? t('正在读取文件…') : t('添加文件'))),
                  h('input', {
                    ref: fileRef, id: 'oma-ws-files', type: 'file', className: 'oma-visually-hidden',
                    accept: REFERENCE_ACCEPT, multiple: true, tabIndex: -1,
                    disabled: busy || fileBusy || files.length >= REFERENCE_MAX_FILES, 'aria-hidden': 'true',
                    'aria-label': t('添加参考资料文件'), onChange: addFiles,
                  }),
                  h('span', { className: 'oma-file-limit' }, t('支持 PDF、DOCX、TXT、MD；最多 6 个，每个不超过 128 MB，合计不超过 128 MB。'))
                ),
                hasPdf ? h('div', { className: 'oma-pdf-focus' },
                  h(Field, {
                    label: t('PDF 精读页码（可选）'), htmlFor: 'oma-ws-pdf-pages',
                    hint: t('只读取所选物理页，例如 17-27,106-114；未选页不提取正文，也不发送给模型。大文件建议先填页码。'),
                  },
                    h('input', {
                      id: 'oma-ws-pdf-pages', className: 'oma-input', type: 'text',
                      value: draft.pdfPageRanges || '', placeholder: t('例如：17-27,106-114'), disabled: busy || fileBusy,
                      onChange: function (e) { set({ pdfPageRanges: e.target.value }); },
                    })
                  )
                ) : null,
                files.length ? h('ul', { className: 'oma-file-list', 'aria-label': t('已添加的参考资料文件') },
                  files.map(function (file) {
                    return h('li', { key: file.id, className: 'oma-file-item' },
                      h('span', { className: 'oma-file-kind oma-file-kind-' + file.kind }, file.kind === 'md' ? 'MD' : file.kind.toUpperCase()),
                      h('span', { className: 'oma-file-name', title: file.name }, file.name),
                      h('span', { className: 'oma-file-size' }, fmtFileSize(file.size)),
                      h('button', {
                        type: 'button', className: 'oma-icon-btn oma-file-remove', disabled: busy || fileBusy,
                        'aria-label': t('移除文件 {name}', { name: file.name }),
                        title: t('移除文件 {name}', { name: file.name }),
                        onClick: function () { removeFile(file.id); },
                      }, h(Icon, { name: 'close', size: 14 }))
                    );
                  })
                ) : null,
                files.length ? h('p', { className: 'oma-field-hint', role: 'status', 'aria-live': 'polite' }, t('已添加 {n} / 6 份文件；提交生成时会在本机解析正文。', { n: files.length })) : h('p', { className: 'oma-file-empty' }, t('尚未添加文件。也可以只粘贴文本。')),
                fileError ? h('p', { className: 'oma-file-error', role: 'alert' }, h(Icon, { name: 'alert', size: 13 }), h('span', null, fileError)) : null,
                h('textarea', { className: 'oma-input oma-textarea', rows: 6, value: draft.sourceText || '', placeholder: t('粘贴参考资料内容…'), disabled: busy, 'aria-label': t('参考资料内容'), onChange: function (e) { set({ sourceText: e.target.value }); } }),
                h('p', { className: 'oma-file-note' }, h(Icon, { name: 'info', size: 13 }), h('span', null, t('文件在本机提取文字；生成时正文节选会发送给当前 DSH 模型，原文不保存到课程数据。')))
              ) : null
            ),
            h('div', { className: 'oma-workshop-submit' },
              h('span', { className: 'oma-workshop-hint' }, h(Icon, { name: 'info', size: 14 }), t('课程生成后会自动保存，可随时回来继续学习。')),
              h(Btn, { variant: 'primary', size: 'lg', icon: 'sparkles', type: 'submit', disabled: busy || fileBusy }, fileBusy ? t('正在读取文件…') : busy ? t('正在生成课程…') : t('生成课程'))
            )
          ),
          h('aside', { className: 'oma-workshop-aside' },
            h('section', { className: 'oma-panel oma-tip-card' },
              h('h2', { className: 'oma-tip-title' }, h(Icon, { name: 'bulb', size: 17 }), t('写出好主题的小技巧')),
              h('ul', { className: 'oma-tip-list' },
                [
                  ['说得具体', '把“学点经济学”换成“理解央行加息为什么会影响到我的房贷”。'],
                  ['带上对象', '说明你的基础与身份，讲解的深度和例子会更贴近你。'],
                  ['写下目标', '用可验证的动词描述你想做到什么，例如“能解释”“能判断”。'],
                ].map(function (item, i) {
                  return h('li', { key: i }, h('span', { className: 'oma-tip-no' }, pad2(i + 1)), h('div', null, h('strong', null, item[0]), h('p', null, item[1])));
                })
              )
            ),
            h('section', { className: 'oma-panel oma-tip-card' },
              h('h2', { className: 'oma-tip-title' }, h(Icon, { name: 'compass', size: 17 }), t('生成之后')),
              h('ol', { className: 'oma-tip-steps' },
                [
                  ['带着场景学', '讲授、测验、讨论、实验与项目式学习，每一幕都有明确目标。'],
                  ['随时问助教', 'AI 老师与 AI 同学就在课堂右侧，引导、提示、讲解、复盘随你切换。'],
                  ['看见自己的进步', 'AI 学情评估会综合完成度、测验与知识点掌握，给出下一步建议。'],
                ].map(function (item, i) {
                  return h('li', { key: i }, h('span', { className: 'oma-tip-step-icon' }, h(Icon, { name: ['bookOpen', 'bot', 'chart'][i], size: 15 })), h('div', null, h('strong', null, item[0]), h('p', null, item[1])));
                })
              )
            )
          )
        )
      );
    }

    // ---------------------------------------------------------------------------
    // Archive view
    // ---------------------------------------------------------------------------
    function AttemptRow(props) {
      const attempt = props.attempt || {};
      const [open, setOpen] = useState(false);
      const pct = attemptPercent(attempt);
      const correct = attempt.correct;
      const response = attempt.response || {};
      const selected = arr(response.selectedOptionIds);
      const answerText = selected.length ? selected.join('、') : (response.text ? String(response.text) : t('未记录作答内容'));
      const tone = correct === true ? 'ok' : correct === false ? 'bad' : 'neutral';
      return h('div', { className: cx('oma-attempt', open && 'oma-attempt-open') },
        h('button', {
          type: 'button', className: 'oma-attempt-head', 'aria-expanded': open,
          onClick: function () { setOpen(!open); },
        },
          h('span', { className: 'oma-attempt-state oma-attempt-state-' + tone }, h(Icon, { name: correct === true ? 'checkCircle' : 'clipboard', size: 18 })),
          h('span', { className: 'oma-attempt-main' },
            h('strong', null, attempt.knowledgePoint || attempt.sceneTitle || t('随堂测验')),
            h('span', null, [props.courseTitle, props.sceneTitle, t('作答：{v}', { v: truncate(answerText, 40) })].filter(Boolean).join(' · '))
          ),
          h('span', { className: 'oma-attempt-score' }, h('strong', null, fmtScore(attempt.score) + '/' + fmtScore(attempt.maxScore)), h('em', null, pct + '%')),
          h('span', { className: 'oma-attempt-date' }, fmtRelative(attempt.createdAt)),
          h(Icon, { name: 'chevronDown', size: 16, className: cx('oma-attempt-caret', open && 'oma-attempt-caret-open') })
        ),
        open ? h('div', { className: 'oma-attempt-body' },
          h('div', { className: 'oma-kv' }, h('span', null, t('你的作答')), h('p', null, answerText)),
          h('div', { className: 'oma-kv' }, h('span', null, t('反馈与解析')), h('p', null, attempt.feedback || t('暂无反馈'))),
          arr(attempt.criteria).length ? h('ul', { className: 'oma-criteria-list' },
            arr(attempt.criteria).map(function (c, i) {
              return h('li', { key: i, className: c.met ? 'oma-criteria-met' : 'oma-criteria-miss' },
                h(Icon, { name: c.met ? 'checkCircle' : 'circle', size: 15 }),
                h('div', null, h('strong', null, c.criterion || ''), c.note ? h('span', null, c.note) : null)
              );
            })
          ) : null,
          arr(attempt.knowledgeGaps).length ? h('div', { className: 'oma-kv' }, h('span', null, t('需要巩固')),
            h('div', { className: 'oma-chip-row' }, arr(attempt.knowledgeGaps).map(function (g, i) { return h('span', { key: i, className: 'oma-badge oma-badge-warn' }, g); }))
          ) : null,
          h('div', { className: 'oma-attempt-meta' },
            h('span', null, t('评分方式：{m}', { m: t(GRADED_LABEL[attempt.gradedBy] || attempt.gradedBy || '—') })),
            attempt.warning ? h('span', { className: 'oma-warn-text' }, attempt.warning) : null
          )
        ) : null
      );
    }

    function ArchiveView(props) {
      const { boot, archive, loading, error, onRefresh, onOpenEvaluation, onGoLibrary, onGoWorkshop } = props;
      const courses = arr(boot.courses);
      function titleOf(courseId, hint) {
        const c = courses.find(function (x) { return x.id === courseId; });
        if (!c || !c.title) return hint || t('课程 {id}', { id: String(courseId || '').slice(0, 6) });
        return c.title;
      }
      const head = h('header', { className: 'oma-page-head oma-page-head-row' },
        h('div', null,
          h('span', { className: 'oma-eyebrow' }, h(Icon, { name: 'chart', size: 13 }), t('学习档案')),
          h('h1', { className: 'oma-page-title' }, t('每一次学习，都留下痕迹。')),
          h('p', { className: 'oma-page-sub' }, t('回看你的评估报告、答题记录与课程反馈，看见自己的进步与下一步。'))
        ),
        h(Btn, { variant: 'ghost', size: 'sm', icon: 'refresh', onClick: onRefresh, disabled: !!loading, className: cx(loading && 'oma-is-busy') }, loading ? t('正在刷新…') : t('刷新档案'))
      );
      if (!archive) {
        return h('div', { className: 'oma-container' }, head,
          error
            ? h('div', { className: 'oma-panel oma-error-panel' },
                h('span', { className: 'oma-error-icon' }, h(Icon, { name: 'alert', size: 26 })),
                h('h3', null, t('学习档案加载失败')),
                h('p', null, error),
                h(Btn, { variant: 'primary', icon: 'refresh', onClick: onRefresh, disabled: !!loading }, loading ? t('正在加载…') : t('重试加载'))
              )
            : h('div', { className: 'oma-panel oma-loading-panel', role: 'status', 'aria-busy': true }, h(Spinner, { size: 24 }), h('p', null, t('正在整理你的学习档案…')))
        );
      }
      const evaluations = arr(archive.evaluations);
      const attempts = arr(archive.attempts);
      const feedbackList = arr(archive.feedback);
      const stats = archive.stats || null;
      const isEmpty = !evaluations.length && !attempts.length && !feedbackList.length;
      const study = studyTime(stats && stats.studyMinutes);
      const statCards = stats ? [
        { icon: 'bookOpen', label: t('已报名课程'), value: String(stats.enrolledCount != null ? stats.enrolledCount : (stats.courseCount != null ? stats.courseCount : 0)), sub: t('课程总数 {n}', { n: stats.courseCount != null ? stats.courseCount : courses.length }) },
        { icon: 'layers', label: t('已学课时'), value: String(stats.completedLessons || 0), sub: t('已掌握 {n} 幕', { n: stats.completedScenes || 0 }) },
        { icon: 'clipboard', label: t('测验次数'), value: String(stats.attempts || 0), sub: t('每次作答都有记录') },
        { icon: 'award', label: t('平均测验分'), value: stats.averageScore == null ? '—' : String(Math.round(Number(stats.averageScore) || 0)), unit: stats.averageScore == null ? '' : '/ 100', sub: t('按每次作答均分') },
        { icon: 'chart', label: t('评估报告'), value: String(stats.evaluations != null ? stats.evaluations : evaluations.length), sub: t('每门课程最新一份') },
        { icon: 'clock', label: t('学习时长'), value: study.value, unit: study.unit, sub: t('累计投入') },
      ] : [];
      return h('div', { className: 'oma-container' }, head,
        error ? h(Notice, { kind: 'error', icon: 'alert', title: t('档案刷新失败') }, error) : null,
        isEmpty
          ? h(EmptyState, {
              icon: 'chart', title: t('学习档案还在等待第一笔记录'),
              text: t('完成课堂测验、请 AI 做一次学情评估，或者在学情评估页留下课程反馈后，这里就会留下你的学习轨迹。'),
            },
              h(Btn, { variant: 'primary', icon: 'bookOpen', onClick: onGoLibrary }, t('去课程库')),
              h(Btn, { variant: 'ghost', icon: 'sparkles', onClick: onGoWorkshop }, t('去课程工坊'))
            )
          : h(React.Fragment, null,
              statCards.length ? h('div', { className: 'oma-stats', 'aria-label': t('学习统计') }, statCards.map(function (card) { return h(StatCard, { key: card.label, icon: card.icon, label: card.label, value: card.value, unit: card.unit, sub: card.sub }); })) : null,
              h('section', { className: 'oma-archive-section' },
                h('div', { className: 'oma-section-head' }, h('h2', { className: 'oma-section-title' }, t('最新评估报告'), h('span', { className: 'oma-count' }, evaluations.length))),
                evaluations.length
                  ? h('div', { className: 'oma-eval-cards' },
                      evaluations.map(function (ev) {
                        const level = levelKey(ev.level);
                        const courseTitle = titleOf(ev.courseId, ev.courseTitle);
                        return h('button', {
                          key: ev.id || ev.courseId, type: 'button', className: 'oma-eval-card',
                          'aria-label': t('查看《{title}》的评估报告：{score} 分，{level}', { title: courseTitle, score: Math.round(Number(ev.overallScore) || 0), level: t(EVAL_LEVEL[level]) }),
                          onClick: function () { onOpenEvaluation(ev); },
                        },
                          h('span', { className: 'oma-eval-card-score oma-level-' + level }, h('strong', null, Math.round(Number(ev.overallScore) || 0)), h('span', null, '/ 100')),
                          h('span', { className: 'oma-eval-card-main' },
                            h('span', { className: 'oma-eval-card-top' },
                              h('strong', { className: 'oma-eval-card-title' }, courseTitle),
                              h('span', { className: 'oma-level-chip oma-level-' + level }, t(EVAL_LEVEL[level])),
                              ev.mode === 'local' ? h('span', { className: 'oma-badge oma-badge-warn' }, t('本地评估')) : null
                            ),
                            h('span', { className: 'oma-eval-card-summary' }, ev.summary || ''),
                            h('span', { className: 'oma-eval-card-foot' },
                              h('span', null, fmtShortDate(ev.createdAt, true)),
                              h('span', { className: 'oma-linklike' }, t('查看完整报告'), h(Icon, { name: 'arrowRight', size: 13 }))
                            )
                          )
                        );
                      })
                    )
                  : h('p', { className: 'oma-empty-inline' }, h(Icon, { name: 'info', size: 15 }), t('还没有评估报告。在课堂中点击“AI 学情评估”，就能得到第一份学习报告。'))
              ),
              h('section', { className: 'oma-archive-section' },
                h('div', { className: 'oma-section-head' }, h('h2', { className: 'oma-section-title' }, t('最近答题记录'), h('span', { className: 'oma-count' }, attempts.length)), h('span', { className: 'oma-section-note' }, t('最多展示最近 50 条'))),
                attempts.length
                  ? h('div', { className: 'oma-attempts' }, attempts.map(function (a, i) { return h(AttemptRow, { key: a.id || i, attempt: a, courseTitle: titleOf(a.courseId, a.courseTitle), sceneTitle: a.sceneTitle || '' }); }))
                  : h('p', { className: 'oma-empty-inline' }, h(Icon, { name: 'info', size: 15 }), t('还没有答题记录。完成课堂里的测验后，这里会保存每一次作答与反馈。'))
              ),
              h('section', { className: 'oma-archive-section' },
                h('div', { className: 'oma-section-head' }, h('h2', { className: 'oma-section-title' }, t('全部反馈'), h('span', { className: 'oma-count' }, feedbackList.length))),
                feedbackList.length
                  ? h('div', { className: 'oma-feedback-grid' },
                      feedbackList.map(function (f, i) {
                        const diff = f.difficulty ? t(DIFFICULTY_LABEL[f.difficulty] || f.difficulty) : '';
                        return h('article', { key: (f.courseId || 'fb') + '-' + i, className: 'oma-panel oma-feedback-card' },
                          h('div', { className: 'oma-feedback-head' }, h('strong', null, titleOf(f.courseId, f.courseTitle)), h(Stars, { value: f.rating, size: 14 })),
                          h('div', { className: 'oma-feedback-meta' },
                            diff ? h('span', { className: 'oma-badge' }, t('难度：{d}', { d: diff })) : null,
                            h('span', { className: 'oma-feedback-date' }, fmtShortDate(f.updatedAt, true))
                          ),
                          h('p', { className: 'oma-feedback-text' }, f.comment ? f.comment : t('（未填写评论）'))
                        );
                      })
                    )
                  : h('p', { className: 'oma-empty-inline' }, h(Icon, { name: 'info', size: 15 }), t('还没有课程反馈。在学情评估页底部，可以为学过的课程留下你的真实感受。'))
              )
            )
      );
    }

    // ---------------------------------------------------------------------------
    // Feedback form (course feedback inside the evaluation view)
    // ---------------------------------------------------------------------------
    function FeedbackForm(props) {
      const initial = props.initial || null;
      const [rating, setRating] = useState(initial && initial.rating ? Number(initial.rating) : 0);
      const [difficulty, setDifficulty] = useState(initial && initial.difficulty ? initial.difficulty : null);
      const [comment, setComment] = useState(initial && initial.comment ? initial.comment : '');
      const [saved, setSaved] = useState(initial);
      const [hover, setHover] = useState(0);
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      const [okMsg, setOkMsg] = useState('');
      const diffOptions = [['too_easy', t('偏简单')], ['just_right', t('刚好')], ['too_hard', t('偏难')]];
      const words = ['', '很不满意', '不太满意', '一般', '满意', '非常满意'];
      async function submit(e) {
        e.preventDefault();
        if (busy) return;
        if (!rating || rating < 1) { setError(t('请先点击星星，为这门课打个分。')); return; }
        setBusy(true); setError(''); setOkMsg('');
        try {
          const params = { courseId: props.courseId, rating: rating, comment: comment.trim() };
          if (difficulty) params.difficulty = difficulty;
          const res = await rpc('submit_feedback', params);
          const fb = res && res.feedback ? res.feedback : { courseId: props.courseId, rating: rating, difficulty: difficulty, comment: comment.trim(), updatedAt: new Date().toISOString() };
          setSaved(fb);
          if (fb.rating) setRating(Number(fb.rating));
          if (fb.comment != null) setComment(fb.comment);
          if (fb.difficulty !== undefined) setDifficulty(fb.difficulty || null);
          setOkMsg(t('反馈已保存，谢谢你的认真建议。'));
          if (props.onSaved) props.onSaved(fb);
          if (props.notify) props.notify('success', t('反馈已保存，谢谢你的认真建议。'));
        } catch (err) {
          setError((err && err.message) || t('提交失败，请稍后重试。'));
        } finally {
          setBusy(false);
        }
      }
      return h('form', { className: 'oma-panel oma-feedback-form', onSubmit: submit, 'aria-busy': busy },
        h('div', { className: 'oma-feedback-form-head' },
          h('div', null,
            h('h2', { className: 'oma-feedback-form-title' }, t('这门课，你学得怎么样？')),
            h('p', { className: 'oma-feedback-form-sub' }, t('你的反馈会帮助改进课程与教学，也会保存在学习档案中。'))
          ),
          saved ? h('span', { className: 'oma-fb-saved' }, h(Icon, { name: 'checkCircle', size: 14 }), t('已于 {when} 提交', { when: fmtShortDate(saved.updatedAt, true) })) : null
        ),
        h('div', { className: 'oma-fb-row' },
          h('div', { className: 'oma-fb-field' },
            h('span', { className: 'oma-fb-label' }, t('课程评分（1–5 星）'), h('span', { className: 'oma-required' }, t('必填'))),
            h('div', { className: 'oma-fb-rating-row' },
              h('div', { className: 'oma-stars-input', role: 'group', 'aria-label': t('课程评分（1–5 星）') },
                [1, 2, 3, 4, 5].map(function (n) {
                  const active = n <= (hover || rating);
                  return h('button', {
                    key: n, type: 'button', disabled: busy,
                    className: cx('oma-star-btn', active && 'oma-star-btn-on'),
                    'aria-label': t('{n} 星', { n: n }), 'aria-pressed': rating === n,
                    onClick: function () { setRating(n); setError(''); setOkMsg(''); },
                    onMouseEnter: function () { setHover(n); }, onMouseLeave: function () { setHover(0); },
                    onFocus: function () { setHover(n); }, onBlur: function () { setHover(0); },
                  }, h(Icon, { name: 'star', size: 25, fill: active ? 'currentColor' : 'none', strokeWidth: 1.6 }));
                })
              ),
              h('span', { className: 'oma-fb-rating-text' }, rating ? t('{n} 星', { n: rating }) + ' · ' + words[rating] : t('点击星星评分')),
              saved ? h(Btn, { variant: 'plain', size: 'sm', icon: 'edit', onClick: function () { setRating(0); setSaved(null); setOkMsg(''); setError(''); } }, t('重新评分')) : null
            )
          ),
          h('div', { className: 'oma-fb-field' },
            h('span', { className: 'oma-fb-label' }, t('课程难度感受'), h('span', { className: 'oma-fb-optional' }, t('选填'))),
            h('div', { className: 'oma-fb-diffs', role: 'group', 'aria-label': t('课程难度感受') },
              diffOptions.map(function (opt) {
                const on = difficulty === opt[0];
                return h('button', {
                  key: opt[0], type: 'button', disabled: busy,
                  className: cx('oma-choice', on && 'oma-choice-active'), 'aria-pressed': on,
                  onClick: function () { setDifficulty(on ? null : opt[0]); setOkMsg(''); },
                }, opt[1]);
              })
            )
          )
        ),
        h('div', { className: 'oma-fb-field' },
          h('label', { className: 'oma-fb-label', htmlFor: 'oma-fb-comment-' + props.courseId }, t('想对课程说的话（选填）')),
          h('textarea', {
            id: 'oma-fb-comment-' + props.courseId, className: 'oma-input oma-textarea', rows: 3,
            value: comment, placeholder: t('哪一幕让你印象最深？哪里还可以更好？'), disabled: busy,
            onChange: function (e) { setComment(e.target.value); if (okMsg) setOkMsg(''); },
          })
        ),
        error ? h('div', { className: 'oma-inline-error oma-fb-msg', role: 'alert' }, h(Icon, { name: 'alert', size: 14 }), h('span', null, error)) : null,
        okMsg ? h('div', { className: 'oma-fb-ok', role: 'status' }, h(Icon, { name: 'checkCircle', size: 15 }), h('span', null, okMsg)) : null,
        h('div', { className: 'oma-fb-foot' },
          h('span', { className: 'oma-fb-hint' }, h(Icon, { name: 'info', size: 14 }), t('每门课程保留最新一份反馈，可随时更新。')),
          h(Btn, { variant: 'primary', icon: busy ? undefined : 'send', type: 'submit', disabled: busy }, busy ? t('正在提交…') : saved ? t('更新反馈') : t('提交反馈'))
        )
      );
    }

    // ---------------------------------------------------------------------------
    // Evaluation view (AI learning review + course feedback)
    // ---------------------------------------------------------------------------
    function EvalLoading() {
      return h('div', { className: 'oma-panel oma-eval-loading', role: 'status', 'aria-busy': true, 'aria-live': 'polite' },
        h('div', { className: 'oma-eval-loading-orb' }, h(Spinner, { size: 28 }), h(Icon, { name: 'sparkles', size: 20 })),
        h('h2', { className: 'oma-eval-loading-title' }, t('AI 正在回顾你的学习轨迹…')),
        h('p', { className: 'oma-eval-loading-text' }, t('正在综合课程完成度、测验表现与知识点掌握情况，为你生成个性化评估与下一步建议。这通常需要几秒到半分钟。')),
        h('div', { className: 'oma-skeleton-lines', 'aria-hidden': true }, h('span', null), h('span', null), h('span', null))
      );
    }

    function EvalReport(props) {
      const ev = props.evaluation || {};
      const course = props.course;
      const teacher = course.teacher || {};
      const score = clamp(Math.round(Number(ev.overallScore) || 0), 0, 100);
      const level = levelKey(ev.level);
      const levelLabel = t(EVAL_LEVEL[level]);
      const tone = 'oma-level-' + level;
      const evidence = ev.evidence || {};
      const R = 52;
      const C = 2 * Math.PI * R;
      const criteria = arr(ev.criteria);
      const strengths = arr(ev.strengths);
      const gaps = arr(ev.gaps);
      const nextSteps = arr(ev.nextSteps);
      const mastery = arr(evidence.mastery);
      const rec = props.recommendedLesson;
      const recNo = props.recommendedNo;
      const evidenceCells = [
        [t('课程完成度'), Math.round(Number(evidence.completionPercent) || 0) + '%'],
        [t('完成课时'), (Number(evidence.lessonsCompleted) || 0) + ' / ' + (Number(evidence.lessonCount) || arr(course.lessons).length)],
        [t('测验次数'), String(Number(evidence.attemptCount) || 0)],
        [t('平均测验分'), evidence.averageScore == null ? '—' : String(Math.round(Number(evidence.averageScore) || 0))],
      ];
      return h(React.Fragment, null,
        ev.warning ? h(Notice, { kind: 'warn', icon: 'info', title: ev.mode === 'local' ? t('本次为本地统计评估') : t('评估提示') }, ev.warning) : null,
        h('section', { className: 'oma-panel oma-report-hero' },
          h('div', { className: cx('oma-ring', tone), role: 'img', 'aria-label': t('综合得分 {score} 分（满分 100），等级：{level}', { score: score, level: levelLabel }) },
            h('svg', { viewBox: '0 0 120 120', width: 132, height: 132, 'aria-hidden': true, focusable: 'false' },
              h('circle', { cx: 60, cy: 60, r: R, fill: 'none', className: 'oma-ring-track', strokeWidth: 9 }),
              h('circle', { cx: 60, cy: 60, r: R, fill: 'none', className: 'oma-ring-fill', strokeWidth: 9, strokeLinecap: 'round', strokeDasharray: C, strokeDashoffset: C * (1 - score / 100), transform: 'rotate(-90 60 60)' })
            ),
            h('div', { className: 'oma-ring-text' }, h('strong', null, score), h('span', null, '/ 100'))
          ),
          h('div', { className: 'oma-report-hero-main' },
            h('div', { className: 'oma-report-tags' },
              h('span', { className: 'oma-level-chip ' + tone }, levelLabel),
              h('span', { className: 'oma-badge' }, ev.mode === 'local' ? t('本地评估') : t('AI 评估')),
              ev.model ? h('span', { className: 'oma-badge', title: [ev.provider, ev.model].filter(Boolean).join(' / ') }, ev.model) : null,
              h('span', { className: 'oma-report-date' }, fmtShortDate(ev.createdAt, true))
            ),
            h('p', { className: 'oma-report-summary' }, ev.summary || t('本次评估暂无总结。')),
            h('div', { className: 'oma-evidence' },
              evidenceCells.map(function (cell, i) {
                return h('div', { key: i, className: 'oma-evidence-cell' }, h('span', null, cell[0]), h('strong', null, cell[1]));
              })
            )
          )
        ),
        h('section', { className: 'oma-panel oma-report-section' },
          h('h2', { className: 'oma-report-h2' }, h(Icon, { name: 'chart', size: 17 }), t('维度表现')),
          criteria.length
            ? h('div', { className: 'oma-criteria' }, criteria.map(function (c, i) {
                const max = Number(c.maxScore) || 100;
                const pct = clamp(Math.round(((Number(c.score) || 0) / max) * 100), 0, 100);
                return h('div', { key: c.id || i, className: 'oma-criterion' },
                  h('div', { className: 'oma-criterion-head' },
                    h('span', { className: 'oma-criterion-name' }, c.name || t('维度 {n}', { n: i + 1 })),
                    h('span', { className: 'oma-criterion-score' }, fmtNum(c.score) + ' / ' + fmtNum(c.maxScore))
                  ),
                  h(ProgressBar, { value: pct, height: 8, label: (c.name || t('维度得分')) + ' ' + pct + '%' }),
                  c.comment ? h('p', { className: 'oma-criterion-comment' }, c.comment) : null
                );
              }))
            : h('p', { className: 'oma-muted' }, t('本次评估没有分项数据。'))
        ),
        h('div', { className: 'oma-eval-two' },
          h('section', { className: 'oma-panel oma-report-section' },
            h('h2', { className: 'oma-report-h2' }, h(Icon, { name: 'award', size: 17 }), t('优势亮点')),
            strengths.length
              ? h('ul', { className: 'oma-check-list oma-check-list-ok' }, strengths.map(function (s, i) { return h('li', { key: i }, h(Icon, { name: 'checkCircle', size: 16 }), h('span', null, s)); }))
              : h('p', { className: 'oma-muted' }, t('继续学习，亮点会越来越多。'))
          ),
          h('section', { className: 'oma-panel oma-report-section' },
            h('h2', { className: 'oma-report-h2' }, h(Icon, { name: 'compass', size: 17 }), t('下一步学习建议')),
            nextSteps.length
              ? h('ol', { className: 'oma-check-list oma-step-list' }, nextSteps.map(function (s, i) { return h('li', { key: i }, h('span', { className: 'oma-step-num' }, i + 1), h('span', null, s)); }))
              : h('p', { className: 'oma-muted' }, t('暂无额外建议，按课堂节奏继续前进。'))
          )
        ),
        gaps.length ? h('section', { className: 'oma-panel oma-report-section' },
          h('h2', { className: 'oma-report-h2' }, h(Icon, { name: 'target', size: 17 }), t('需要补强的知识点')),
          h('div', { className: 'oma-gaps' }, gaps.map(function (g, i) {
            return h('article', { key: i, className: 'oma-gap' },
              h('h3', null, h(Icon, { name: 'alert', size: 15 }), g.knowledgePoint || t('知识点')),
              g.evidence ? h('p', null, h('strong', null, t('依据')), ' ', g.evidence) : null,
              g.suggestion ? h('p', null, h('strong', null, t('建议')), ' ', g.suggestion) : null
            );
          }))
        ) : null,
        mastery.length ? h('section', { className: 'oma-panel oma-report-section' },
          h('h2', { className: 'oma-report-h2' }, h(Icon, { name: 'target', size: 17 }), t('知识点掌握')),
          h('div', { className: 'oma-mastery' }, mastery.map(function (m, i) {
            const pct = clamp(Math.round(Number(m.bestPercent) || 0), 0, 100);
            return h('div', { key: i, className: 'oma-mastery-row' },
              h('div', { className: 'oma-mastery-head' }, h('span', null, m.knowledgePoint || t('知识点')), h('span', { className: 'oma-muted' }, t('{a} 次作答 · 最佳 {b}%', { a: m.attempts == null ? 0 : m.attempts, b: pct }))),
              h(ProgressBar, { value: pct, label: (m.knowledgePoint || t('知识点掌握')) + ' ' + pct + '%' })
            );
          }))
        ) : null,
        (ev.teacherNote || teacher.name) ? h('section', { className: 'oma-panel oma-teacher-note' },
          h(Avatar, { name: teacher.name || t('老师'), size: 40, tone: 'brand' }),
          h('div', { className: 'oma-teacher-note-body' },
            h('div', { className: 'oma-teacher-note-head' }, h('strong', null, teacher.name || t('老师')), h('span', { className: 'oma-badge' }, t('教师寄语'))),
            h('p', null, ev.teacherNote || teacher.greeting || t('保持好奇，继续前行。'))
          )
        ) : null,
        h('section', { className: 'oma-panel oma-recommend' },
          h('div', { className: 'oma-recommend-main' },
            h('span', { className: 'oma-eyebrow oma-eyebrow-plain' }, t('下一步')),
            rec ? h('h3', null, t('建议回看：{title}', { title: rec.title })) : h('h3', null, t('按自己的节奏继续学习')),
            rec ? h('p', null, rec.summary || t('回看这一课，把还没掌握的知识点补牢，再继续挑战新的内容。')) : h('p', null, t('回到课堂，继续完成下一幕场景，新的评估会随时更新。'))
          ),
          rec
            ? h(Btn, { variant: 'primary', icon: 'arrowRight', onClick: function () { props.onJumpLesson(rec.id); } }, t('前往第 {n} 课', { n: recNo }))
            : h(Btn, { variant: 'primary', icon: 'arrowLeft', onClick: props.onBack }, t('返回课堂继续学习'))
        )
      );
    }

    function EvaluationView(props) {
      const { session, evalState, onBack, onRegenerate, onJumpLesson, onFeedbackSaved } = props;
      const course = session.course;
      const mine = !!(evalState && evalState.courseId === course.id);
      const evaluation = mine ? evalState.report : (session.lastEvaluation || null);
      const loading = !!(mine && evalState.loading);
      const error = mine ? (evalState.error || '') : '';
      const lessons = arr(course.lessons).slice().sort(function (a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); });
      const recId = evaluation && evaluation.recommendedLessonId;
      const recIndex = recId ? lessons.findIndex(function (l) { return l.id === recId; }) : -1;
      const rec = recIndex >= 0 ? lessons[recIndex] : null;
      return h(React.Fragment, null,
        h('header', { className: 'oma-class-head oma-eval-head' },
          h(Btn, { variant: 'ghost', size: 'sm', icon: 'arrowLeft', onClick: onBack, className: 'oma-class-back' }, t('返回课堂')),
          h('div', { className: 'oma-class-title oma-eval-heading' },
            h('span', { className: 'oma-class-eyebrow' }, t('AI 学情评估')),
            h('h1', { className: 'oma-class-course-title', title: course.title }, course.title || t('未命名课程'))
          ),
          h('div', { className: 'oma-class-head-actions' },
            h(Btn, { variant: 'primary', size: 'sm', icon: 'refresh', onClick: onRegenerate, disabled: loading, className: cx(loading && 'oma-is-busy') }, loading ? t('正在生成…') : evaluation ? t('重新生成评估') : t('生成评估'))
          )
        ),
        h('div', { className: 'oma-scroll oma-eval-scroll' },
          h('div', { className: 'oma-container oma-eval-container', 'aria-busy': !!loading },
            (evaluation && !loading && session.evaluationStale) ? h(Notice, { kind: 'warn', icon: 'alert', title: t('这份报告尚未纳入最新学习记录') }, t('生成报告后又有新的测验、完成场景或课程反馈。下方仍是上一次的结论，请点击“重新生成评估”更新。')) : null,
            (loading && evaluation) ? h('div', { className: 'oma-eval-regen', role: 'status' }, h(Spinner, { size: 14 }), h('span', null, t('正在重新生成评估，已先展示上一次的报告…'))) : null,
            (error && evaluation) ? h(Notice, { kind: 'error', icon: 'alert', title: t('重新生成失败，已保留上一次报告') }, error) : null,
            (!evaluation && error && !loading) ? h('div', { className: 'oma-panel oma-error-panel' },
              h('span', { className: 'oma-error-icon' }, h(Icon, { name: 'alert', size: 26 })),
              h('h3', null, t('评估没有生成成功')),
              h('p', null, error),
              h('div', { className: 'oma-error-actions' },
                h(Btn, { variant: 'primary', icon: 'refresh', onClick: onRegenerate, disabled: loading }, t('重试生成')),
                h(Btn, { variant: 'ghost', icon: 'arrowLeft', onClick: onBack }, t('返回课堂'))
              )
            ) : null,
            (!evaluation && loading) ? h(EvalLoading, null) : null,
            evaluation ? h(EvalReport, { evaluation: evaluation, course: course, recommendedLesson: rec, recommendedNo: recIndex >= 0 ? recIndex + 1 : 0, onJumpLesson: onJumpLesson, onBack: onBack }) : null,
            h(FeedbackForm, { key: course.id, courseId: course.id, initial: session.feedback || null, onSaved: onFeedbackSaved, notify: props.notify })
          )
        )
      );
    }

    // ---------------------------------------------------------------------------
    // Scene views (slide / quiz / discussion / experiment / project)
    // ---------------------------------------------------------------------------
    function SceneTop(props) {
      const scene = props.scene || {};
      const total = props.totalScenes || 0;
      return h('div', { className: 'oma-scene-top' },
        h('span', { className: 'oma-type-badge oma-type-' + props.type }, h(Icon, { name: TYPE_ICON[props.type] || 'circle', size: 14 }), t(TYPE_LABEL[props.type] || props.type)),
        h('span', { className: 'oma-lesson-tag' }, t('第 {n} 课', { n: (scene.lessonIndex || 0) + 1 }), ' · ', scene.lessonTitle || ''),
        h('span', { className: 'oma-scene-pos' }, t('第 {a} / {b} 幕', { a: (scene.sceneOrder == null ? 0 : scene.sceneOrder) + 1, b: total }))
      );
    }

    function SlideView(props) {
      const scene = props.scene || {};
      const course = props.course || {};
      const teacher = course.teacher || {};
      const narration = typeof scene.narration === 'string' ? scene.narration : '';
      const synth = (typeof window !== 'undefined' && window.speechSynthesis) ? window.speechSynthesis : null;
      const canSpeak = !!synth && typeof window.SpeechSynthesisUtterance !== 'undefined' && narration.trim().length > 0;
      const [speaking, setSpeaking] = useState(false);
      useEffect(function () {
        return function () {
          if (synth) { try { synth.cancel(); } catch (e) { /* ignore */ } }
        };
      }, [synth, scene.id]);
      function stopSpeaking() {
        if (synth) { try { synth.cancel(); } catch (e) { /* ignore */ } }
        setSpeaking(false);
      }
      function toggleSpeak() {
        if (!canSpeak) return;
        if (speaking) { stopSpeaking(); return; }
        try {
          synth.cancel();
          const utter = new window.SpeechSynthesisUtterance(narration);
          utter.lang = course.language === 'en' ? 'en-US' : 'zh-CN';
          utter.rate = 1; utter.pitch = 1;
          utter.onend = function () { setSpeaking(false); };
          utter.onerror = function () { setSpeaking(false); };
          synth.speak(utter);
          setSpeaking(true);
        } catch (e) {
          setSpeaking(false);
        }
      }
      const bullets = arr(scene.bullets);
      const board = scene.board;
      const boardPoints = board ? arr(board.points) : [];
      const avatarText = (typeof teacher.avatar === 'string' && teacher.avatar.trim() && Array.from(teacher.avatar.trim()).length <= 4) ? teacher.avatar.trim() : '';
      return h('article', { className: 'oma-stage-panel oma-slide' },
        h(SceneTop, { type: 'slide', scene: scene, totalScenes: props.totalScenes }),
        scene.eyebrow ? h('p', { className: 'oma-slide-eyebrow' }, scene.eyebrow) : null,
        h('h2', { className: 'oma-slide-title' }, scene.title || t('未命名幻灯片')),
        bullets.length ? h('ul', { className: 'oma-bullets' }, bullets.map(function (b, i) {
          return h('li', { key: i }, h('span', { className: 'oma-bullet-no' }, pad2(i + 1)), h('p', null, b));
        })) : null,
        h('section', { className: 'oma-teacher-card', 'aria-label': t('老师讲解') },
          h('div', { className: 'oma-teacher-head' },
            h('span', { className: 'oma-teacher-avatar', 'aria-hidden': true }, avatarText || initialOf(teacher.name || t('老师'))),
            h('div', { className: 'oma-teacher-id' },
              h('strong', null, teacher.name || t('AI 老师')),
              h('span', null, [teacher.title, teacher.style].filter(Boolean).join(' · ') || t('主讲老师'))
            ),
            canSpeak ? h(Btn, {
              variant: 'ghost', size: 'sm', icon: speaking ? 'volumeX' : 'volume',
              'aria-pressed': speaking, onClick: toggleSpeak, className: cx('oma-speak-btn', speaking && 'oma-speak-on'),
            }, speaking ? t('停止朗读') : t('朗读讲解')) : null
          ),
          narration ? h('p', { className: 'oma-teacher-say' }, narration) : h('p', { className: 'oma-teacher-say oma-muted' }, t('这一幕没有老师讲解。'))
        ),
        (board && (board.title || boardPoints.length)) ? h('section', { className: 'oma-board', 'aria-label': t('白板') },
          h('div', { className: 'oma-board-head' },
            h('span', { className: 'oma-board-label' }, h(Icon, { name: 'edit', size: 14 }), t('白板')),
            board.title ? h('h3', { className: 'oma-board-title' }, board.title) : null
          ),
          boardPoints.length ? h('ul', { className: 'oma-board-points' }, boardPoints.map(function (p, i) {
            return h('li', { key: i }, h('span', { className: 'oma-board-dash', 'aria-hidden': true }, '—'), h('p', null, p));
          })) : null
        ) : null
      );
    }

    function QuizResult(props) {
      const attempt = props.attempt || {};
      const scene = props.scene || {};
      const pct = attemptPercent(attempt);
      const correct = attempt.correct;
      const tone = correct === true ? 'ok' : correct === false ? 'bad' : 'neutral';
      const title = correct === true ? t('回答正确，做得漂亮！') : correct === false ? t('还差一点，看看反馈再试一次。') : t('已收到你的回答');
      const response = attempt.response || {};
      const selectedIds = arr(response.selectedOptionIds);
      const answerText = response.text ? String(response.text) : '';
      const criteria = arr(attempt.criteria);
      const gaps = arr(attempt.knowledgeGaps);
      return h('section', { className: 'oma-result oma-result-' + tone, 'aria-live': 'polite' },
        h('div', { className: 'oma-result-head' },
          h('div', { className: 'oma-result-score' },
            h('strong', null, fmtScore(attempt.score)), h('span', null, '/ ' + fmtScore(attempt.maxScore)), h('em', null, pct + '%')
          ),
          h('div', { className: 'oma-result-titlewrap' },
            h('div', { className: 'oma-result-badge' }, h(Icon, { name: correct === true ? 'checkCircle' : correct === false ? 'circle' : 'info', size: 17 }), t(title)),
            h('div', { className: 'oma-result-sub' },
              h('span', null, t('本幕最佳 {p}%', { p: props.best })),
              h('span', null, t('已作答 {n} 次', { n: props.count })),
              h('span', null, t('评分方式：{m}', { m: t(GRADED_LABEL[attempt.gradedBy] || attempt.gradedBy || '—') }))
            )
          )
        ),
        (answerText || selectedIds.length) ? h('div', { className: 'oma-result-answer' },
          h('span', { className: 'oma-kv-label' }, t('你的作答')),
          h('p', null, selectedIds.length ? t('已选：{v}', { v: selectedIds.join('、') }) : answerText)
        ) : null,
        attempt.warning ? h('p', { className: 'oma-warn-text' }, h(Icon, { name: 'info', size: 14 }), h('span', null, attempt.warning)) : null,
        attempt.feedback ? h('div', { className: 'oma-result-block' }, h('h3', null, t('反馈')), h('p', null, attempt.feedback)) : null,
        criteria.length ? h('div', { className: 'oma-result-block' },
          h('h3', null, t('评分要点')),
          h('ul', { className: 'oma-criteria-list' }, criteria.map(function (c, i) {
            return h('li', { key: i, className: c.met ? 'oma-criteria-met' : 'oma-criteria-miss' },
              h(Icon, { name: c.met ? 'checkCircle' : 'circle', size: 15 }),
              h('div', null, h('strong', null, c.criterion || ''), c.note ? h('span', null, c.note) : null)
            );
          }))
        ) : null,
        gaps.length ? h('div', { className: 'oma-result-gaps' },
          h('span', { className: 'oma-kv-label' }, t('需要巩固')),
          h('div', { className: 'oma-chip-row' }, gaps.map(function (g, i) { return h('span', { key: i, className: 'oma-badge oma-badge-warn' }, g); }))
        ) : null,
        scene.explanation ? h('div', { className: 'oma-result-explain' },
          h('h3', null, h(Icon, { name: 'bulb', size: 15 }), t('解析')), h('p', null, scene.explanation)
        ) : null,
        scene.referenceAnswer ? h('div', { className: 'oma-result-ref' },
          h('span', { className: 'oma-kv-label' }, t('参考答案（仅供复习参考）')), h('p', null, scene.referenceAnswer)
        ) : null,
        h('div', { className: 'oma-result-actions' },
          h(Btn, { variant: 'primary', icon: 'refresh', onClick: props.onRetry }, t('再试一次')),
          h('span', { className: 'oma-result-note' }, t('重试会生成新的作答记录，不影响已保存的最佳分。'))
        )
      );
    }

    function QuizView(props) {
      const scene = props.scene || {};
      const qtype = scene.questionType === 'multiple' ? 'multiple' : scene.questionType === 'short' ? 'short' : 'single';
      const options = arr(scene.options);
      const maxPoints = Number(scene.points) || 10;
      const sceneAttempts = useMemo(function () {
        return arr(props.attempts).filter(function (a) { return a && a.sceneId === scene.id; }).slice().sort(function (a, b) { return new Date(b.createdAt || 0) - new Date(a.createdAt || 0); });
      }, [props.attempts, scene.id]);
      const [result, setResult] = useState(function () { return sceneAttempts[0] ? cleanAttempt(sceneAttempts[0]) : null; });
      const [selected, setSelected] = useState([]);
      const [text, setText] = useState('');
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      const [bestRaw, setBestRaw] = useState(null);
      const busyRef = useRef(false);
      const mountedRef = useRef(true);
      useEffect(function () { mountedRef.current = true; return function () { mountedRef.current = false; }; }, []);
      const allAttempts = useMemo(function () {
        const list = sceneAttempts.slice();
        if (result && !list.some(function (a) { return a.id === result.id; })) list.unshift(result);
        return list;
      }, [sceneAttempts, result]);
      let bestPct = 0;
      allAttempts.forEach(function (a) { bestPct = Math.max(bestPct, attemptPercent(a)); });
      // Host contract: submit_quiz returns bestScore as a 0–100 integer percentage.
      if (typeof bestRaw === 'number' && isFinite(bestRaw)) {
        bestPct = Math.max(bestPct, Math.round(clamp(bestRaw, 0, 100)));
      }
      const ready = qtype === 'short' ? text.trim().length > 0 : selected.length > 0;
      function toggleOption(id) {
        if (busyRef.current) return;
        setError('');
        if (qtype === 'single') setSelected([id]);
        else setSelected(function (prev) { return prev.includes(id) ? prev.filter(function (x) { return x !== id; }) : prev.concat([id]); });
      }
      async function submit(e) {
        if (e && e.preventDefault) e.preventDefault();
        if (busyRef.current || !ready) return;
        busyRef.current = true; setBusy(true); setError('');
        try {
          const params = { courseId: props.courseId, sceneId: scene.id };
          if (qtype === 'short') params.text = text.trim();
          else params.selectedOptionIds = selected.slice();
          const res = await rpc('submit_quiz', params);
          if (!res || !res.attempt) throw new RpcError('BAD_RESPONSE', t('提交成功但未返回评分结果，请再试一次。'));
          if (mountedRef.current) {
            setResult(cleanAttempt(res.attempt));
            if (typeof res.bestScore === 'number') setBestRaw(res.bestScore);
          }
          if (props.onAttempt) props.onAttempt(res);
        } catch (err) {
          if (mountedRef.current) setError((err && err.message) || t('提交失败，请稍后重试。'));
        } finally {
          busyRef.current = false;
          if (mountedRef.current) setBusy(false);
        }
      }
      function retry() { setResult(null); setSelected([]); setText(''); setError(''); }
      const bestLabel = t('本幕最佳 {p}%', { p: bestPct });
      return h('article', { className: 'oma-stage-panel oma-quiz' },
        h(SceneTop, { type: 'quiz', scene: scene, totalScenes: props.totalScenes }),
        h('div', { className: 'oma-quiz-badges' },
          h('span', { className: 'oma-badge oma-badge-brand' }, t(QTYPE_LABEL[qtype] || qtype)),
          scene.knowledgePoint ? h('span', { className: 'oma-badge' }, h(Icon, { name: 'target', size: 12 }), scene.knowledgePoint) : null,
          h('span', { className: 'oma-badge' }, t('满分 {n} 分', { n: maxPoints })),
          scene.difficulty ? h('span', { className: 'oma-badge' }, t('难度：{d}', { d: scene.difficulty })) : null,
          (allAttempts.length > 0 || bestRaw != null) ? h('span', { className: 'oma-badge oma-badge-success oma-quiz-best' }, h(Icon, { name: 'award', size: 12 }), bestLabel) : null
        ),
        h('h2', { className: 'oma-scene-title' }, scene.title || t('随堂测验')),
        (scene.prompt && scene.prompt !== scene.title) ? h('p', { className: 'oma-quiz-prompt' }, scene.prompt) : null,
        result
          ? h(QuizResult, { attempt: result, scene: scene, best: bestPct, count: allAttempts.length, onRetry: retry })
          : h('form', { className: 'oma-quiz-form', onSubmit: submit },
              qtype === 'short'
                ? h('div', { className: 'oma-field' },
                    h('label', { className: 'oma-label', htmlFor: 'oma-quiz-text-' + scene.id }, t('你的回答')),
                    h('textarea', {
                      id: 'oma-quiz-text-' + scene.id, className: 'oma-input oma-textarea', rows: 6, value: text,
                      placeholder: t('组织一下语言，写下你的理解与理由…'), disabled: busy,
                      onChange: function (e) { setText(e.target.value); if (error) setError(''); },
                    })
                  )
                : h('div', { className: 'oma-options', role: qtype === 'single' ? 'radiogroup' : 'group', 'aria-label': t('选项') },
                    options.map(function (opt, idx) {
                      const id = optionId(opt, idx);
                      const checked = selected.includes(id);
                      return h('label', { key: id, className: cx('oma-option', checked && 'oma-option-checked', busy && 'oma-option-disabled') },
                        h('input', {
                          type: qtype === 'single' ? 'radio' : 'checkbox', name: 'oma-quiz-' + scene.id, value: id,
                          checked: checked, disabled: busy, className: 'oma-option-input',
                          onChange: function () { toggleOption(id); },
                          'aria-label': id + '. ' + (opt && opt.text != null ? opt.text : ''),
                        }),
                        h('span', { className: 'oma-option-id', 'aria-hidden': true }, id),
                        h('span', { className: 'oma-option-text' }, (opt && opt.text != null ? opt.text : ''))
                      );
                    })
                  ),
              error ? h('div', { className: 'oma-inline-error', role: 'alert' }, h(Icon, { name: 'alert', size: 14 }), h('span', null, error)) : null,
              h('div', { className: 'oma-quiz-actions' },
                h('span', { className: 'oma-quiz-hint' }, busy ? t('正在批改你的作答…') : ready ? t('想清楚再提交，提交后可以查看反馈并重试。') : qtype === 'short' ? t('写下你的回答后即可提交。') : qtype === 'multiple' ? t('请至少选择一个选项。') : t('请选择一个选项。')),
                h(Btn, { variant: 'primary', icon: busy ? undefined : 'send', type: 'submit', disabled: busy || !ready }, busy ? t('提交中…') : t('提交答案'))
              )
            )
      );
    }

    function DiscussionView(props) {
      const { scene, onAskTutor, tutorLoading } = props;
      const [inviting, setInviting] = useState(null);
      const [message, setMessage] = useState('');
      const [error, setError] = useState('');
      const [invited, setInvited] = useState(null);
      const busy = !!tutorLoading || !!inviting;
      async function invite(role) {
        if (busy) return;
        setInviting(role); setMessage(''); setError(''); setInvited(role);
        let res = null;
        try { res = await onAskTutor(role); }
        catch (e) { res = { ok: false, error: (e && e.message) || t('邀请失败，请稍后重试。') }; }
        setInviting(null);
        if (res && res.ok) setMessage(role === 'teacher' ? t('已邀请 AI 老师点评，回复已显示在 AI 助教面板中。') : t('已邀请 AI 同学发言，回复已显示在 AI 助教面板中。'));
        else setError((res && res.error) || t('邀请没有成功，请稍后重试。'));
      }
      const openers = arr(scene.classmateOpeners);
      const tones = ['brand', 'success', 'warn', 'error', 'idle'];
      return h('article', { className: 'oma-stage-panel oma-discussion' },
        h(SceneTop, { type: 'discussion', scene: scene, totalScenes: props.totalScenes }),
        scene.knowledgePoint ? h('div', { className: 'oma-quiz-badges' }, h('span', { className: 'oma-badge' }, h(Icon, { name: 'target', size: 12 }), scene.knowledgePoint)) : null,
        h('h2', { className: 'oma-scene-title' }, scene.title || t('课堂讨论')),
        scene.context ? h('blockquote', { className: 'oma-discussion-context' },
          h('span', { className: 'oma-quote-label' }, t('情境')), h('p', null, scene.context)
        ) : null,
        scene.prompt ? h('p', { className: 'oma-discussion-prompt' }, scene.prompt) : null,
        scene.teacherPrompt ? h('div', { className: 'oma-discussion-guide' }, h(Icon, { name: 'compass', size: 15 }), h('p', null, scene.teacherPrompt)) : null,
        openers.length ? h('section', { className: 'oma-openers' },
          h('h3', { className: 'oma-subhead' }, h(Icon, { name: 'users', size: 15 }), t('同学们先说了什么')),
          h('div', { className: 'oma-openers-grid' }, openers.map(function (o, i) {
            return h('article', { key: i, className: 'oma-opener' },
              h('div', { className: 'oma-opener-head' },
                h(Avatar, { name: o.name || t('同学'), size: 30, tone: tones[i % tones.length] }),
                h('div', { className: 'oma-opener-id' }, h('strong', null, o.name || t('同学')), h('span', null, o.role || t('同学')))
              ),
              h('p', { className: 'oma-opener-text' }, o.text || '')
            );
          }))
        ) : null,
        h('div', { className: 'oma-discussion-actions' },
          h(Btn, { variant: 'soft', icon: 'sparkles', onClick: function () { invite('teacher'); }, disabled: busy }, inviting === 'teacher' ? t('正在邀请 AI 老师…') : t('邀请 AI 老师点评')),
          h(Btn, { variant: 'ghost', icon: 'users', onClick: function () { invite('classmate'); }, disabled: busy }, inviting === 'classmate' ? t('正在邀请 AI 同学…') : t('邀请 AI 同学发言'))
        ),
        message ? h('p', { className: 'oma-discussion-msg', role: 'status' }, h(Icon, { name: 'checkCircle', size: 14 }), h('span', null, message)) : null,
        error ? h('p', { className: 'oma-inline-error', role: 'alert' }, h(Icon, { name: 'alert', size: 14 }), h('span', null, error)) : null,
        h('p', { className: 'oma-discussion-hint' }, h(Icon, { name: 'bot', size: 14 }), h('span', null, t('AI 的回复会出现在 AI 助教面板中；你也可以在下方笔记里写下自己的观点。')))
      );
    }

    // Shared checklist persistence for experiment steps & project milestones.
    // Indexes are 0-based item positions in the scene, matching CourseProgress.checklists.
    function useChecklist(sceneId, progress, onProgress, notify) {
      const [pending, setPending] = useState(false);
      const [optimistic, setOptimistic] = useState(null);
      const [error, setError] = useState('');
      const pendingRef = useRef(false);
      const mountedRef = useRef(true);
      useEffect(function () { mountedRef.current = true; return function () { mountedRef.current = false; }; }, []);
      useEffect(function () { setOptimistic(null); setError(''); pendingRef.current = false; setPending(false); }, [sceneId]);
      const server = arr(progress && progress.checklists && progress.checklists[sceneId]).filter(function (n) { return typeof n === 'number'; });
      const checked = optimistic != null ? optimistic : server;
      const courseId = progress && progress.courseId;
      async function toggle(index) {
        if (pendingRef.current) return;
        const base = optimistic != null ? optimistic : arr(progress && progress.checklists && progress.checklists[sceneId]);
        const next = base.includes(index) ? base.filter(function (i) { return i !== index; }) : base.concat([index]).sort(function (a, b) { return a - b; });
        pendingRef.current = true; setPending(true); setOptimistic(next); setError('');
        try {
          const res = await rpc('set_scene_progress', { courseId: courseId, sceneId: sceneId, checklist: next });
          if (res && res.progress && onProgress) onProgress(res.progress);
          if (mountedRef.current) setOptimistic(null);
        } catch (e) {
          const msg = (e && e.message) || t('保存失败，请稍后重试。');
          if (mountedRef.current) { setOptimistic(null); setError(msg); }
          if (notify) notify('error', t('清单保存失败：{msg}', { msg: msg }));
        } finally {
          pendingRef.current = false;
          if (mountedRef.current) setPending(false);
        }
      }
      return { checked: checked, pending: pending, error: error, toggle: toggle };
    }

    function ExperimentView(props) {
      const { scene, progress, onProgress, notify, onAppendNote } = props;
      const steps = arr(scene.steps);
      const check = useChecklist(scene.id, progress, onProgress, notify);
      const [predict, setPredict] = useState('');
      const [savedPredict, setSavedPredict] = useState(false);
      const doneCount = steps.filter(function (_, i) { return check.checked.includes(i); }).length;
      function savePredict() {
        const v = predict.trim();
        if (!v || savedPredict) return;
        if (onAppendNote) onAppendNote(t('我的预测：{v}', { v: v }));
        setSavedPredict(true);
      }
      return h('article', { className: 'oma-stage-panel oma-experiment' },
        h(SceneTop, { type: 'experiment', scene: scene, totalScenes: props.totalScenes }),
        h('section', { className: 'oma-goal' },
          h('span', { className: 'oma-goal-icon' }, h(Icon, { name: 'target', size: 18 })),
          h('div', null, h('span', { className: 'oma-kv-label' }, t('实验目标')), h('p', { className: 'oma-goal-text' }, scene.goal || t('动手试一试，在过程中观察规律。')))
        ),
        scene.knowledgePoint ? h('div', { className: 'oma-quiz-badges' }, h('span', { className: 'oma-badge' }, h(Icon, { name: 'target', size: 12 }), scene.knowledgePoint)) : null,
        h('h2', { className: 'oma-scene-title' }, scene.title || t('互动实验')),
        h('section', { className: 'oma-predict' },
          h('label', { className: 'oma-subhead', htmlFor: 'oma-predict-' + scene.id }, h(Icon, { name: 'edit', size: 15 }), t('先预测一下')),
          h('p', { className: 'oma-predict-prompt' }, scene.predictPrompt || t('在动手之前，先写下你的预测。')),
          h('textarea', {
            id: 'oma-predict-' + scene.id, className: 'oma-input oma-textarea', rows: 2, value: predict, placeholder: t('我的预测是…'),
            onChange: function (e) { setPredict(e.target.value); if (savedPredict) setSavedPredict(false); },
          }),
          h('div', { className: 'oma-predict-foot' },
            h('span', { className: 'oma-field-hint' }, t('预测没有对错，写下你的真实想法。')),
            h(Btn, { variant: 'ghost', size: 'sm', icon: savedPredict ? 'check' : 'note', disabled: !predict.trim() || savedPredict, onClick: savePredict }, savedPredict ? t('已写入下方笔记') : t('存入笔记'))
          )
        ),
        h('section', { className: 'oma-steps' },
          h('div', { className: 'oma-steps-head' },
            h('h3', { className: 'oma-subhead' }, h(Icon, { name: 'flask', size: 15 }), t('实验步骤')),
            h('span', { className: 'oma-steps-count' }, t('已完成 {a} / {b} 步', { a: doneCount, b: steps.length }), check.pending ? h(Spinner, { size: 12 }) : null)
          ),
          steps.map(function (step, i) {
            const on = check.checked.includes(i);
            return h('label', { key: step.id || i, className: cx('oma-step', on && 'oma-step-done', check.pending && 'oma-step-pending') },
              h('input', {
                type: 'checkbox', className: 'oma-step-input', checked: on, disabled: check.pending,
                'aria-label': t('完成步骤 {n}：{title}', { n: i + 1, title: step.title || '' }),
                onChange: function () { check.toggle(i); },
              }),
              h('span', { className: 'oma-step-no', 'aria-hidden': true }, pad2(i + 1)),
              h('div', { className: 'oma-step-main' },
                h('strong', { className: 'oma-step-title' }, step.title || t('步骤 {n}', { n: i + 1 })),
                step.instruction ? h('p', { className: 'oma-step-text' }, step.instruction) : null,
                step.observation ? h('p', { className: 'oma-step-observe' }, h(Icon, { name: 'bulb', size: 14 }), h('span', null, h('strong', null, t('观察')), ' ', step.observation)) : null,
                on ? h('span', { className: 'oma-step-done-tag' }, h(Icon, { name: 'check', size: 12 }), t('已完成')) : null
              )
            );
          }),
          check.error ? h('p', { className: 'oma-inline-error', role: 'alert' }, h(Icon, { name: 'alert', size: 14 }), h('span', null, t('清单保存失败：{msg}，请重试。', { msg: check.error }))) : null
        ),
        scene.explainPrompt ? h('section', { className: 'oma-explain' },
          h('div', { className: 'oma-explain-head' }, h(Icon, { name: 'bulb', size: 16 }), t('解释一下')),
          h('p', null, scene.explainPrompt),
          h('p', { className: 'oma-explain-hint' }, t('把你的解释写在下方笔记里，用自己的话讲清楚，就是最好的检验。'))
        ) : null
      );
    }

    function ProjectView(props) {
      const { scene, progress, onProgress, notify } = props;
      const milestones = arr(scene.milestones);
      const roles = arr(scene.roles);
      const rubric = arr(scene.rubric);
      const check = useChecklist(scene.id, progress, onProgress, notify);
      const doneCount = milestones.filter(function (_, i) { return check.checked.includes(i); }).length;
      const tones = ['brand', 'success', 'warn', 'idle', 'error'];
      return h('article', { className: 'oma-stage-panel oma-project' },
        h(SceneTop, { type: 'project', scene: scene, totalScenes: props.totalScenes }),
        h('h2', { className: 'oma-scene-title' }, scene.title || t('项目式学习')),
        h('section', { className: 'oma-scenario' },
          h('span', { className: 'oma-kv-label' }, h(Icon, { name: 'folder', size: 13 }), t('项目情景')), h('p', null, scene.scenario || '')
        ),
        h('section', { className: 'oma-driving' },
          h('span', { className: 'oma-kv-label' }, t('驱动问题')), h('p', null, scene.drivingQuestion || '')
        ),
        roles.length ? h('section', { className: 'oma-roles' },
          h('h3', { className: 'oma-subhead' }, h(Icon, { name: 'users', size: 15 }), t('团队角色')),
          h('div', { className: 'oma-role-grid' }, roles.map(function (role, i) {
            return h('article', { key: i, className: 'oma-role' },
              h(Avatar, { name: role.name || t('角色'), size: 32, tone: tones[i % tones.length] }),
              h('div', null, h('strong', null, role.name || t('角色')), h('p', null, role.description || ''))
            );
          }))
        ) : null,
        h('section', { className: 'oma-steps oma-milestones' },
          h('div', { className: 'oma-steps-head' },
            h('h3', { className: 'oma-subhead' }, h(Icon, { name: 'flag', size: 15 }), t('里程碑清单')),
            h('span', { className: 'oma-steps-count' }, t('已完成 {a} / {b} 项', { a: doneCount, b: milestones.length }), check.pending ? h(Spinner, { size: 12 }) : null)
          ),
          milestones.map(function (m, i) {
            const on = check.checked.includes(i);
            return h('label', { key: m.id || i, className: cx('oma-step oma-milestone', on && 'oma-step-done', check.pending && 'oma-step-pending') },
              h('input', {
                type: 'checkbox', className: 'oma-step-input', checked: on, disabled: check.pending,
                'aria-label': t('完成里程碑 {n}：{title}', { n: i + 1, title: m.title || '' }),
                onChange: function () { check.toggle(i); },
              }),
              h('span', { className: 'oma-step-no', 'aria-hidden': true }, pad2(i + 1)),
              h('div', { className: 'oma-step-main' },
                h('strong', { className: 'oma-step-title' }, m.title || t('里程碑 {n}', { n: i + 1 })),
                m.description ? h('p', { className: 'oma-step-text' }, m.description) : null,
                m.deliverable ? h('p', { className: 'oma-deliverable' }, h(Icon, { name: 'award', size: 13 }), h('span', null, h('strong', null, t('产出')), ' ', m.deliverable)) : null,
                on ? h('span', { className: 'oma-step-done-tag' }, h(Icon, { name: 'check', size: 12 }), t('已完成')) : null
              )
            );
          }),
          check.error ? h('p', { className: 'oma-inline-error', role: 'alert' }, h(Icon, { name: 'alert', size: 14 }), h('span', null, t('清单保存失败：{msg}，请重试。', { msg: check.error }))) : null
        ),
        rubric.length ? h('section', { className: 'oma-rubric' },
          h('h3', { className: 'oma-subhead' }, h(Icon, { name: 'award', size: 15 }), t('评价量规')),
          h('div', { className: 'oma-rubric-list' }, rubric.map(function (r, i) {
            return h('article', { key: i, className: 'oma-rubric-item' },
              h('div', { className: 'oma-rubric-head' },
                h('strong', null, r.criterion || t('评价维度')),
                r.weight != null ? h('span', { className: 'oma-badge' }, t('权重 {w}', { w: r.weight })) : null
              ),
              r.description ? h('p', null, r.description) : null
            );
          }))
        ) : null
      );
    }

    // ---------------------------------------------------------------------------
    // Classroom outline + AI tutor panel
    // ---------------------------------------------------------------------------
    function Outline(props) {
      const { lessons, currentId, progress, totalScenes, completedCount, onSelect, open } = props;
      const completed = arr(progress && progress.completedSceneIds);
      return h('nav', { className: cx('oma-outline', open && 'oma-outline-open'), 'aria-label': t('课程目录') },
        h('div', { className: 'oma-outline-head' },
          h('strong', null, t('课程目录')),
          h('span', { className: 'oma-outline-count' }, t('{a}/{b} 完成', { a: completedCount, b: totalScenes }))
        ),
        h('div', { className: 'oma-outline-list' }, lessons.map(function (lesson, li) {
          return h('section', { key: lesson.id || li, className: 'oma-outline-lesson' },
            h('div', { className: 'oma-outline-lesson-head' },
              h('span', { className: 'oma-outline-lesson-no' }, t('第 {n} 课', { n: li + 1 })),
              h('strong', { className: 'oma-outline-lesson-title', title: lesson.title || '' }, lesson.title || t('未命名课时'))
            ),
            h('div', { className: 'oma-outline-scenes' }, arr(lesson.scenes).map(function (scene) {
              const active = scene.id === currentId;
              const done = completed.includes(scene.id);
              return h('button', {
                key: scene.id, type: 'button', title: scene.title || '',
                className: cx('oma-outline-item', active && 'oma-outline-item-current', done && 'oma-outline-item-done'),
                'aria-current': active ? 'step' : undefined,
                onClick: function () { onSelect(scene.id); },
              },
                h('span', { className: 'oma-outline-item-icon' }, h(Icon, { name: done ? 'checkCircle' : (TYPE_ICON[scene.type] || 'circle'), size: 15 })),
                h('span', { className: 'oma-outline-item-title' }, scene.title || t('未命名场景')),
                active ? h('span', { className: 'oma-outline-item-ping', 'aria-hidden': true }) : null
              );
            }))
          );
        }))
      );
    }

    function TutorPanel(props) {
      const { messages, loading, pending, error, role, mode, input } = props;
      const listRef = useRef(null);
      useEffect(function () {
        const el = listRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      }, [messages, loading, error]);
      const roles = [['teacher', t('AI 老师'), 'bot'], ['classmate', t('AI 同学'), 'users']];
      const modes = ['socratic', 'hint', 'explain', 'debrief'];
      function renderMessage(m, i) {
        if (!m) return null;
        const isUser = m.role === 'user';
        const roleKey = m.speaker === 'classmate' ? 'classmate' : 'teacher';
        const speakerName = isUser ? t('我') : (m.speakerName || (roleKey === 'classmate' ? (props.classmateName || t('AI 同学')) : (props.teacherName || t('AI 老师'))));
        const offline = !isUser && m.modelUsed === 'offline';
        const modeLabel = m.mode ? t(MODE_LABEL[m.mode] || m.mode) : '';
        return h('div', { key: m.id || ('msg-' + i), className: cx('oma-msg', isUser ? 'oma-msg-user' : 'oma-msg-ai', 'oma-msg-' + roleKey) },
          !isUser ? h('div', { className: 'oma-msg-avatar' }, h(Avatar, { name: speakerName, size: 28, tone: roleKey === 'classmate' ? 'success' : 'brand', icon: roleKey === 'classmate' ? 'users' : 'bot' })) : null,
          h('div', { className: 'oma-msg-body' },
            h('div', { className: cx('oma-msg-meta', isUser && 'oma-msg-meta-user') },
              isUser ? h('span', null, t('我')) : h(React.Fragment, null,
                h('strong', null, speakerName),
                h('span', { className: 'oma-msg-tag oma-msg-tag-' + roleKey }, roleKey === 'classmate' ? t('AI 同学') : t('AI 老师')),
                modeLabel ? h('span', { className: 'oma-msg-mode' }, modeLabel) : null,
                offline ? h('span', { className: 'oma-msg-offline', title: m.warning || t('AI 模型暂不可用，这是离线引导回复') }, t('离线')) : null
              )
            ),
            h('div', { className: 'oma-msg-bubble' }, h('p', { className: 'oma-msg-text' }, plainProse(m.text || ''))),
            (offline && m.warning) ? h('p', { className: 'oma-msg-warning' }, plainProse(m.warning)) : null
          )
        );
      }
      function renderPendingUser(p) {
        return h('div', { key: 'oma-pending-user', className: 'oma-msg oma-msg-user oma-msg-pending' },
          h('div', { className: 'oma-msg-body' },
            h('div', { className: 'oma-msg-meta oma-msg-meta-user' }, h('span', null, t('我'))),
            h('div', { className: 'oma-msg-bubble' }, h('p', { className: 'oma-msg-text' }, p.text || ''))
          )
        );
      }
      function renderThinking(p) {
        const pRole = p && p.role === 'classmate' ? 'classmate' : 'teacher';
        const name = pRole === 'classmate' ? (props.classmateName || t('AI 同学')) : (props.teacherName || t('AI 老师'));
        return h('div', { key: 'oma-thinking', className: 'oma-msg oma-msg-ai oma-msg-pending oma-msg-' + pRole, role: 'status' },
          h('div', { className: 'oma-msg-avatar' }, h(Avatar, { name: name, size: 28, tone: pRole === 'classmate' ? 'success' : 'brand', icon: pRole === 'classmate' ? 'users' : 'bot' })),
          h('div', { className: 'oma-msg-body' },
            h('div', { className: 'oma-msg-meta' }, h('strong', null, name), h('span', { className: 'oma-msg-tag oma-msg-tag-' + pRole }, pRole === 'classmate' ? t('AI 同学') : t('AI 老师'))),
            h('div', { className: 'oma-msg-bubble oma-thinking' },
              h('span', { className: 'oma-typing', 'aria-hidden': true }, h('i', null), h('i', null), h('i', null)),
              h('span', null, t('正在思考…'))
            )
          )
        );
      }
      function submit() {
        const text = String(input || '').trim();
        if (!text || loading) return;
        props.onSend(text);
      }
      function handleKeyDown(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          const composing = (e.nativeEvent && e.nativeEvent.isComposing) || e.keyCode === 229;
          if (composing) return;
          e.preventDefault();
          submit();
        }
      }
      const hasContent = arr(messages).length > 0 || loading;
      return h('aside', { className: 'oma-tutor', ref: props.rootRef, 'aria-label': t('AI 助教') },
        h('div', { className: 'oma-tutor-head' },
          h('div', { className: 'oma-tutor-title-row' },
            h('span', { className: 'oma-tutor-mark' }, h(Icon, { name: 'bot', size: 17 })),
            h('div', { className: 'oma-tutor-title-copy' },
              h('strong', { className: 'oma-tutor-title' }, t('AI 助教')),
              h('span', { className: 'oma-tutor-sub' }, t('随时提问，陪你学会'))
            ),
            h('span', { className: 'oma-tutor-online' }, h('span', { className: 'oma-tutor-online-dot', 'aria-hidden': true }), t('在线'))
          ),
          h('div', { className: 'oma-tutor-group' },
            h('span', { className: 'oma-tutor-group-label' }, t('助教角色')),
            h('div', { className: 'oma-tutor-chips', role: 'group', 'aria-label': t('助教角色') }, roles.map(function (r) {
              const on = role === r[0];
              return h('button', {
                key: r[0], type: 'button', className: cx('oma-chip', on && 'oma-chip-active'), 'aria-pressed': on,
                onClick: function () { props.onRoleChange(r[0]); },
              }, h(Icon, { name: r[2], size: 13 }), h('span', null, r[1]));
            }))
          ),
          h('div', { className: 'oma-tutor-group' },
            h('span', { className: 'oma-tutor-group-label' }, t('对话模式')),
            h('div', { className: 'oma-tutor-chips', role: 'group', 'aria-label': t('对话模式') }, modes.map(function (m) {
              const on = mode === m;
              return h('button', {
                key: m, type: 'button', className: cx('oma-chip', on && 'oma-chip-active'), 'aria-pressed': on,
                title: t(MODE_HINT[m] || ''), onClick: function () { props.onModeChange(m); },
              }, t(MODE_LABEL[m] || m));
            }))
          )
        ),
        h('div', { className: 'oma-tutor-msgs', ref: listRef, role: 'log', 'aria-live': 'polite', 'aria-label': t('助教对话') },
          arr(messages).map(renderMessage),
          pending && loading ? renderPendingUser(pending) : null,
          (pending && loading) ? renderThinking(pending) : (!pending && loading ? renderThinking({ role: role }) : null),
          !hasContent ? h('div', { className: 'oma-tutor-empty' },
            h(Icon, { name: 'message', size: 22 }),
            h('p', null, t('从一个问题开始吧。问问助教这个概念、这道题，或者请它给你一点提示。'))
          ) : null
        ),
        h('div', { className: 'oma-tutor-footer' },
          error ? h('div', { className: 'oma-tutor-error', role: 'alert' },
            h(Icon, { name: 'alert', size: 15 }), h('span', null, error),
            h('button', { type: 'button', className: 'oma-tutor-error-close', onClick: props.onDismissError, 'aria-label': t('关闭错误提示') }, h(Icon, { name: 'close', size: 14 }))
          ) : null,
          h('form', { className: 'oma-tutor-form', onSubmit: function (e) { e.preventDefault(); submit(); } },
            h('div', { className: 'oma-tutor-inputwrap' },
              h('textarea', {
                className: 'oma-tutor-input', rows: 2, value: input,
                placeholder: role === 'classmate' ? t('和 AI 同学聊聊你的想法…（Enter 发送，Shift+Enter 换行）') : t('问 AI 老师一个问题…（Enter 发送，Shift+Enter 换行）'),
                'aria-label': t('给 AI 助教的留言'), maxLength: 2000,
                onChange: function (e) { props.onInputChange(e.target.value); }, onKeyDown: handleKeyDown,
              }),
              h('button', { type: 'submit', className: 'oma-tutor-send', disabled: loading || !String(input || '').trim(), 'aria-label': t('发送给 AI 助教'), title: t('发送') }, loading ? h(Spinner, { size: 15 }) : h(Icon, { name: 'send', size: 16 }))
            ),
            h('p', { className: 'oma-tutor-help' }, t('Enter 发送 · Shift+Enter 换行 · 回复仅供学习参考'))
          )
        )
      );
    }

    // ---------------------------------------------------------------------------
    // Classroom: header + outline + stage + tutor dock, notes/bookmarks, scene switching
    // ---------------------------------------------------------------------------
    function ClassroomView(props) {
      const { session, sceneId, onSelectScene, onEnterEvaluation, onProgress, onAttempt, onTutorMessages, onBackToLibrary, onRefreshModel, model, refreshing, notify } = props;
      const course = session.course;
      const progress = session.progress || {};
      const lessons = useMemo(function () {
        return arr(course.lessons).slice().sort(function (a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); });
      }, [course]);
      const scenes = useMemo(function () { return flatScenes(course); }, [course]);
      const current = scenes.find(function (s) { return s.id === sceneId; }) || scenes[0] || null;
      const currentId = current ? current.id : null;
      const idx = current ? scenes.findIndex(function (s) { return s.id === current.id; }) : -1;
      const prev = idx > 0 ? scenes[idx - 1] : null;
      const next = (idx >= 0 && idx < scenes.length - 1) ? scenes[idx + 1] : null;
      const completedIds = arr(progress.completedSceneIds);
      const bookmarkedIds = arr(progress.bookmarkedSceneIds);
      const completedCount = scenes.filter(function (s) { return completedIds.includes(s.id); }).length;
      const percent = scenes.length ? Math.round((completedCount / scenes.length) * 100) : 0;
      const completed = current ? completedIds.includes(current.id) : false;
      const bookmarked = current ? bookmarkedIds.includes(current.id) : false;
      const teacherName = (course.teacher && course.teacher.name) || t('AI 老师');
      const classmateName = (arr(course.classmates)[0] && arr(course.classmates)[0].name) || t('AI 同学');

      // ---- local UI state ----------------------------------------------------
      const [outlineOpen, setOutlineOpen] = useState(false);
      const [warnDismissed, setWarnDismissed] = useState(false);
      const [completedBusy, setCompletedBusy] = useState(false);
      const [bookmarkBusy, setBookmarkBusy] = useState(false);
      const [actionError, setActionError] = useState('');
      const bodyRef = useRef(null);
      const stageColRef = useRef(null);
      const tutorRef = useRef(null);
      const sceneRef = useRef(current);
      sceneRef.current = current;

      // ---- notes: per-scene draft, debounced auto-save, flush on blur/switch ----
      const [noteDraft, setNoteDraftState] = useState('');
      const [noteStatus, setNoteStatus] = useState('idle');
      const [noteError, setNoteError] = useState('');
      const [noteSavedAt, setNoteSavedAt] = useState(null);
      const noteDraftRef = useRef('');
      const noteSceneRef = useRef(null);
      const noteMetaRef = useRef({ map: {} });
      const notesSourceRef = useRef({});
      notesSourceRef.current = (progress && progress.notes) || {};
      const courseIdRef = useRef(course.id);
      courseIdRef.current = course.id;

      const commitNote = useCallback(async function (sid, text) {
        if (!sid) return;
        const map = noteMetaRef.current.map;
        let meta = map[sid];
        if (!meta) { meta = { saved: '', saving: false, queued: null }; map[sid] = meta; }
        meta.lastDraft = text;
        if (meta.saving) { meta.queued = text; return; }
        if (text === meta.saved) {
          if (noteSceneRef.current === sid) { setNoteStatus('saved'); setNoteError(''); }
          return;
        }
        const isCurrent = function () { return noteSceneRef.current === sid; };
        meta.saving = true;
        if (isCurrent()) { setNoteStatus('saving'); setNoteError(''); }
        try {
          const res = await rpc('set_scene_progress', { courseId: courseIdRef.current, sceneId: sid, note: text });
          meta.saved = text;
          if (res && res.progress && onProgress) onProgress(res.progress);
          if (isCurrent()) {
            if (noteDraftRef.current === text) { setNoteStatus('saved'); setNoteSavedAt(new Date().toISOString()); }
            else { setNoteStatus('dirty'); }
            setNoteError('');
          }
        } catch (e) {
          meta.queued = null;
          const msg = (e && e.message) || t('保存失败，请稍后重试。');
          if (isCurrent()) { setNoteStatus('error'); setNoteError(msg); }
          if (notify) notify('error', t('笔记保存失败：{msg}。你的输入已保留。', { msg: msg }));
        } finally {
          meta.saving = false;
          const q = meta.queued;
          meta.queued = null;
          if (q != null && q !== text) commitNote(sid, q);
        }
      }, [onProgress, notify]);

      useEffect(function () {
        const nextSid = currentId;
        const prevSid = noteSceneRef.current;
        const prevDraft = noteDraftRef.current;
        if (prevSid && prevSid !== nextSid) {
          const prevMeta = noteMetaRef.current.map[prevSid];
          if (prevMeta && prevDraft !== prevMeta.saved) commitNote(prevSid, prevDraft);
        }
        noteSceneRef.current = nextSid;
        if (!nextSid) {
          noteDraftRef.current = ''; setNoteDraftState(''); setNoteStatus('idle'); setNoteError(''); setNoteSavedAt(null);
          return;
        }
        const notes = notesSourceRef.current || {};
        let meta = noteMetaRef.current.map[nextSid];
        if (!meta) { meta = { saved: notes[nextSid] || '', saving: false, queued: null }; noteMetaRef.current.map[nextSid] = meta; }
        // If a save was still in flight when the learner left this scene, restore the draft
        // they typed (not the older saved copy) so the UI never shows stale text.
        const initial = (meta.lastDraft != null ? meta.lastDraft : meta.saved) || '';
        noteDraftRef.current = initial;
        setNoteDraftState(initial);
        setNoteStatus('idle');
        setNoteError('');
        setNoteSavedAt(null);
      }, [currentId, commitNote]);

      useEffect(function () {
        const sid = noteSceneRef.current;
        if (!sid || noteStatus === 'error') return undefined;
        const meta = noteMetaRef.current.map[sid];
        if (!meta || noteDraft === meta.saved) return undefined;
        const timer = setTimeout(function () { commitNote(sid, noteDraft); }, 1200);
        return function () { clearTimeout(timer); };
      }, [noteDraft, noteStatus, commitNote]);

      useEffect(function () {
        return function () {
          const sid = noteSceneRef.current;
          if (!sid) return;
          const meta = noteMetaRef.current.map[sid];
          if (meta && noteDraftRef.current !== meta.saved) commitNote(sid, noteDraftRef.current);
        };
      }, [commitNote]);

      function handleNoteChange(e) {
        const v = e.target.value;
        noteDraftRef.current = v;
        setNoteDraftState(v);
        if (noteError) setNoteError('');
        const sid = noteSceneRef.current;
        const meta = sid ? noteMetaRef.current.map[sid] : null;
        setNoteStatus(meta && v === meta.saved ? 'saved' : 'dirty');
      }
      function handleNoteBlur() {
        const sid = noteSceneRef.current;
        if (!sid) return;
        const meta = noteMetaRef.current.map[sid];
        if (meta && noteDraftRef.current !== meta.saved) commitNote(sid, noteDraftRef.current);
      }
      function retryNote() {
        const sid = noteSceneRef.current;
        if (sid) commitNote(sid, noteDraftRef.current);
      }
      function appendToNote(extra) {
        const base = String(noteDraftRef.current || '').replace(/\s+$/, '');
        const merged = base ? base + '\n\n' + extra : extra;
        noteDraftRef.current = merged;
        setNoteDraftState(merged);
        setNoteStatus('dirty');
        setNoteError('');
      }

      // ---- tutor: shared sender for the dock and discussion invitations ----
      const [tutorRole, setTutorRole] = useState('teacher');
      const [tutorMode, setTutorMode] = useState('socratic');
      const [tutorInput, setTutorInput] = useState('');
      const [tutorMessages, setTutorMessages] = useState(function () { return arr(session.tutorMessages); });
      const [tutorLoading, setTutorLoading] = useState(false);
      const [tutorError, setTutorError] = useState('');
      const [tutorPending, setTutorPending] = useState(null);
      const tutorLoadingRef = useRef(false);
      const tutorMessagesRef = useRef(tutorMessages);
      tutorMessagesRef.current = tutorMessages;

      const sendTutor = useCallback(async function (rawText, opts) {
        opts = opts || {};
        const text = String(rawText == null ? '' : rawText).trim();
        if (!text) return { ok: false, error: '' };
        if (tutorLoadingRef.current) return { ok: false, error: '' };
        const role = opts.role || tutorRole;
        const mode = opts.mode || tutorMode;
        const origin = opts.origin || 'panel';
        const sc = sceneRef.current;
        tutorLoadingRef.current = true;
        setTutorLoading(true); setTutorError(''); setTutorPending({ text: text, role: role, mode: mode, origin: origin });
        if (origin === 'panel') setTutorInput('');
        try {
          const params = { courseId: course.id, message: text, role: role, mode: mode };
          if (sc) { params.lessonId = sc.lessonId; params.sceneId = sc.id; }
          if (role === 'classmate') {
            const mates = arr(course.classmates);
            if (mates.length) {
              const prior = tutorMessagesRef.current.filter(function (m) { return m && m.role === 'assistant' && m.speaker === 'classmate'; }).length;
              const chosen = mates[prior % mates.length];
              if (chosen && chosen.id) params.classmateId = chosen.id;
            }
          }
          const res = await rpc('ask_tutor', params);
          let nextMessages;
          if (res && Array.isArray(res.messages)) nextMessages = cleanTutorMessages(res.messages);
          else if (res && res.reply) nextMessages = cleanTutorMessages(tutorMessagesRef.current.concat([res.reply]));
          else throw new RpcError('BAD_RESPONSE', t('助教没有返回有效的回复，请再试一次。'));
          tutorMessagesRef.current = nextMessages;
          setTutorMessages(nextMessages);
          if (onTutorMessages) onTutorMessages(nextMessages);
          return { ok: true, reply: (res && res.reply) || null };
        } catch (e) {
          const msg = (e && e.message) || t('发送失败，请稍后重试。');
          setTutorError(msg);
          if (origin === 'panel') setTutorInput(function (prev) { return String(prev || '').trim() ? prev : text; });
          return { ok: false, error: msg };
        } finally {
          tutorLoadingRef.current = false;
          setTutorLoading(false);
          setTutorPending(null);
        }
      }, [course, tutorRole, tutorMode, onTutorMessages]);

      function revealTutor() {
        const body = bodyRef.current; const el = tutorRef.current;
        if (!body || !el) return;
        if (body.scrollHeight > body.clientHeight + 4) {
          const top = el.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 10;
          try { body.scrollTo({ top: top, behavior: 'smooth' }); } catch (e) { body.scrollTop = top; }
        }
      }
      const askFromDiscussion = useCallback(async function (role) {
        const sc = sceneRef.current;
        if (!sc) return { ok: false, error: '' };
        const prompt = String(sc.prompt || sc.title || '');
        const message = role === 'teacher'
          ? t('请围绕这一幕的讨论题，分享你的点评与思路引导：“{prompt}”', { prompt: prompt })
          : t('请围绕这一幕的讨论题，说说你的看法：“{prompt}”', { prompt: prompt });
        revealTutor();
        return sendTutor(message, { role: role, mode: role === 'teacher' ? 'explain' : 'socratic', origin: 'discussion' });
      }, [sendTutor]);

      const teacherNameStable = teacherName;
      const displayMessages = useMemo(function () {
        const msgs = arr(tutorMessages);
        const greeting = course.teacher && typeof course.teacher.greeting === 'string' ? course.teacher.greeting.trim() : '';
        if (!greeting) return msgs;
        const hasAssistant = msgs.some(function (m) { return m && m.role === 'assistant'; });
        if (hasAssistant) return msgs;
        return [{ id: 'oma-local-greeting', role: 'assistant', speaker: 'teacher', speakerName: teacherNameStable, text: greeting, mode: null, sceneId: null, createdAt: '', modelUsed: null }].concat(msgs);
      }, [tutorMessages, course.teacher, teacherNameStable]);

      // ---- scene navigation & completion --------------------------------------
      useEffect(function () {
        const s = stageColRef.current; if (s) s.scrollTop = 0;
        const b = bodyRef.current; if (b && b.scrollHeight > b.clientHeight + 4) b.scrollTop = 0;
      }, [currentId]);

      function goScene(id) {
        if (!id) return;
        setOutlineOpen(false);
        if (id === currentId) return;
        setActionError('');
        onSelectScene(id);
      }
      async function handleComplete() {
        if (!current || completedBusy || completed) return;
        setCompletedBusy(true); setActionError('');
        try {
          const res = await rpc('set_scene_progress', { courseId: course.id, sceneId: current.id, status: 'completed' });
          if (res && res.progress && onProgress) onProgress(res.progress);
          if (notify) notify('success', t('已完成本幕，继续保持！'));
        } catch (e) {
          setActionError((e && e.message) || t('操作失败，请稍后重试。'));
          if (notify) notify('error', t('标记完成失败：{msg}', { msg: (e && e.message) || t('请稍后重试') }));
        } finally {
          setCompletedBusy(false);
        }
      }
      async function handleBookmark() {
        if (!current || bookmarkBusy) return;
        setBookmarkBusy(true); setActionError('');
        try {
          const res = await rpc('set_scene_progress', { courseId: course.id, sceneId: current.id, bookmarked: !bookmarked });
          if (res && res.progress && onProgress) onProgress(res.progress);
        } catch (e) {
          setActionError((e && e.message) || t('操作失败，请稍后重试。'));
        } finally {
          setBookmarkBusy(false);
        }
      }

      // ---- offline fallback banner ---------------------------------------------
      const generation = course.generation || {};
      const curated = generation.pipeline === 'curated';
      const templateFallback = generation.mode === 'offline' && !curated;
      const showOffline = !warnDismissed && (!!generation.warning || (generation.mode === 'offline' && !curated));
      const offlineNotice = showOffline ? h(Notice, {
        kind: templateFallback ? 'warn' : 'info',
        icon: templateFallback ? 'alert' : 'info',
        className: 'oma-stage-banner',
        title: curated ? t('内置示例课') : (generation.pipeline === 'template' ? t('离线回退 · 已使用备用课程模板') : t('生成提示')),
        onClose: function () { setWarnDismissed(true); },
      }, generation.warning || t('当前未能调用 AI 模型，本课程由离线模板生成。内容仍可正常学习、测验与讨论。')) : null;
      // Successful AI generations can still use only an excerpt of a long file.
      // Say so in the classroom instead of leaving that fact in metadata only.
      const sampledRefs = arr(generation.references).filter(function (ref) {
        return ref && (ref.truncated || arr(ref.warnings).length > 0);
      });
      const localPlan = generation.mode === 'ai' && generation.planSource === 'local-fallback';
      let referenceNotice = null;
      if (generation.mode === 'ai' && (sampledRefs.length > 0 || localPlan)) {
        const items = sampledRefs.map(function (ref) {
          return t('《{name}》约 {used} / {total} 字', {
            name: ref.name, used: Number(ref.includedCharacters) || 0, total: Number(ref.characters) || 0,
          });
        }).join('；');
        const parts = [];
        if (sampledRefs.length > 0) {
          parts.push(t('为适配模型上下文或读取上限，以下资料仅使用可用部分：{items}。未被使用的部分不会发送给模型；原文不会保存到课程数据。', { items: items }));
        }
        if (localPlan) parts.push(t('本次规划模型未返回可用 JSON，系统改用本地结构化蓝图，课程内容仍由 AI 分批扩写。'));
        const readNotes = [];
        sampledRefs.forEach(function (ref) { arr(ref.warnings).forEach(function (note) { readNotes.push(note); }); });
        if (readNotes.length > 0) parts.push(t('读取提示：{msg}', { msg: readNotes.join(' ') }));
        referenceNotice = h(Notice, {
          kind: 'info', icon: 'info', className: 'oma-stage-banner', title: t('参考资料使用说明'),
        }, parts.join(' '));
      }

      // ---- active scene element -------------------------------------------------
      let sceneEl = null;
      if (!current) {
        sceneEl = h('div', { className: 'oma-panel oma-empty-panel' },
          h(Icon, { name: 'bookOpen', size: 26 }),
          h('h2', null, t('这门课程还没有可学习的内容')),
          h('p', { className: 'oma-muted' }, t('可以返回课程库，重新生成或载入示例课。')),
          h(Btn, { variant: 'primary', icon: 'arrowLeft', onClick: onBackToLibrary }, t('返回课程库'))
        );
      } else if (current.type === 'slide') {
        sceneEl = h(SlideView, { key: current.id, scene: current, course: course, totalScenes: scenes.length });
      } else if (current.type === 'quiz') {
        sceneEl = h(QuizView, { key: current.id, scene: current, courseId: course.id, attempts: arr(session.attempts), onAttempt: onAttempt, totalScenes: scenes.length });
      } else if (current.type === 'discussion') {
        sceneEl = h(DiscussionView, { key: current.id, scene: current, onAskTutor: askFromDiscussion, tutorLoading: tutorLoading, totalScenes: scenes.length });
      } else if (current.type === 'experiment') {
        sceneEl = h(ExperimentView, { key: current.id, scene: current, progress: progress, onProgress: onProgress, notify: notify, onAppendNote: appendToNote, totalScenes: scenes.length });
      } else if (current.type === 'project') {
        sceneEl = h(ProjectView, { key: current.id, scene: current, progress: progress, onProgress: onProgress, notify: notify, totalScenes: scenes.length });
      } else {
        sceneEl = h('div', { className: 'oma-stage-panel oma-empty-panel' },
          h(Icon, { name: 'info', size: 26 }),
          h('h2', null, current.title || t('未命名场景')),
          h('p', { className: 'oma-muted' }, t('暂不支持这种场景类型，请切换到其他场景继续学习。'))
        );
      }

      const toolbar = current ? h('section', { className: 'oma-tools', 'aria-label': t('本幕工具') },
        h('div', { className: 'oma-tools-row' },
          h('div', { className: 'oma-tools-left' },
            h('button', {
              type: 'button', className: cx('oma-btn', 'oma-tool-star', bookmarked && 'oma-tool-star-on', bookmarkBusy && 'oma-is-busy'),
              'aria-pressed': !!bookmarked, disabled: bookmarkBusy, onClick: handleBookmark,
              title: bookmarked ? t('取消收藏') : t('收藏本幕'),
            }, h(Icon, { name: 'star', size: 16, fill: bookmarked ? 'currentColor' : 'none' }), h('span', { className: 'oma-btn-label' }, bookmarked ? t('已收藏') : t('收藏本幕'))),
            h('span', { className: 'oma-tools-pos' }, t('第 {a} / {b} 幕', { a: idx + 1, b: scenes.length }))
          ),
          h('div', { className: 'oma-tools-nav' },
            h(Btn, { variant: 'ghost', size: 'sm', icon: 'arrowLeft', onClick: function () { if (prev) goScene(prev.id); }, disabled: !prev }, t('上一幕')),
            h(Btn, { variant: completed ? 'success' : 'primary', size: 'sm', icon: completed ? 'checkCircle' : 'check', onClick: handleComplete, disabled: completed || completedBusy }, completed ? t('已完成本幕') : completedBusy ? t('正在保存…') : t('完成本幕')),
            h(Btn, { variant: 'ghost', size: 'sm', iconRight: 'arrowRight', onClick: function () { if (next) goScene(next.id); }, disabled: !next }, t('下一幕'))
          )
        ),
        actionError ? h('div', { className: 'oma-tools-error', role: 'alert' }, h(Icon, { name: 'alert', size: 14 }), h('span', null, actionError)) : null,
        h('div', { className: 'oma-note' },
          h('div', { className: 'oma-note-head' },
            h('label', { className: 'oma-note-label', htmlFor: 'oma-note-' + current.id }, h(Icon, { name: 'note', size: 14 }), t('本幕笔记')),
            h('span', { className: cx('oma-note-status', 'oma-note-status-' + noteStatus), 'aria-live': 'polite' },
              noteStatus === 'saving' ? h(Spinner, { size: 12 }) : noteStatus === 'saved' ? h(Icon, { name: 'checkCircle', size: 13 }) : noteStatus === 'error' ? h(Icon, { name: 'alert', size: 13 }) : null,
              noteStatus === 'saving' ? t('保存中…')
                : noteStatus === 'saved' ? (noteSavedAt ? t('已保存 {time}', { time: fmtClock(noteSavedAt) }) : t('已保存'))
                  : noteStatus === 'error' ? t('保存失败')
                    : noteStatus === 'dirty' ? t('未保存 · 自动保存中')
                      : t('输入即自动保存')
            )
          ),
          h('textarea', {
            id: 'oma-note-' + current.id, className: 'oma-input oma-textarea oma-note-input', rows: 3, value: noteDraft,
            placeholder: t('记下疑问、灵感或自己的总结…（离开输入框或稍候会自动保存）'),
            onChange: handleNoteChange, onBlur: handleNoteBlur, 'aria-label': t('本幕笔记'),
          }),
          noteStatus === 'error' ? h('div', { className: 'oma-note-error', role: 'alert' },
            h(Icon, { name: 'alert', size: 14 }),
            h('span', null, t('保存失败：{msg}。内容已保留，可点击重试。', { msg: noteError || t('请稍后重试') })),
            h('button', { type: 'button', className: 'oma-note-retry', onClick: retryNote }, t('重试'))
          ) : null
        )
      ) : null;

      return h(React.Fragment, null,
        h('header', { className: 'oma-class-head' },
          h(Btn, { variant: 'ghost', size: 'sm', icon: 'arrowLeft', onClick: onBackToLibrary, className: 'oma-class-back' }, t('课程库')),
          h('div', { className: 'oma-class-title' },
            h('span', { className: 'oma-class-eyebrow' }, t('正在学习')),
            h('h1', { className: 'oma-class-course-title', title: course.title || '' }, course.title || t('未命名课程'))
          ),
          h('div', { className: 'oma-class-progress' },
            h('div', { className: 'oma-class-progress-head' }, h('span', null, t('总进度')), h('strong', null, percent + '%')),
            h(ProgressBar, { value: percent, label: t('课程总进度') })
          ),
          h('div', { className: 'oma-class-head-actions' },
            h(Btn, { variant: 'primary', size: 'sm', icon: 'sparkles', onClick: onEnterEvaluation }, t('AI 学情评估')),
            h(ModelChip, { model: model, compact: true, className: 'oma-class-model' }),
            h(Btn, {
              variant: 'ghost', size: 'sm', icon: 'refresh', onClick: onRefreshModel, disabled: !!refreshing,
              className: cx('oma-iconbtn', refreshing && 'oma-is-busy'), 'aria-label': t('刷新模型状态'), title: t('刷新模型状态'),
            })
          )
        ),
        h('div', { className: 'oma-class-body', ref: bodyRef },
          h('div', { className: 'oma-class-mobilebar' },
            h('button', {
              type: 'button', className: 'oma-mobile-btn', 'aria-expanded': !!outlineOpen,
              onClick: function () { setOutlineOpen(function (v) { return !v; }); },
            }, h(Icon, { name: 'list', size: 16 }), h('span', null, t('课程目录')), h('span', { className: 'oma-mobile-pos' }, current ? t('第 {a} / {b} 幕', { a: idx + 1, b: scenes.length }) : '')),
            h('button', { type: 'button', className: 'oma-mobile-btn', onClick: revealTutor }, h(Icon, { name: 'bot', size: 16 }), h('span', null, t('AI 助教')))
          ),
          h(Outline, { lessons: lessons, currentId: currentId, progress: progress, totalScenes: scenes.length, completedCount: completedCount, onSelect: goScene, open: outlineOpen }),
          h('div', { className: 'oma-stage-col', ref: stageColRef },
            offlineNotice,
            referenceNotice,
            sceneEl,
            toolbar
          ),
          h(TutorPanel, {
            rootRef: tutorRef,
            messages: displayMessages,
            loading: tutorLoading,
            pending: tutorPending,
            error: tutorError,
            role: tutorRole, mode: tutorMode, input: tutorInput,
            teacherName: teacherName, classmateName: classmateName,
            onRoleChange: function (r) { setTutorRole(r); },
            onModeChange: function (m) { setTutorMode(m); },
            onInputChange: function (v) { setTutorInput(v); },
            onSend: function (text) { sendTutor(text, { origin: 'panel' }); },
            onDismissError: function () { setTutorError(''); },
          })
        )
      );
    }

    // ---------------------------------------------------------------------------
    // App: state ownership, RPC flows and view routing
    // ---------------------------------------------------------------------------
    function App(props) {
      const ctx = props.ctx;
      const [lang, setLang] = useState(function () { return readLang(ctx); });
      activeLang = lang;

      const [boot, setBoot] = useState(null);
      const [bootState, setBootState] = useState('loading');
      const [bootError, setBootError] = useState('');
      const [bootRefreshing, setBootRefreshing] = useState(false);
      const [view, setView] = useState('library');
      const [courseId, setCourseId] = useState(null);
      const [session, setSession] = useState(null);
      const [sessionState, setSessionState] = useState('idle');
      const [sessionError, setSessionError] = useState('');
      const [sceneId, setSceneId] = useState(null);
      const [evalState, setEvalState] = useState({ courseId: null, report: null, loading: false, error: '' });
      const [archive, setArchive] = useState(null);
      const [archiveLoading, setArchiveLoading] = useState(false);
      const [archiveError, setArchiveError] = useState('');
      const [toast, setToast] = useState(null);
      const [workshop, setWorkshop] = useState({ topic: '', audience: '', goals: '', level: 'beginner', language: 'zh', lessonCountMode: 'auto', lessonCount: 4, sourceText: '', sourceOpen: false, referenceFiles: [], pdfPageRanges: '' });
      const [gen, setGen] = useState({ busy: false, error: '', stage: 0 });
      const [demo, setDemo] = useState({ busy: false, error: '' });

      const mountedRef = useRef(true);
      const toastSeq = useRef(0);
      const sessionRef = useRef(null);
      const bootRef = useRef(null);
      const archiveRef = useRef(null);
      const workshopRef = useRef(workshop);
      const genRef = useRef(gen);
      const demoRef = useRef(demo);
      const viewRef = useRef(view);
      const courseIdRef = useRef(courseId);
      const sceneIdRef = useRef(sceneId);
      const openSeq = useRef(0);
      const visitSeq = useRef(0);
      const archiveSeq = useRef(0);
      workshopRef.current = workshop;
      genRef.current = gen;
      demoRef.current = demo;
      viewRef.current = view;
      courseIdRef.current = courseId;
      sceneIdRef.current = sceneId;
      bootRef.current = boot;
      archiveRef.current = archive;

      // Locale: DSH exposes ctx.locale.getLocale(); poll gently so the UI follows locale changes.
      useEffect(function () {
        function sync() {
          const next = readLang(ctx);
          if (mountedRef.current) setLang(function (prev) { return prev === next ? prev : next; });
        }
        sync();
        const timer = setInterval(sync, 1500);
        window.addEventListener('focus', sync);
        return function () { clearInterval(timer); window.removeEventListener('focus', sync); };
      }, [ctx]);

      const notify = useCallback(function (kind, text) {
        if (!text) return;
        toastSeq.current += 1;
        setToast({ id: toastSeq.current, kind: kind || 'info', text: String(text) });
      }, []);

      const refreshBoot = useCallback(async function (opts) {
        opts = opts || {};
        const initial = !!opts.initial;
        if (initial) { setBootState('loading'); setBootError(''); }
        else setBootRefreshing(true);
        try {
          const data = await rpc('bootstrap', {});
          if (!mountedRef.current) return null;
          bootRef.current = data;
          setBoot(data); setBootState('ready'); setBootError('');
          return data;
        } catch (e) {
          if (!mountedRef.current) return null;
          const msg = (e && e.message) || t('加载失败，请稍后重试。');
          if (initial || !bootRef.current) { setBootError(msg); setBootState('error'); }
          else if (!opts.silent) notify('error', t('刷新失败：{msg}', { msg: msg }));
          return null;
        } finally {
          if (mountedRef.current) setBootRefreshing(false);
        }
      }, [notify]);

      useEffect(function () {
        mountedRef.current = true;
        refreshBoot({ initial: true });
        return function () { mountedRef.current = false; };
      }, [refreshBoot]);

      // Every session mutation goes through sessionRef so concurrent flows never drop updates.
      const putSession = useCallback(function (next) {
        sessionRef.current = next;
        setSession(next);
      }, []);
      const patchSession = useCallback(function (patch) {
        const cur = sessionRef.current;
        if (!cur) return;
        putSession(Object.assign({}, cur, patch));
      }, [putSession]);

      const applyProgress = useCallback(function (progress) {
        if (!progress) return;
        const cur = sessionRef.current;
        if (cur && cur.course && cur.course.id === progress.courseId) {
          const oldAt = cur.progress && cur.progress.updatedAt ? Date.parse(cur.progress.updatedAt) : NaN;
          const newAt = progress.updatedAt ? Date.parse(progress.updatedAt) : NaN;
          if (!isNaN(oldAt) && !isNaN(newAt) && newAt < oldAt) return;
          const beforeDone = arr(cur.progress && cur.progress.completedSceneIds).slice().sort().join('|');
          const afterDone = arr(progress.completedSceneIds).slice().sort().join('|');
          const stale = !!(cur.evaluationStale || (cur.lastEvaluation && beforeDone !== afterDone));
          putSession(Object.assign({}, cur, { progress: progress, evaluationStale: stale }));
          setBoot(function (prev) { return prev ? patchBootProgress(prev, progress, cur.course) : prev; });
        } else {
          setBoot(function (prev) { return prev ? patchBootProgress(prev, progress, null) : prev; });
        }
      }, [putSession]);

      const applyAttempt = useCallback(function (res) {
        if (!res || !res.attempt) return;
        const cur = sessionRef.current;
        if (!cur) return;
        const cleanNewAttempt = cleanAttempt(res.attempt);
        const attempts = [cleanNewAttempt].concat(arr(cur.attempts).filter(function (a) { return a.id !== cleanNewAttempt.id; }));
        const stale = !!(cur.evaluationStale || cur.lastEvaluation);
        putSession(Object.assign({}, cur, { attempts: attempts, progress: res.progress || cur.progress, evaluationStale: stale }));
        if (res.progress) setBoot(function (prev) { return prev ? patchBootProgress(prev, res.progress, cur.course) : prev; });
      }, [putSession]);

      const updateTutorMessages = useCallback(function (messages) {
        patchSession({ tutorMessages: cleanTutorMessages(messages) });
      }, [patchSession]);

      const updateFeedback = useCallback(function (feedback) {
        const current = sessionRef.current || {};
        const patch = { feedback: feedback || null };
        if (current.lastEvaluation) patch.evaluationStale = true;
        patchSession(patch);
      }, [patchSession]);

      const openCourse = useCallback(async function (id, opts) {
        opts = opts || {};
        if (!id) return;
        const landing = opts.landing === 'evaluation' ? 'evaluation' : 'classroom';
        const seq = ++openSeq.current;
        visitSeq.current += 1;
        courseIdRef.current = id;
        sessionRef.current = null;
        setCourseId(id);
        setSession(null);
        setSessionState('loading');
        setSessionError('');
        sceneIdRef.current = null;
        setSceneId(null);
        setEvalState({ courseId: id, report: opts.seedReport || null, loading: false, error: '' });
        setView(landing);
        try {
          let data = await rpc('get_course', { courseId: id });
          if (seq !== openSeq.current) return;
          if (!data || !data.course) throw new RpcError('BAD_RESPONSE', t('课程数据不完整，请稍后重试。'));
          if (opts.enroll && !data.progress) {
            try { await rpc('enroll_course', { courseId: id }); } catch (e) { /* fall through: get_course may still provide progress */ }
            if (seq !== openSeq.current) return;
            data = await rpc('get_course', { courseId: id });
            if (seq !== openSeq.current) return;
          }
          let progress = data.progress || null;
          if (!progress) {
            try {
              const enr = await rpc('enroll_course', { courseId: id });
              if (seq !== openSeq.current) return;
              if (enr && enr.progress) progress = enr.progress;
            } catch (e) { /* show the course read-only if enrollment is not possible */ }
          }
          const normalized = Object.assign({}, data, {
            progress: progress || emptyProgress(id),
            attempts: arr(data.attempts).map(cleanAttempt),
            tutorMessages: cleanTutorMessages(arr(data.tutorMessages)),
            feedback: data.feedback || null,
            lastEvaluation: cleanEvaluation(data.lastEvaluation || null),
            evaluationStale: !!data.evaluationStale,
          });
          sessionRef.current = normalized;
          setSession(normalized);
          const first = nextSceneFor(normalized.course, normalized.progress);
          sceneIdRef.current = first ? first.sceneId : null;
          setSceneId(first ? first.sceneId : null);
          setSessionState('ready');
          setEvalState({ courseId: id, report: opts.seedReport ? cleanEvaluation(opts.seedReport) : (normalized.lastEvaluation || null), loading: false, error: '' });
        } catch (e) {
          if (seq !== openSeq.current) return;
          sessionRef.current = null;
          setSession(null);
          setSessionError((e && e.message) || t('课程加载失败，请稍后重试。'));
          setSessionState('error');
        }
      }, []);

      const chooseScene = useCallback(function (nextId) {
        if (!nextId || nextId === sceneIdRef.current) return;
        const cid = courseIdRef.current;
        if (!cid) return;
        sceneIdRef.current = nextId;
        setSceneId(nextId);
        const seq = ++visitSeq.current;
        rpc('set_scene_progress', { courseId: cid, sceneId: nextId, status: 'in_progress' }).then(function (res) {
          if (seq !== visitSeq.current) return;
          if (courseIdRef.current !== cid) return;
          if (res && res.progress) applyProgress(res.progress);
        }).catch(function (e) {
          if (seq !== visitSeq.current) return;
          notify('error', t('记录学习位置失败：{msg}', { msg: (e && e.message) || t('请稍后重试') }));
        });
      }, [applyProgress, notify]);

      const runEvaluation = useCallback(async function (cid) {
        if (!cid) return;
        setEvalState(function (prev) { return { courseId: cid, report: prev.courseId === cid ? prev.report : null, loading: true, error: '' }; });
        try {
          const res = await rpc('evaluate_course', { courseId: cid, useAi: true });
          if (!res || !res.evaluation) throw new RpcError('BAD_RESPONSE', t('评估结果数据不完整，请稍后重试。'));
          const evaluation = cleanEvaluation(res.evaluation);
          if (!mountedRef.current) return;
          setEvalState(function (prev) { return prev.courseId === cid ? { courseId: cid, report: evaluation, loading: false, error: '' } : prev; });
          const cur = sessionRef.current;
          if (cur && cur.course && cur.course.id === cid) {
            putSession(Object.assign({}, cur, { lastEvaluation: evaluation, progress: res.progress || cur.progress, evaluationStale: false }));
            if (res.progress) setBoot(function (prev) { return prev ? patchBootProgress(prev, res.progress, cur.course) : prev; });
          }
        } catch (e) {
          if (!mountedRef.current) return;
          setEvalState(function (prev) { return prev.courseId === cid ? { courseId: cid, report: prev.report, loading: false, error: (e && e.message) || t('评估生成失败，请稍后重试。') } : prev; });
        }
      }, [putSession]);

      const openEvaluation = useCallback(function () {
        const cur = sessionRef.current;
        if (!cur || !cur.course) return;
        const cid = cur.course.id;
        const seed = cleanEvaluation(cur.lastEvaluation || null);
        setEvalState({ courseId: cid, report: seed, loading: false, error: '' });
        setView('evaluation');
        if (!seed) runEvaluation(cid);
      }, [runEvaluation]);

      const jumpToLesson = useCallback(function (lessonId) {
        const cur = sessionRef.current;
        if (!cur || !cur.course) return;
        const found = arr(cur.course.lessons).find(function (l) { return l.id === lessonId; });
        const lessonScenes = found ? arr(found.scenes) : [];
        const done = arr(cur.progress && cur.progress.completedSceneIds);
        const first = lessonScenes.find(function (s) { return s && s.id && !done.includes(s.id); }) || lessonScenes[0] || null;
        if (first && first.id && first.id !== sceneIdRef.current) chooseScene(first.id);
        setView('classroom');
      }, [chooseScene]);

      const generate = useCallback(async function () {
        if (genRef.current.busy) return;
        const draft = workshopRef.current || {};
        const topic = String(draft.topic || '').trim();
        const files = arr(draft.referenceFiles);
        const sourceText = String(draft.sourceText || '').trim();
        if (!topic && !files.length && !sourceText) return;
        const goals = String(draft.goals || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
        const params = {
          level: draft.level || 'beginner',
          language: draft.language === 'en' ? 'en' : 'zh',
          lessonCount: draft.lessonCountMode === 'fixed' ? clamp(Number(draft.lessonCount) || 4, 3, 12) : 'auto',
          useAi: true,
        };
        if (topic) params.topic = topic;
        if (String(draft.audience || '').trim()) params.audience = String(draft.audience).trim();
        if (goals.length) params.goals = goals;
        if (sourceText) params.sourceText = sourceText;
        if (files.length) {
          params.referenceFiles = files.map(function (f) { return { name: f.name, dataBase64: f.dataBase64 }; });
        }
        const pdfPageRanges = String(draft.pdfPageRanges || '').trim();
        if (pdfPageRanges && files.some(function (f) { return f.kind === 'pdf' || referenceKindOf(f.name) === 'pdf'; })) params.pdfPageRanges = pdfPageRanges;
        genRef.current = { busy: true, error: '', stage: 0 };
        setGen({ busy: true, error: '', stage: 0 });
        try {
          const res = await rpc('generate_course', params);
          if (!res || !res.courseId) throw new RpcError('BAD_RESPONSE', t('生成结果缺少课程编号，请重试。'));
          if (!mountedRef.current) return;
          genRef.current = { busy: false, error: '', stage: 0 };
          setGen({ busy: false, error: '', stage: 0 });
          await refreshBoot({ silent: true });
          await openCourse(res.courseId, { enroll: false });
          if (!mountedRef.current) return;
          const opened = !!(sessionRef.current && sessionRef.current.course && sessionRef.current.course.id === res.courseId);
          if (!opened) return;
          const generation = res.generation || {};
          if (generation.mode === 'offline') notify('warn', t('本次使用了离线模板生成课程，请查看课程中的生成提示。'));
          else notify('success', t('课程已生成（{n} 课时），开始学习吧。', { n: arr(res.course && res.course.lessons).length }));
        } catch (e) {
          if (!mountedRef.current) return;
          const msg = (e && e.message) || t('生成失败，请稍后重试。');
          genRef.current = { busy: false, error: msg, stage: 0 };
          setGen({ busy: false, error: msg, stage: 0 });
          notify('error', t('生成失败：{msg}', { msg: msg }));
        }
      }, [notify, openCourse, refreshBoot]);

      useEffect(function () {
        if (!gen.busy) return undefined;
        const timer = setInterval(function () {
          setGen(function (prev) {
            if (!prev.busy) return prev;
            return Object.assign({}, prev, { stage: Math.min((Number(prev.stage) || 0) + 1, GEN_STAGES.length - 1) });
          });
        }, 1900);
        return function () { clearInterval(timer); };
      }, [gen.busy]);

      const loadDemo = useCallback(async function () {
        if (demoRef.current.busy) return;
        demoRef.current = { busy: true, error: '' };
        setDemo({ busy: true, error: '' });
        try {
          const res = await rpc('create_demo_course', {});
          if (!res || !res.courseId) throw new RpcError('BAD_RESPONSE', t('示例课数据不完整，请稍后重试。'));
          if (!mountedRef.current) return;
          demoRef.current = { busy: false, error: '' };
          setDemo({ busy: false, error: '' });
          await refreshBoot({ silent: true });
          await openCourse(res.courseId, { enroll: false });
          if (!mountedRef.current) return;
          const opened = !!(sessionRef.current && sessionRef.current.course && sessionRef.current.course.id === res.courseId);
          if (opened) notify('success', t('示例课已载入，开始学习吧。'));
        } catch (e) {
          if (!mountedRef.current) return;
          const msg = (e && e.message) || t('载入示例课失败，请稍后重试。');
          demoRef.current = { busy: false, error: msg };
          setDemo({ busy: false, error: msg });
          notify('error', t('载入示例课失败：{msg}', { msg: msg }));
        }
      }, [notify, openCourse, refreshBoot]);

      const deleteCourse = useCallback(async function (id) {
        await rpc('delete_course', { courseId: id });
        setBoot(function (prev) {
          if (!prev) return prev;
          const old = arr(prev.courses);
          const wasEnrolled = old.some(function (c) { return c.id === id && c.enrolled; });
          const courses = old.filter(function (c) { return c.id !== id; });
          let stats = prev.stats;
          if (stats) {
            stats = Object.assign({}, stats, {
              courseCount: Math.max(0, (Number(stats.courseCount) || 0) - 1),
              enrolledCount: Math.max(0, (Number(stats.enrolledCount) || 0) - (wasEnrolled ? 1 : 0)),
            });
          }
          return Object.assign({}, prev, { courses: courses, stats: stats, lastActiveCourseId: prev.lastActiveCourseId === id ? null : prev.lastActiveCourseId });
        });
        if (courseIdRef.current === id) {
          openSeq.current += 1;
          visitSeq.current += 1;
          courseIdRef.current = null;
          sessionRef.current = null;
          setCourseId(null); setSession(null); setSceneId(null); setSessionState('idle'); sceneIdRef.current = null;
        }
        setArchive(null); archiveRef.current = null; setArchiveError('');
        notify('success', t('课程已删除。'));
        refreshBoot({ silent: true });
        return true;
      }, [notify, refreshBoot]);

      const loadArchive = useCallback(async function () {
        const seq = ++archiveSeq.current;
        setArchiveLoading(true); setArchiveError('');
        try {
          const data = await rpc('get_archive', {});
          if (seq !== archiveSeq.current) return;
          const normalized = {
            evaluations: arr(data && data.evaluations).map(cleanEvaluation),
            attempts: arr(data && data.attempts).map(cleanAttempt),
            feedback: arr(data && data.feedback).map(function (f) { return f ? Object.assign({}, f, { comment: plainProse(f.comment) }) : f; }),
            stats: (data && data.stats) || {},
          };
          archiveRef.current = normalized;
          setArchive(normalized);
        } catch (e) {
          if (seq !== archiveSeq.current) return;
          const msg = (e && e.message) || t('学习档案加载失败，请稍后重试。');
          setArchiveError(msg);
          if (archiveRef.current) notify('error', t('学习档案刷新失败：{msg}', { msg: msg }));
        } finally {
          if (seq === archiveSeq.current && mountedRef.current) setArchiveLoading(false);
        }
      }, [notify]);

      const go = useCallback(function (next) {
        if (next === 'library') { setView('library'); refreshBoot({ silent: true }); }
        else if (next === 'workshop') setView('workshop');
        else if (next === 'archive') { setView('archive'); loadArchive(); }
        else if (next === 'classroom') { if (sessionRef.current) setView('classroom'); }
      }, [loadArchive, refreshBoot]);

      const openFromLibrary = useCallback(function (course) {
        if (!course || !course.id) return;
        openCourse(course.id, { enroll: course.enrolled === false });
      }, [openCourse]);

      const openArchiveEvaluation = useCallback(function (ev) {
        if (!ev || !ev.courseId) { notify('error', t('评估记录缺少课程信息，无法打开。')); return; }
        openCourse(ev.courseId, { landing: 'evaluation', seedReport: cleanEvaluation(ev) });
      }, [notify, openCourse]);

      const backToLibrary = useCallback(function () {
        setView('library');
        refreshBoot({ silent: true });
      }, [refreshBoot]);

      const topRefresh = useCallback(function () {
        refreshBoot({ silent: false });
        if (viewRef.current === 'archive') loadArchive();
      }, [loadArchive, refreshBoot]);

      const refreshModel = useCallback(function () { refreshBoot({ silent: false }); }, [refreshBoot]);
      const changeWorkshop = useCallback(function (patch) {
        setWorkshop(function (prev) {
          return Object.assign({}, prev, typeof patch === 'function' ? patch(prev) : patch);
        });
      }, []);

      const retryOpen = function () {
        openCourse(courseId, { landing: view === 'evaluation' ? 'evaluation' : 'classroom' });
      };

      let content = null;
      if (!boot) {
        content = bootState === 'error'
          ? h('div', { className: 'oma-gate' },
              h('div', { className: 'oma-gate-inner' },
                h('span', { className: 'oma-gate-mark' }, h(OpenMaicIcon, { size: 38 })),
                h('h2', { className: 'oma-gate-title' }, t('学堂暂时没有打开')),
                h('p', { className: 'oma-gate-text' }, bootError || t('无法连接 OpenMAIC 服务，请稍后重试。')),
                h(Btn, { variant: 'primary', icon: 'refresh', onClick: function () { refreshBoot({ initial: true }); } }, t('重新加载'))
              )
            )
          : h('div', { className: 'oma-gate' },
              h('div', { className: 'oma-gate-inner' },
                h('span', { className: 'oma-gate-mark' }, h(OpenMaicIcon, { size: 38 })),
                h(Spinner, { size: 22, label: t('正在加载…') }),
                h('p', { className: 'oma-gate-text' }, t('正在打开 OpenMAIC 学堂…'))
              )
            );
      } else if (view === 'classroom' || view === 'evaluation') {
        const loading = sessionState === 'loading' || (!session && sessionState === 'idle') || (session && session.course && session.course.id !== courseId);
        if (loading) {
          content = h('div', { className: 'oma-gate' },
            h('div', { className: 'oma-gate-inner' },
              h(Spinner, { size: 24, label: t('正在加载…') }),
              h('p', { className: 'oma-gate-text' }, view === 'evaluation' ? t('正在打开学情评估…') : t('正在打开课堂…')),
              h(Btn, { variant: 'ghost', size: 'sm', icon: 'arrowLeft', onClick: backToLibrary }, t('返回课程库'))
            )
          );
        } else if (sessionState === 'error' || !session) {
          content = h('div', { className: 'oma-gate' },
            h('div', { className: 'oma-gate-inner' },
              h('span', { className: 'oma-gate-mark' }, h(OpenMaicIcon, { size: 38 })),
              h('h2', { className: 'oma-gate-title' }, view === 'evaluation' ? t('评估暂时无法打开') : t('课堂暂时无法打开')),
              h('p', { className: 'oma-gate-text' }, sessionError || t('课程加载失败，请稍后重试。')),
              h('div', { className: 'oma-gate-actions' },
                h(Btn, { variant: 'primary', icon: 'refresh', onClick: retryOpen }, t('重试')),
                h(Btn, { variant: 'ghost', icon: 'arrowLeft', onClick: backToLibrary }, t('返回课程库'))
              )
            )
          );
        } else if (view === 'classroom') {
          content = h(ClassroomView, {
            key: courseId, session: session, sceneId: sceneId,
            onSelectScene: chooseScene, onEnterEvaluation: openEvaluation,
            onProgress: applyProgress, onAttempt: applyAttempt, onTutorMessages: updateTutorMessages,
            onBackToLibrary: backToLibrary, onRefreshModel: refreshModel,
            model: boot.model, refreshing: bootRefreshing, notify: notify,
          });
        } else {
          content = h(EvaluationView, {
            key: 'eval-' + courseId, session: session, evalState: evalState,
            onBack: function () { setView('classroom'); },
            onRegenerate: function () { runEvaluation(courseId); },
            onJumpLesson: jumpToLesson, onFeedbackSaved: updateFeedback, notify: notify,
          });
        }
      } else {
        let body = null;
        if (view === 'workshop') {
          body = h(WorkshopView, { boot: boot, draft: workshop, onChange: changeWorkshop, gen: gen, onGenerate: generate });
        } else if (view === 'archive') {
          body = h(ArchiveView, {
            boot: boot, archive: archive, loading: archiveLoading, error: archiveError,
            onRefresh: function () { loadArchive(); },
            onOpenEvaluation: openArchiveEvaluation,
            onGoLibrary: function () { go('library'); },
            onGoWorkshop: function () { go('workshop'); },
          });
        } else {
          body = h(LibraryView, {
            boot: boot, onOpen: openFromLibrary,
            onGoWorkshop: function () { go('workshop'); },
            onDemo: loadDemo, demo: demo, onDelete: deleteCourse,
          });
        }
        content = h(Shell, {
          boot: boot, view: view, onNavigate: go, onRefresh: topRefresh,
          refreshing: bootRefreshing || (view === 'archive' && archiveLoading),
        }, body);
      }

      return h('div', { className: 'oma-root' },
        h('style', { dangerouslySetInnerHTML: { __html: CSS } }),
        content,
        toast ? h(Toast, {
          key: toast.id, toast: toast,
          onClose: function () { setToast(function (prev) { return prev && prev.id === toast.id ? null : prev; }); },
        }) : null
      );
    }

    // ---------------------------------------------------------------------------
    // Styles — all selectors are .oma-* prefixed, rendered inside the component tree.
    // Colours only come from DSH theme tokens (var(--dsw-alias-*)), currentColor,
    // transparent, or color-mix() over those tokens.
    // ---------------------------------------------------------------------------
    const CSS = `
.oma-root, .oma-root *, .oma-root *::before, .oma-root *::after { box-sizing: border-box; }
.oma-root {
  position: relative; width: 100%; height: 100%; max-height: 100%; min-height: 0;
  display: flex; flex-direction: column; overflow: hidden; isolation: isolate;
  container-type: inline-size; container-name: oma;
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  /* DSH flips label-primary under body[data-ds-dark-theme]. Pair it with
     label-primary-foreground, the opaque foreground DSH uses on solid
     primary fills. Never use bg-base here: skins/wallpapers may override
     bg-base to transparent. This yields black-bg/white-text in light and
     white-bg/black-text in dark without any hard-coded colour. */
  --oma-solid-bg: var(--dsw-alias-label-primary);
  --oma-solid-fg: var(--dsw-alias-label-primary-foreground);
  --oma-solid-hover: color-mix(in srgb, var(--oma-solid-bg) 86%, var(--oma-solid-fg));
  font-family: inherit; font-size: 13px; line-height: 1.55; letter-spacing: 0; text-align: left;
  -webkit-font-smoothing: antialiased;
}
.oma-root h1, .oma-root h2, .oma-root h3, .oma-root h4, .oma-root p, .oma-root blockquote, .oma-root figure { margin: 0; }
.oma-root h1, .oma-root h2, .oma-root h3, .oma-root h4 { font-weight: 700; }
.oma-root ul, .oma-root ol { margin: 0; padding: 0; list-style: none; }
/* Keep this reset at zero specificity: a plain .oma-root button rule used
   to out-rank .oma-btn-primary and force its colour to inherit, which made
   the solid buttons white-on-white (dark) / black-on-black (light). */
.oma-root :where(button, input, textarea, select) { font: inherit; color: inherit; }
.oma-root button { cursor: pointer; }
.oma-root button:disabled { cursor: not-allowed; }
.oma-root a { color: var(--dsw-alias-brand-primary); }
.oma-root ::selection { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent); }
.oma-root button:focus-visible, .oma-root a:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.oma-root *::-webkit-scrollbar { width: 8px; height: 8px; }
.oma-root *::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--dsw-alias-label-secondary) 26%, transparent); border-radius: 999px; }
.oma-root *::-webkit-scrollbar-thumb:hover { background: color-mix(in srgb, var(--dsw-alias-label-secondary) 42%, transparent); }
.oma-root *::-webkit-scrollbar-track { background: transparent; }
.oma-icon { display: inline-block; flex: none; vertical-align: -0.18em; }
.oma-muted { color: var(--dsw-alias-label-secondary); }
.oma-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--dsw-alias-label-secondary) 34%, transparent) transparent; }

/* Spinner & buttons */
.oma-spinner { display: inline-block; flex: none; vertical-align: middle; border-radius: 50%; border: 2px solid color-mix(in srgb, currentColor 22%, transparent); border-top-color: currentColor; animation: oma-spin .8s linear infinite; }
.oma-is-busy .oma-icon { animation: oma-spin 1s linear infinite; }
.oma-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 34px; padding: 0 13px; border-radius: 10px; border: 1px solid transparent; background: transparent; color: var(--dsw-alias-label-primary); font-size: 13px; font-weight: 600; line-height: 1.2; white-space: nowrap; transition: background-color .16s ease, border-color .16s ease, box-shadow .16s ease, transform .16s ease, color .16s ease; }
.oma-btn-sm { min-height: 30px; padding: 0 10px; font-size: 12px; border-radius: 9px; gap: 5px; }
.oma-btn-lg { min-height: 42px; padding: 0 18px; font-size: 13.5px; border-radius: 12px; gap: 7px; }
.oma-btn-icon { padding: 0; width: 34px; min-width: 34px; }
.oma-btn-sm.oma-btn-icon { width: 30px; min-width: 30px; padding: 0; }
.oma-btn-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.oma-btn:disabled { opacity: .5; box-shadow: none; transform: none; }
.oma-btn-primary { background: var(--oma-solid-bg); color: var(--oma-solid-fg); border-color: var(--oma-solid-bg); box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 24%, transparent); }
.oma-btn-primary:hover:not(:disabled) { background: var(--oma-solid-hover); border-color: var(--oma-solid-hover); box-shadow: 0 5px 16px color-mix(in srgb, var(--dsw-alias-label-primary) 24%, transparent); transform: translateY(-1px); }
.oma-btn-primary:active:not(:disabled) { background: var(--oma-solid-bg); transform: translateY(0); box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 24%, transparent); }
.oma-btn-ghost { background: var(--dsw-alias-bg-layer-1); border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); }
.oma-btn-ghost:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, var(--dsw-alias-bg-layer-1)); border-color: color-mix(in srgb, var(--dsw-alias-label-secondary) 40%, var(--dsw-alias-border-l2)); }
.oma-btn-plain { background: transparent; border-color: transparent; color: var(--dsw-alias-label-secondary); }
.oma-btn-plain:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); color: var(--dsw-alias-label-primary); }
.oma-btn-soft { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent); }
.oma-btn-soft:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.oma-btn-success { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 13%, transparent); color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 32%, transparent); }
.oma-btn-success:disabled { opacity: 1; }
.oma-btn-danger { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 9%, transparent); color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 36%, transparent); }
.oma-btn-danger:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 16%, transparent); }

/* Inputs & form fields */
.oma-input { display: block; width: 100%; min-width: 0; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; padding: 8px 11px; font-size: 13px; line-height: 1.6; transition: border-color .15s ease, box-shadow .15s ease, background-color .15s ease; }
.oma-textarea { resize: vertical; min-height: 64px; }
.oma-input::placeholder { color: color-mix(in srgb, var(--dsw-alias-label-secondary) 72%, transparent); }
.oma-input:hover:not(:disabled) { border-color: color-mix(in srgb, var(--dsw-alias-label-secondary) 45%, var(--dsw-alias-border-l2)); }
.oma-input:focus { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); }
.oma-input:disabled { opacity: .6; cursor: not-allowed; background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, var(--dsw-alias-bg-base)); }
.oma-field { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.oma-field-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.oma-label { display: inline-flex; align-items: center; gap: 7px; font-size: 12.5px; font-weight: 650; color: var(--dsw-alias-label-primary); }
.oma-required { display: inline-flex; align-items: center; padding: 1px 6px; font-size: 10.5px; font-weight: 600; line-height: 1.5; border-radius: 999px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); }
.oma-field-hint { font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.oma-field-error { display: flex; align-items: flex-start; gap: 5px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-state-error-primary); }
.oma-field-error .oma-icon { margin-top: 2px; }
.oma-field-aside { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.oma-inline-error { display: flex; align-items: flex-start; gap: 6px; color: var(--dsw-alias-state-error-primary); font-size: 12.5px; line-height: 1.55; }
.oma-inline-error .oma-icon { margin-top: 2px; flex: none; }
.oma-warn-text { display: flex; align-items: flex-start; gap: 6px; color: var(--dsw-alias-state-warn-primary); font-size: 12px; line-height: 1.55; overflow-wrap: anywhere; }

/* Progress, avatars, badges, notices */
.oma-progress { position: relative; width: 100%; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent); overflow: hidden; }
.oma-progress-fill { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 78%, transparent), var(--dsw-alias-brand-primary)); transition: width .45s ease; }
.oma-progress-success .oma-progress-fill { background: var(--dsw-alias-state-success-primary); }
.oma-progress-warn .oma-progress-fill { background: var(--dsw-alias-state-warn-primary); }
.oma-avatar { display: inline-flex; align-items: center; justify-content: center; flex: none; border-radius: 50%; font-weight: 700; line-height: 1; letter-spacing: 0; user-select: none; }
.oma-avatar-brand { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); color: var(--dsw-alias-brand-primary); }
.oma-avatar-success { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 16%, transparent); color: var(--dsw-alias-state-success-primary); }
.oma-avatar-warn { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 16%, transparent); color: var(--dsw-alias-state-warn-primary); }
.oma-avatar-error { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, transparent); color: var(--dsw-alias-state-error-primary); }
.oma-avatar-idle { background: color-mix(in srgb, var(--dsw-alias-state-idle-primary) 18%, transparent); color: var(--dsw-alias-label-primary); }
.oma-stars { display: inline-flex; align-items: center; gap: 1px; color: color-mix(in srgb, var(--dsw-alias-label-secondary) 45%, transparent); }
.oma-star { display: inline-flex; }
.oma-star-on { color: var(--dsw-alias-state-warn-primary); }
.oma-badge { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 550; line-height: 1.5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.oma-badge-level { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent); }
.oma-badge-brand { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent); }
.oma-badge-warn { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 24%, transparent); }
.oma-badge-success { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 24%, transparent); }
.oma-notice { display: flex; align-items: flex-start; gap: 10px; padding: 11px 12px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); font-size: 12.5px; line-height: 1.6; color: var(--dsw-alias-label-primary); }
.oma-notice-icon { display: inline-flex; flex: none; margin-top: 1px; }
.oma-notice-body { flex: 1 1 auto; min-width: 0; }
.oma-notice-title { display: block; font-size: 12.5px; font-weight: 650; margin-bottom: 2px; }
.oma-notice-text { color: color-mix(in srgb, var(--dsw-alias-label-primary) 82%, var(--dsw-alias-label-secondary)); overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-notice-close { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 24px; height: 24px; border-radius: 7px; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); }
.oma-notice-close:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); color: var(--dsw-alias-label-primary); }
.oma-notice-info { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, var(--dsw-alias-bg-layer-1)); }
.oma-notice-info .oma-notice-icon { color: var(--dsw-alias-brand-primary); }
.oma-notice-success { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 7%, var(--dsw-alias-bg-layer-1)); }
.oma-notice-success .oma-notice-icon { color: var(--dsw-alias-state-success-primary); }
.oma-notice-warn { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, var(--dsw-alias-bg-layer-1)); }
.oma-notice-warn .oma-notice-icon { color: var(--dsw-alias-state-warn-primary); }
.oma-notice-error { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, var(--dsw-alias-bg-layer-1)); }
.oma-notice-error .oma-notice-icon { color: var(--dsw-alias-state-error-primary); }
.oma-panel { border: 1px solid var(--dsw-alias-border-l1); border-radius: 16px; background: var(--dsw-alias-bg-layer-1); }
.oma-panel + .oma-notice, .oma-notice + .oma-panel, .oma-notice + .oma-notice { margin-top: 12px; }
.oma-eval-container > .oma-notice { margin-top: 0; }

/* Empty states, loading, errors, toast, gate */
.oma-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 10px; padding: 46px 24px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 18px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 68%, transparent); }
.oma-empty-icon { display: inline-flex; align-items: center; justify-content: center; width: 58px; height: 58px; border-radius: 18px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); color: var(--dsw-alias-brand-primary); }
.oma-empty-title { font-size: 17px; font-weight: 700; }
.oma-empty-text { max-width: 480px; font-size: 13px; line-height: 1.75; color: var(--dsw-alias-label-secondary); }
.oma-empty-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 9px; margin-top: 6px; }
.oma-empty-inline { display: flex; align-items: flex-start; gap: 8px; padding: 14px 16px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 12px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.6; }
.oma-empty-inline .oma-icon { flex: none; margin-top: 2px; }
.oma-empty-panel { display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center; padding: 36px 20px; }
.oma-loading-panel { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 48px 20px; color: var(--dsw-alias-label-secondary); font-size: 13px; text-align: center; }
.oma-error-panel { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 10px; padding: 36px 22px; }
.oma-error-panel h3 { font-size: 16px; }
.oma-error-panel p { max-width: 520px; font-size: 13px; line-height: 1.7; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-error-icon { display: inline-flex; align-items: center; justify-content: center; width: 52px; height: 52px; border-radius: 16px; background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 11%, transparent); color: var(--dsw-alias-state-error-primary); }
.oma-error-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 4px; }
.oma-toast { position: absolute; z-index: 50; left: 50%; bottom: 20px; transform: translateX(-50%); max-width: min(560px, calc(100% - 28px)); display: flex; align-items: flex-start; gap: 8px; padding: 10px 10px 10px 13px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-label-primary); box-shadow: 0 12px 34px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent); font-size: 12.5px; line-height: 1.55; animation: oma-rise .22s ease both; }
.oma-toast-icon { display: inline-flex; flex: none; margin-top: 1px; }
.oma-toast-text { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
.oma-toast-close { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-secondary); }
.oma-toast-close:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); }
.oma-toast-success { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 34%, var(--dsw-alias-border-l2)); }
.oma-toast-success .oma-toast-icon { color: var(--dsw-alias-state-success-primary); }
.oma-toast-error { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 38%, var(--dsw-alias-border-l2)); }
.oma-toast-error .oma-toast-icon { color: var(--dsw-alias-state-error-primary); }
.oma-toast-warn { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 38%, var(--dsw-alias-border-l2)); }
.oma-toast-warn .oma-toast-icon { color: var(--dsw-alias-state-warn-primary); }
.oma-toast-info .oma-toast-icon { color: var(--dsw-alias-brand-primary); }
.oma-gate { flex: 1 1 auto; min-height: 0; display: flex; align-items: center; justify-content: center; padding: 24px; overflow-y: auto; }
.oma-gate-inner { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; max-width: 440px; padding: 28px 24px; }
.oma-gate-mark { display: inline-flex; align-items: center; justify-content: center; width: 64px; height: 64px; border-radius: 20px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); color: var(--dsw-alias-brand-primary); }
.oma-gate-title { font-size: 19px; font-weight: 700; }
.oma-gate-text { font-size: 13px; line-height: 1.7; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-gate-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 4px; }

/* Top bar */
.oma-topbar { flex: none; display: flex; align-items: center; flex-wrap: wrap; gap: 8px 14px; padding: 10px clamp(14px, 2.4vw, 28px); min-height: 58px; background: var(--dsw-alias-bg-base); border-bottom: 1px solid var(--dsw-alias-border-l1); }
.oma-brand { display: flex; align-items: center; gap: 9px; min-width: 0; flex: none; }
.oma-brand-mark { display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 11px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent); color: var(--dsw-alias-brand-primary); }
.oma-brand-copy { display: flex; flex-direction: column; line-height: 1.2; min-width: 0; }
.oma-brand-name { font-size: 14.5px; font-weight: 750; letter-spacing: .01em; color: var(--dsw-alias-label-primary); white-space: nowrap; }
.oma-brand-name-soft { font-weight: 650; color: var(--dsw-alias-label-secondary); }
.oma-brand-sub { font-size: 10.5px; color: var(--dsw-alias-label-secondary); margin-top: 3px; white-space: nowrap; letter-spacing: .02em; }
.oma-tabs { display: inline-flex; align-items: center; gap: 2px; padding: 3px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); min-width: 0; }
.oma-tab { display: inline-flex; align-items: center; gap: 6px; min-height: 30px; padding: 0 13px; border: 0; border-radius: 9px; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 12.5px; font-weight: 600; white-space: nowrap; transition: background-color .15s ease, color .15s ease, box-shadow .15s ease; }
.oma-tab:hover { color: var(--dsw-alias-label-primary); }
.oma-tab-active { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1); box-shadow: 0 1px 3px color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent); }
.oma-tab-active .oma-icon { color: var(--dsw-alias-brand-primary); }
.oma-topbar-right { display: flex; align-items: center; gap: 8px; margin-left: auto; min-width: 0; }
.oma-model-chip { display: inline-flex; align-items: center; gap: 6px; max-width: 270px; min-width: 0; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); font-size: 11.5px; font-weight: 550; line-height: 1.5; color: var(--dsw-alias-label-secondary); white-space: nowrap; overflow: hidden; }
.oma-model-dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-idle-primary) 18%, transparent); }
.oma-model-text { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.oma-model-chip-success { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, var(--dsw-alias-border-l1)); }
.oma-model-chip-success .oma-model-dot { background: var(--dsw-alias-state-success-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-success-primary) 18%, transparent); }
.oma-model-chip-warn { color: var(--dsw-alias-state-warn-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 32%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, var(--dsw-alias-bg-layer-1)); }
.oma-model-chip-warn .oma-model-dot { background: var(--dsw-alias-state-warn-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-warn-primary) 18%, transparent); }
.oma-model-chip-compact { max-width: 190px; font-size: 11px; padding: 3px 8px; }

/* Page frame & hero */
.oma-container { width: 100%; max-width: 1200px; margin: 0 auto; padding: 24px clamp(16px, 2.6vw, 32px) 48px; }
.oma-page-head { display: flex; flex-direction: column; gap: 9px; margin: 4px 0 20px; }
.oma-page-head-row { flex-direction: row; align-items: flex-end; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
.oma-eyebrow { display: inline-flex; align-items: center; gap: 6px; align-self: flex-start; max-width: 100%; color: var(--dsw-alias-brand-primary); font-size: 11px; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; line-height: 1.5; }
.oma-eyebrow-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; flex: none; }
.oma-eyebrow-plain { letter-spacing: .06em; }
.oma-page-title { font-size: clamp(23px, 2.6vw, 30px); line-height: 1.28; font-weight: 750; letter-spacing: -0.015em; }
.oma-page-sub { max-width: 720px; font-size: 13px; line-height: 1.75; color: var(--dsw-alias-label-secondary); }
.oma-hero { position: relative; overflow: hidden; display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr); align-items: center; gap: 20px; padding: clamp(24px, 3.2vw, 40px); border-radius: 22px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, var(--dsw-alias-border-l1)); background: linear-gradient(135deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, var(--dsw-alias-bg-layer-1)) 0%, var(--dsw-alias-bg-layer-1) 58%); box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); }
.oma-hero::before { content: ""; position: absolute; width: 360px; height: 360px; right: -120px; top: -180px; border-radius: 50%; background: radial-gradient(circle, color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent) 0%, transparent 68%); pointer-events: none; }
.oma-hero-copy { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.oma-hero-title { font-size: clamp(26px, 3.3vw, 38px); line-height: 1.22; letter-spacing: -0.025em; font-weight: 780; }
.oma-hero-accent { background: linear-gradient(92deg, var(--dsw-alias-brand-primary), color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, var(--dsw-alias-label-primary))); -webkit-background-clip: text; background-clip: text; color: transparent; }
.oma-hero-sub { max-width: 54ch; font-size: 13.5px; line-height: 1.8; color: var(--dsw-alias-label-secondary); }
.oma-hero-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; margin-top: 2px; }
.oma-hero-error { margin-top: 2px; }
.oma-hero-next { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.oma-hero-next .oma-icon { color: var(--dsw-alias-brand-primary); }
.oma-hero-art { position: relative; z-index: 1; min-height: 240px; display: flex; align-items: center; justify-content: center; }
.oma-hero-orb { position: absolute; border-radius: 50%; filter: blur(2px); }
.oma-hero-orb-a { width: 180px; height: 180px; right: 8%; top: 2%; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }
.oma-hero-orb-b { width: 120px; height: 120px; left: 0; bottom: 0; background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); }
.oma-hero-board { position: relative; width: min(300px, 100%); padding: 20px 20px 18px; border-radius: 18px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, var(--dsw-alias-border-l1)); background: var(--dsw-alias-bg-layer-1); box-shadow: 0 18px 44px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent), 0 2px 4px color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); transform: rotate(-2.5deg); animation: oma-float 7s ease-in-out infinite; }
.oma-hero-board-top { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--dsw-alias-label-secondary); letter-spacing: .04em; }
.oma-hero-board-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-brand-primary); }
.oma-hero-board-title { margin-top: 14px; font-size: 22px; line-height: 1.35; font-weight: 750; letter-spacing: -0.015em; }
.oma-hero-board-row { display: flex; flex-direction: column; gap: 8px; margin-top: 18px; }
.oma-hero-board-line { height: 7px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent); display: block; }
.oma-hero-board-foot { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 20px; }
.oma-hero-board-chip { padding: 3px 9px; border-radius: 999px; font-size: 10.5px; color: var(--dsw-alias-label-secondary); border: 1px solid var(--dsw-alias-border-l1); }
.oma-hero-board-chip-on { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent); }
.oma-hero-float { position: absolute; display: inline-flex; align-items: center; gap: 6px; padding: 7px 11px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); box-shadow: 0 8px 22px color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent); font-size: 11.5px; font-weight: 600; white-space: nowrap; color: var(--dsw-alias-label-primary); }
.oma-hero-float .oma-icon { color: var(--dsw-alias-brand-primary); }
.oma-hero-float-1 { top: 8px; right: 0; animation: oma-float-alt 6s ease-in-out infinite; }
.oma-hero-float-2 { bottom: 12px; left: 4px; animation: oma-float-alt 7.5s ease-in-out infinite; }

/* Stats, section headers */
.oma-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 11px; margin-top: 14px; }
.oma-stat { display: flex; align-items: flex-start; gap: 10px; padding: 13px 14px; border-radius: 14px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); min-width: 0; }
.oma-stat-icon { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; flex: none; border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent); color: var(--dsw-alias-brand-primary); }
.oma-stat-body { min-width: 0; flex: 1; }
.oma-stat-value { display: flex; align-items: baseline; gap: 4px; min-width: 0; }
.oma-stat-value strong { font-size: 21px; line-height: 1.15; font-weight: 750; letter-spacing: -0.01em; font-variant-numeric: tabular-nums; }
.oma-stat-unit { font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.oma-stat-label { font-size: 12px; color: var(--dsw-alias-label-secondary); margin-top: 1px; }
.oma-stat-sub { font-size: 10.5px; color: color-mix(in srgb, var(--dsw-alias-label-secondary) 78%, transparent); margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oma-section-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin: 26px 2px 12px; }
.oma-section-title { display: inline-flex; align-items: center; gap: 8px; font-size: 17px; font-weight: 700; letter-spacing: -0.005em; }
.oma-section-note { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.oma-count { display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 20px; padding: 0 7px; border-radius: 999px; font-size: 11px; font-weight: 650; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); }

/* Course cards */
.oma-course-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 13px; }
.oma-course { display: flex; flex-direction: column; gap: 9px; min-width: 0; padding: 17px 18px 15px; border-radius: 16px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); cursor: pointer; transition: border-color .18s ease, box-shadow .18s ease, transform .18s ease; }
.oma-course:hover { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 32%, var(--dsw-alias-border-l1)); box-shadow: 0 12px 30px color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent); transform: translateY(-2px); }
.oma-course-confirming { cursor: default; border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 36%, var(--dsw-alias-border-l1)); }
.oma-course-confirming:hover { transform: none; box-shadow: none; border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 36%, var(--dsw-alias-border-l1)); }
.oma-course-tags { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
.oma-course-title { display: block; width: 100%; text-align: left; padding: 0; border: 0; background: transparent; color: var(--dsw-alias-label-primary); font-size: 17px; font-weight: 700; line-height: 1.4; letter-spacing: -0.005em; overflow-wrap: anywhere; }
.oma-course-title:hover { color: var(--dsw-alias-brand-primary); }
.oma-course-sub { color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.65; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.oma-course-meta { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.oma-course-meta > span { display: inline-flex; align-items: center; gap: 4px; }
.oma-course-meta .oma-icon { color: color-mix(in srgb, var(--dsw-alias-label-secondary) 85%, transparent); }
.oma-course-progress { display: flex; flex-direction: column; gap: 6px; margin-top: 2px; }
.oma-course-progress-head { display: flex; align-items: baseline; justify-content: space-between; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.oma-course-progress-head strong { font-size: 13px; color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; }
.oma-course-progress-foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 3px 10px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.oma-course-foot { display: flex; flex-direction: column; gap: 3px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.oma-course-foot > span { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }
.oma-course-next { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oma-course-foot .oma-icon { flex: none; }
.oma-course-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 5px; padding-top: 11px; border-top: 1px solid var(--dsw-alias-border-l1); }
.oma-course-delete { margin-left: auto; color: var(--dsw-alias-state-error-primary); }
.oma-course-confirm { display: flex; flex-direction: column; gap: 8px; margin-top: 5px; padding: 11px 12px; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 6%, transparent); }
.oma-course-confirm-text { display: flex; align-items: flex-start; gap: 7px; font-size: 12px; line-height: 1.6; color: var(--dsw-alias-label-primary); }
.oma-course-confirm-text .oma-icon { color: var(--dsw-alias-state-error-primary); margin-top: 2px; flex: none; }
.oma-course-confirm-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 7px; }

/* Workshop */
.oma-workshop-grid { display: grid; grid-template-columns: minmax(0, 1fr) 296px; align-items: start; gap: 16px; }
.oma-workshop-form { display: flex; flex-direction: column; gap: 16px; padding: clamp(16px, 2.2vw, 24px); min-width: 0; }
.oma-form-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 16px; }
.oma-workshop-submit { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding-top: 16px; border-top: 1px solid var(--dsw-alias-border-l1); }
.oma-workshop-hint { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); max-width: 360px; line-height: 1.55; }
.oma-workshop-hint .oma-icon { flex: none; }
.oma-workshop-aside { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.oma-tip-card { padding: 16px 16px 14px; }
.oma-tip-title { display: flex; align-items: center; gap: 7px; font-size: 13px; font-weight: 700; }
.oma-tip-title .oma-icon { color: var(--dsw-alias-brand-primary); }
.oma-tip-list, .oma-tip-steps { display: flex; flex-direction: column; gap: 11px; margin-top: 12px; }
.oma-tip-list li { display: flex; align-items: flex-start; gap: 9px; }
.oma-tip-no { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; margin-top: 1px; border-radius: 7px; font-size: 10px; font-weight: 700; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); font-variant-numeric: tabular-nums; }
.oma-tip-list strong, .oma-tip-steps strong { display: block; font-size: 12.5px; font-weight: 650; }
.oma-tip-list p, .oma-tip-steps p { margin-top: 2px; font-size: 11.5px; line-height: 1.65; color: var(--dsw-alias-label-secondary); }
.oma-tip-steps li { display: flex; align-items: flex-start; gap: 9px; }
.oma-tip-step-icon { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 8px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent); color: var(--dsw-alias-brand-primary); }
.oma-seg { display: flex; align-items: stretch; gap: 2px; padding: 3px; border-radius: 11px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); width: 100%; }
.oma-seg-opt { flex: 1 1 0; min-width: 0; min-height: 29px; padding: 3px 6px; border: 1px solid transparent; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 12.5px; font-weight: 550; line-height: 1.35; white-space: normal; transition: background-color .15s ease, color .15s ease, box-shadow .15s ease; }
.oma-seg-opt:hover:not(:disabled) { color: var(--dsw-alias-label-primary); }
.oma-seg-active { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1); font-weight: 650; box-shadow: 0 1px 3px color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent), inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); }
.oma-seg-opt:disabled { opacity: .55; }
.oma-source { border-top: 1px dashed var(--dsw-alias-border-l1); padding-top: 12px; display: flex; flex-direction: column; gap: 9px; }
.oma-source-toggle { display: inline-flex; align-items: center; gap: 7px; align-self: flex-start; padding: 4px 7px; margin-left: -7px; border: 0; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-primary); font-size: 12.5px; font-weight: 650; }
.oma-source-toggle:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); }
.oma-source-optional { padding: 1px 6px; border-radius: 999px; font-size: 10.5px; font-weight: 550; color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); }
.oma-source-caret { color: var(--dsw-alias-label-secondary); }
.oma-source-body { display: flex; flex-direction: column; gap: 8px; animation: oma-fade .2s ease both; }
.oma-select { appearance: auto; cursor: pointer; padding-right: 26px; }
.oma-select:disabled { cursor: not-allowed; }
.oma-visually-hidden { position: absolute !important; width: 1px !important; height: 1px !important; padding: 0 !important; margin: -1px !important; overflow: hidden !important; clip: rect(0, 0, 0, 0) !important; white-space: nowrap !important; border: 0 !important; }
.oma-file-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.oma-file-limit { flex: 1 1 200px; min-width: 0; font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.oma-pdf-focus { margin-top: 10px; }
.oma-file-list { display: flex; flex-direction: column; gap: 6px; }
.oma-file-item { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 6px 7px 6px 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 64%, var(--dsw-alias-bg-layer-1)); }
.oma-file-kind { flex: none; display: inline-flex; align-items: center; justify-content: center; min-width: 44px; padding: 2px 6px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-size: 9.5px; font-weight: 750; letter-spacing: .04em; line-height: 1.5; }
.oma-file-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 550; }
.oma-file-size { flex: none; font-size: 10.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; font-variant-numeric: tabular-nums; }
.oma-file-remove { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 25px; height: 25px; padding: 0; border: 1px solid transparent; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-secondary); }
.oma-file-remove:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); color: var(--dsw-alias-label-primary); }
.oma-file-remove:disabled { opacity: .45; }
.oma-file-empty { margin: 0; font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.oma-file-error { display: flex; align-items: flex-start; gap: 5px; margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
.oma-file-error .oma-icon { flex: none; margin-top: 2px; }
.oma-file-note { display: flex; align-items: flex-start; gap: 5px; margin: 0; font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.oma-file-note .oma-icon { flex: none; margin-top: 2px; }
.oma-gen { display: flex; flex-direction: column; gap: 12px; padding: 15px 16px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, var(--dsw-alias-border-l1)); background: linear-gradient(160deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1)); }
.oma-gen-head { display: flex; align-items: center; gap: 11px; }
.oma-gen-orb { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 38px; height: 38px; border-radius: 12px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); animation: oma-breathe 1.8s ease-in-out infinite; }
.oma-gen-title { display: block; font-size: 13.5px; font-weight: 700; }
.oma-gen-sub { margin-top: 2px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
.oma-gen-stages { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.oma-gen-stage { display: flex; align-items: flex-start; gap: 8px; padding: 9px 9px; border-radius: 11px; border: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-bg-base) 60%, transparent); opacity: .62; transition: opacity .25s ease, border-color .25s ease, background-color .25s ease; min-width: 0; }
.oma-gen-dot { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; margin-top: 1px; border-radius: 50%; border: 1.5px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-state-success-primary); }
.oma-gen-stage-copy { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.oma-gen-stage-copy strong { font-size: 12px; font-weight: 650; line-height: 1.4; }
.oma-gen-stage-copy span { font-size: 10.5px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }
.oma-gen-stage-active { opacity: 1; border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-1)); }
.oma-gen-stage-active .oma-gen-dot { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }
.oma-gen-dot-core { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-brand-primary); animation: oma-pulse 1.1s ease-in-out infinite; }
.oma-gen-stage-done { opacity: 1; border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, var(--dsw-alias-border-l1)); }
.oma-gen-stage-done .oma-gen-dot { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); }
.oma-gen-bar { position: relative; height: 5px; border-radius: 999px; overflow: hidden; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.oma-gen-bar-fill { position: absolute; top: 0; bottom: 0; left: -45%; width: 42%; border-radius: inherit; background: linear-gradient(90deg, transparent, var(--dsw-alias-brand-primary), transparent); animation: oma-shimmer 1.5s ease-in-out infinite; }
.oma-gen-foot { font-size: 11.5px; line-height: 1.6; color: var(--dsw-alias-label-secondary); }

/* Archive */
.oma-archive-section { margin-top: 22px; }
.oma-archive-section .oma-section-head { margin-top: 0; }
.oma-eval-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 12px; }
.oma-eval-card { display: flex; align-items: stretch; gap: 14px; width: 100%; text-align: left; padding: 15px 16px; border-radius: 16px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: inherit; transition: border-color .18s ease, box-shadow .18s ease, transform .18s ease; }
.oma-eval-card:hover { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 34%, var(--dsw-alias-border-l1)); box-shadow: 0 10px 26px color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); transform: translateY(-2px); }
.oma-eval-card-score { flex: none; display: flex; flex-direction: column; align-items: center; justify-content: center; width: 68px; min-height: 68px; border-radius: 16px; background: color-mix(in srgb, currentColor 9%, transparent); border: 1px solid color-mix(in srgb, currentColor 24%, transparent); }
.oma-eval-card-score strong { font-size: 22px; font-weight: 750; line-height: 1.1; font-variant-numeric: tabular-nums; }
.oma-eval-card-score span { font-size: 10px; opacity: .75; margin-top: 2px; }
.oma-eval-card-main { display: flex; flex-direction: column; gap: 6px; min-width: 0; flex: 1; }
.oma-eval-card-top { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.oma-eval-card-title { font-size: 14px; font-weight: 700; overflow-wrap: anywhere; }
.oma-eval-card-summary { font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-secondary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.oma-eval-card-foot { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px 10px; margin-top: auto; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.oma-linklike { display: inline-flex; align-items: center; gap: 3px; color: var(--dsw-alias-brand-primary); font-weight: 600; white-space: nowrap; }
.oma-level-excellent { color: var(--dsw-alias-state-success-primary); }
.oma-level-good { color: var(--dsw-alias-brand-primary); }
.oma-level-developing { color: var(--dsw-alias-state-warn-primary); }
.oma-level-starting { color: var(--dsw-alias-state-idle-primary); }
.oma-level-chip { display: inline-flex; align-items: center; padding: 2px 9px; border-radius: 999px; border: 1px solid color-mix(in srgb, currentColor 30%, transparent); background: color-mix(in srgb, currentColor 9%, transparent); font-size: 11px; font-weight: 700; line-height: 1.5; white-space: nowrap; }
.oma-attempts { display: flex; flex-direction: column; gap: 8px; }
.oma-attempt { border-radius: 13px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); overflow: hidden; transition: border-color .16s ease; }
.oma-attempt-open { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 26%, var(--dsw-alias-border-l1)); }
.oma-attempt-head { display: flex; align-items: center; gap: 10px; width: 100%; padding: 11px 13px; border: 0; background: transparent; text-align: left; color: inherit; }
.oma-attempt-head:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, transparent); }
.oma-attempt-state { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); color: var(--dsw-alias-label-secondary); }
.oma-attempt-state-ok { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); color: var(--dsw-alias-state-success-primary); }
.oma-attempt-state-bad { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); color: var(--dsw-alias-state-warn-primary); }
.oma-attempt-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.oma-attempt-main strong { font-size: 12.5px; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oma-attempt-main span { font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oma-attempt-score { flex: none; display: flex; flex-direction: column; align-items: flex-end; line-height: 1.3; }
.oma-attempt-score strong { font-size: 12.5px; font-weight: 700; font-variant-numeric: tabular-nums; }
.oma-attempt-score em { font-style: normal; font-size: 11px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.oma-attempt-date { flex: none; min-width: 62px; text-align: right; font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.oma-attempt-caret { flex: none; color: var(--dsw-alias-label-secondary); transition: transform .18s ease; }
.oma-attempt-caret-open { transform: rotate(180deg); }
.oma-attempt-body { display: flex; flex-direction: column; gap: 10px; padding: 12px 13px 13px 53px; border-top: 1px dashed var(--dsw-alias-border-l1); animation: oma-fade .2s ease both; }
.oma-kv { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.oma-kv > span, .oma-kv-label { font-size: 11px; font-weight: 650; color: var(--dsw-alias-label-secondary); letter-spacing: .02em; }
.oma-kv p { font-size: 12.5px; line-height: 1.7; overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-chip-row { display: flex; flex-wrap: wrap; gap: 5px; }
.oma-attempt-meta { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.oma-criteria-list { display: flex; flex-direction: column; gap: 7px; }
.oma-criteria-list li { display: flex; align-items: flex-start; gap: 7px; font-size: 12px; line-height: 1.55; }
.oma-criteria-list li > .oma-icon { flex: none; margin-top: 2px; }
.oma-criteria-list li > div { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.oma-criteria-list strong { font-weight: 650; }
.oma-criteria-list span { color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.oma-criteria-met > .oma-icon { color: var(--dsw-alias-state-success-primary); }
.oma-criteria-miss > .oma-icon { color: var(--dsw-alias-label-secondary); }
.oma-feedback-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 270px), 1fr)); gap: 11px; }
.oma-feedback-card { padding: 14px 15px; display: flex; flex-direction: column; gap: 6px; }
.oma-feedback-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.oma-feedback-head strong { font-size: 13px; font-weight: 650; overflow-wrap: anywhere; }
.oma-feedback-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 9px; }
.oma-feedback-date { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.oma-feedback-text { font-size: 12.5px; line-height: 1.7; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; white-space: pre-wrap; }

/* Classroom frame & outline */
.oma-class-head { flex: none; display: flex; align-items: center; flex-wrap: wrap; gap: 8px 13px; padding: 9px clamp(14px, 2.2vw, 26px); background: var(--dsw-alias-bg-layer-1); border-bottom: 1px solid var(--dsw-alias-border-l1); }
.oma-class-back { flex: none; }
.oma-class-title { display: flex; flex-direction: column; gap: 1px; min-width: 140px; flex: 1 1 200px; }
.oma-class-eyebrow { font-size: 10.5px; font-weight: 650; letter-spacing: .06em; color: var(--dsw-alias-brand-primary); line-height: 1.5; }
.oma-class-course-title { font-size: 15.5px; font-weight: 700; line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; letter-spacing: -0.005em; }
.oma-class-progress { flex: 0 1 210px; min-width: 140px; display: flex; flex-direction: column; gap: 5px; }
.oma-class-progress-head { display: flex; align-items: baseline; justify-content: space-between; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.oma-class-progress-head strong { font-size: 12px; color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; }
.oma-class-head-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin-left: auto; }
.oma-class-body { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: 222px minmax(0, 1fr) 334px; align-items: stretch; gap: 14px; padding: 14px clamp(14px, 2.2vw, 26px) 18px; overflow: hidden; }
.oma-class-mobilebar { display: none; }
.oma-mobile-btn { display: inline-flex; align-items: center; gap: 6px; padding: 7px 11px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 600; }
.oma-mobile-pos { color: var(--dsw-alias-label-secondary); font-weight: 500; font-size: 11px; }
.oma-outline { display: flex; flex-direction: column; min-height: 0; overflow: hidden; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 15px; padding: 12px 10px 10px; }
.oma-outline-head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 5px 9px; }
.oma-outline-head strong { font-size: 13px; font-weight: 700; }
.oma-outline-count { font-size: 10.5px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.oma-outline-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; padding-right: 2px; scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--dsw-alias-label-secondary) 30%, transparent) transparent; }
.oma-outline-lesson + .oma-outline-lesson { margin-top: 11px; padding-top: 10px; border-top: 1px dashed var(--dsw-alias-border-l1); }
.oma-outline-lesson-head { display: flex; flex-direction: column; gap: 1px; padding: 0 5px 6px; }
.oma-outline-lesson-no { font-size: 10px; font-weight: 650; color: var(--dsw-alias-brand-primary); letter-spacing: .04em; }
.oma-outline-lesson-title { font-size: 12px; font-weight: 650; line-height: 1.45; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.oma-outline-scenes { display: flex; flex-direction: column; gap: 2px; }
.oma-outline-item { position: relative; display: flex; align-items: flex-start; gap: 7px; width: 100%; padding: 6px 8px 6px 7px; border: 0; border-radius: 9px; background: transparent; text-align: left; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.5; transition: background-color .14s ease, color .14s ease; }
.oma-outline-item:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); }
.oma-outline-item-icon { flex: none; display: inline-flex; margin-top: 1px; color: color-mix(in srgb, var(--dsw-alias-label-secondary) 80%, transparent); }
.oma-outline-item-done .oma-outline-item-icon { color: var(--dsw-alias-state-success-primary); }
.oma-outline-item-title { flex: 1; min-width: 0; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.oma-outline-item-current { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); box-shadow: inset 2px 0 0 var(--dsw-alias-brand-primary); font-weight: 650; }
.oma-outline-item-current:hover { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }
.oma-outline-item-current .oma-outline-item-icon { color: var(--dsw-alias-brand-primary); }
.oma-outline-item-ping { flex: none; width: 6px; height: 6px; margin-top: 6px; border-radius: 50%; background: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); }
.oma-stage-col { min-width: 0; min-height: 0; overflow-y: auto; overflow-x: hidden; display: flex; flex-direction: column; gap: 11px; padding-right: 2px; scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--dsw-alias-label-secondary) 32%, transparent) transparent; }
.oma-stage-col > * { flex: none; }

/* Stage & scene header */
.oma-stage-panel { min-width: 0; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 17px; padding: clamp(18px, 2.2vw, 28px); box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); animation: oma-fade-up .24s ease both; }
.oma-scene-top { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
.oma-type-badge { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 650; line-height: 1.5; white-space: nowrap; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent); }
.oma-type-quiz { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 24%, transparent); }
.oma-type-discussion { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 24%, transparent); }
.oma-type-project { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 22%, transparent); }
.oma-lesson-tag { font-size: 11.5px; color: var(--dsw-alias-label-secondary); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.oma-scene-pos { margin-left: auto; font-size: 11.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; font-variant-numeric: tabular-nums; }
.oma-scene-title { margin-top: 16px; font-size: clamp(20px, 2.2vw, 25px); line-height: 1.4; font-weight: 730; letter-spacing: -0.015em; overflow-wrap: anywhere; }
.oma-subhead { display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 700; color: var(--dsw-alias-label-primary); }
.oma-subhead .oma-icon { color: var(--dsw-alias-brand-primary); }

/* Slide */
.oma-slide-eyebrow { margin-top: 16px; font-size: 11.5px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--dsw-alias-brand-primary); }
.oma-slide-eyebrow + .oma-slide-title { margin-top: 6px; }
.oma-slide-title { margin-top: 16px; font-size: clamp(23px, 2.7vw, 31px); line-height: 1.3; font-weight: 760; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.oma-bullets { display: flex; flex-direction: column; gap: 11px; margin-top: 18px; }
.oma-bullets li { display: flex; align-items: flex-start; gap: 10px; }
.oma-bullet-no { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; margin-top: 1px; border-radius: 8px; font-size: 10.5px; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.oma-bullets p { font-size: 13.5px; line-height: 1.75; overflow-wrap: anywhere; }
.oma-teacher-card { margin-top: 20px; padding: 14px 15px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, var(--dsw-alias-border-l1)); background: linear-gradient(150deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-2)), var(--dsw-alias-bg-layer-2)); display: flex; flex-direction: column; gap: 10px; }
.oma-teacher-head { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
.oma-teacher-avatar { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; border-radius: 50%; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); color: var(--dsw-alias-brand-primary); font-size: 15px; font-weight: 700; }
.oma-teacher-id { display: flex; flex-direction: column; min-width: 0; flex: 1 1 140px; line-height: 1.35; }
.oma-teacher-id strong { font-size: 12.5px; font-weight: 700; }
.oma-teacher-id span { font-size: 11px; color: var(--dsw-alias-label-secondary); margin-top: 2px; overflow-wrap: anywhere; }
.oma-speak-btn { flex: none; }
.oma-speak-on { color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, var(--dsw-alias-border-l2)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); }
.oma-teacher-say { font-size: 13px; line-height: 1.8; overflow-wrap: anywhere; white-space: pre-wrap; color: color-mix(in srgb, var(--dsw-alias-label-primary) 92%, var(--dsw-alias-label-secondary)); }
.oma-board { margin-top: 14px; padding: 15px 17px 16px; border-radius: 14px; border: 1px solid var(--dsw-alias-border-l2); background-color: var(--dsw-alias-bg-layer-2); background-image: radial-gradient(color-mix(in srgb, var(--dsw-alias-label-secondary) 13%, transparent) 1px, transparent 1.2px); background-size: 16px 16px; box-shadow: inset 0 0 0 4px color-mix(in srgb, var(--dsw-alias-bg-layer-1) 50%, transparent); }
.oma-board-head { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; }
.oma-board-label { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 650; color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 75%, transparent); border: 1px solid var(--dsw-alias-border-l1); }
.oma-board-title { font-size: 14px; font-weight: 700; overflow-wrap: anywhere; }
.oma-board-points { display: flex; flex-direction: column; gap: 7px; margin-top: 10px; padding-top: 10px; border-top: 1px dashed var(--dsw-alias-border-l2); }
.oma-board-points li { display: flex; align-items: flex-start; gap: 8px; }
.oma-board-dash { flex: none; color: var(--dsw-alias-brand-primary); font-weight: 700; line-height: 1.7; }
.oma-board-points p { font-size: 12.5px; line-height: 1.75; overflow-wrap: anywhere; }

/* Quiz */
.oma-quiz-badges { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin-top: 13px; }
.oma-quiz-best { margin-left: auto; }
.oma-quiz-prompt { margin-top: 9px; font-size: 14.5px; line-height: 1.75; font-weight: 550; overflow-wrap: anywhere; color: color-mix(in srgb, var(--dsw-alias-label-primary) 94%, var(--dsw-alias-label-secondary)); white-space: pre-wrap; }
.oma-quiz-form { display: flex; flex-direction: column; gap: 12px; margin-top: 14px; }
.oma-options { display: flex; flex-direction: column; gap: 8px; }
.oma-option { display: flex; align-items: flex-start; gap: 10px; padding: 11px 12px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); cursor: pointer; transition: border-color .15s ease, background-color .15s ease, box-shadow .15s ease; }
.oma-option:hover { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 42%, var(--dsw-alias-border-l2)); }
.oma-option-checked { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-base)); box-shadow: inset 0 0 0 1px var(--dsw-alias-brand-primary); }
.oma-option-disabled { cursor: progress; opacity: .72; }
.oma-option-input { flex: none; width: 16px; height: 16px; margin: 3px 0 0; accent-color: var(--dsw-alias-brand-primary); }
.oma-option-id { flex: none; display: inline-flex; align-items: center; justify-content: center; min-width: 24px; height: 24px; padding: 0 5px; border-radius: 7px; font-size: 11px; font-weight: 700; color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); }
.oma-option-checked .oma-option-id { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }
.oma-option-text { flex: 1; min-width: 0; font-size: 13.5px; line-height: 1.65; overflow-wrap: anywhere; padding-top: 1px; }
.oma-quiz-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 9px; padding-top: 4px; }
.oma-quiz-hint { font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); max-width: 400px; }
.oma-result { margin-top: 16px; padding: 16px; border-radius: 15px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); display: flex; flex-direction: column; gap: 11px; animation: oma-fade-up .24s ease both; }
.oma-result-ok { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 5%, var(--dsw-alias-bg-layer-1)); }
.oma-result-bad { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 36%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 5%, var(--dsw-alias-bg-layer-1)); }
.oma-result-neutral { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 26%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 4%, var(--dsw-alias-bg-layer-1)); }
.oma-result-head { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.oma-result-score { flex: none; display: flex; align-items: baseline; gap: 3px; min-width: 104px; }
.oma-result-score strong { font-size: 34px; line-height: 1; font-weight: 780; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
.oma-result-score span { font-size: 13px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.oma-result-score em { font-style: normal; margin-left: 4px; padding: 2px 7px; border-radius: 999px; font-size: 11.5px; font-weight: 700; font-variant-numeric: tabular-nums; background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-primary); }
.oma-result-ok .oma-result-score strong, .oma-result-ok .oma-result-badge { color: var(--dsw-alias-state-success-primary); }
.oma-result-bad .oma-result-score strong, .oma-result-bad .oma-result-badge { color: var(--dsw-alias-state-warn-primary); }
.oma-result-badge { display: inline-flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 700; line-height: 1.45; }
.oma-result-titlewrap { flex: 1 1 200px; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.oma-result-sub { display: flex; flex-wrap: wrap; gap: 2px 12px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.oma-result-answer { display: flex; flex-direction: column; gap: 3px; padding: 10px 12px; border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 70%, transparent); border: 1px solid var(--dsw-alias-border-l1); }
.oma-result-answer p { font-size: 12.5px; line-height: 1.7; overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-result-block { display: flex; flex-direction: column; gap: 5px; }
.oma-result-block h3 { font-size: 12px; font-weight: 700; color: var(--dsw-alias-label-secondary); letter-spacing: .03em; }
.oma-result-block p { font-size: 13px; line-height: 1.75; overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-result-block .oma-criteria-list { padding: 8px 10px; border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 65%, transparent); border: 1px solid var(--dsw-alias-border-l1); }
.oma-result-gaps { display: flex; flex-direction: column; gap: 5px; }
.oma-result-explain { padding: 12px 13px; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)); }
.oma-result-explain h3 { display: flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 700; color: var(--dsw-alias-brand-primary); }
.oma-result-explain p { margin-top: 5px; font-size: 13px; line-height: 1.8; overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-result-ref { display: flex; flex-direction: column; gap: 4px; padding: 11px 13px; border-radius: 12px; border: 1px dashed var(--dsw-alias-border-l2); }
.oma-result-ref p { font-size: 12.5px; line-height: 1.75; overflow-wrap: anywhere; white-space: pre-wrap; color: color-mix(in srgb, var(--dsw-alias-label-primary) 88%, var(--dsw-alias-label-secondary)); }
.oma-result-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 2px; }
.oma-result-note { font-size: 11.5px; color: var(--dsw-alias-label-secondary); line-height: 1.55; }

/* Discussion */
.oma-discussion-context { margin-top: 14px; padding: 11px 14px; border-left: 3px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 58%, transparent); border-radius: 0 11px 11px 0; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, transparent); }
.oma-quote-label { display: block; font-size: 10.5px; font-weight: 700; letter-spacing: .06em; color: var(--dsw-alias-brand-primary); margin-bottom: 3px; }
.oma-discussion-context p { font-size: 12.5px; line-height: 1.75; color: color-mix(in srgb, var(--dsw-alias-label-primary) 86%, var(--dsw-alias-label-secondary)); overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-discussion-prompt { margin-top: 12px; font-size: 15.5px; line-height: 1.7; font-weight: 600; overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-discussion-guide { display: flex; align-items: flex-start; gap: 7px; margin-top: 10px; font-size: 12.5px; line-height: 1.7; color: var(--dsw-alias-label-secondary); }
.oma-discussion-guide .oma-icon { flex: none; margin-top: 3px; color: var(--dsw-alias-brand-primary); }
.oma-openers { margin-top: 18px; display: flex; flex-direction: column; gap: 9px; }
.oma-openers-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr)); gap: 9px; }
.oma-opener { padding: 11px 12px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); }
.oma-opener-head { display: flex; align-items: center; gap: 8px; }
.oma-opener-id { display: flex; flex-direction: column; min-width: 0; line-height: 1.35; }
.oma-opener-id strong { font-size: 12px; font-weight: 650; }
.oma-opener-id span { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.oma-opener-text { margin-top: 8px; font-size: 12.5px; line-height: 1.7; overflow-wrap: anywhere; color: color-mix(in srgb, var(--dsw-alias-label-primary) 90%, var(--dsw-alias-label-secondary)); white-space: pre-wrap; }
.oma-discussion-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
.oma-discussion-msg { display: flex; align-items: flex-start; gap: 6px; margin-top: 10px; font-size: 12px; line-height: 1.6; color: var(--dsw-alias-state-success-primary); }
.oma-discussion-msg .oma-icon { flex: none; margin-top: 2px; }
.oma-discussion-hint { display: flex; align-items: flex-start; gap: 6px; margin-top: 14px; padding-top: 11px; border-top: 1px dashed var(--dsw-alias-border-l1); font-size: 11.5px; line-height: 1.6; color: var(--dsw-alias-label-secondary); }
.oma-discussion-hint .oma-icon { flex: none; margin-top: 2px; }

/* Experiment & project */
.oma-goal { display: flex; align-items: flex-start; gap: 10px; margin-top: 14px; padding: 11px 13px; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)); }
.oma-goal-icon { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 10px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); }
.oma-goal-text { margin-top: 2px; font-size: 13px; line-height: 1.7; overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-predict { margin-top: 16px; display: flex; flex-direction: column; gap: 7px; }
.oma-predict-prompt { font-size: 13px; line-height: 1.7; font-weight: 550; overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-predict-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 10px; }
.oma-steps { margin-top: 18px; display: flex; flex-direction: column; gap: 8px; }
.oma-steps-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 10px; margin-bottom: 2px; }
.oma-steps-count { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.oma-step { display: flex; align-items: flex-start; gap: 9px; padding: 11px 12px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); cursor: pointer; transition: border-color .15s ease, background-color .15s ease; }
.oma-step:hover { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 34%, var(--dsw-alias-border-l1)); }
.oma-step-input { flex: none; width: 17px; height: 17px; margin: 2px 0 0; accent-color: var(--dsw-alias-brand-primary); }
.oma-step-no { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 7px; font-size: 10px; font-weight: 700; color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent); font-variant-numeric: tabular-nums; }
.oma-step-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
.oma-step-title { font-size: 13px; font-weight: 650; line-height: 1.5; overflow-wrap: anywhere; }
.oma-step-text { font-size: 12.5px; line-height: 1.7; color: color-mix(in srgb, var(--dsw-alias-label-primary) 86%, var(--dsw-alias-label-secondary)); overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-step-done { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 4%, var(--dsw-alias-bg-base)); }
.oma-step-done .oma-step-no { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); }
.oma-step-pending { cursor: progress; }
.oma-step-pending .oma-step-input { cursor: progress; }
.oma-step-observe { display: flex; align-items: flex-start; gap: 5px; padding: 7px 9px; border-radius: 8px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent); font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.oma-step-observe .oma-icon { flex: none; margin-top: 3px; color: var(--dsw-alias-brand-primary); }
.oma-step-observe strong { color: var(--dsw-alias-label-primary); font-weight: 650; }
.oma-step-done-tag { display: inline-flex; align-items: center; gap: 3px; font-size: 10.5px; font-weight: 650; color: var(--dsw-alias-state-success-primary); }
.oma-explain { margin-top: 16px; padding: 12px 13px; border-radius: 12px; border: 1px dashed color-mix(in srgb, var(--dsw-alias-brand-primary) 36%, var(--dsw-alias-border-l2)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 4%, transparent); }
.oma-explain-head { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 700; color: var(--dsw-alias-brand-primary); letter-spacing: .02em; }
.oma-explain p { margin-top: 5px; font-size: 13px; line-height: 1.75; overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-explain .oma-explain-hint { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.oma-scenario { margin-top: 14px; display: flex; flex-direction: column; gap: 4px; padding: 12px 13px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }
.oma-scenario p { font-size: 13px; line-height: 1.75; overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-driving { margin-top: 14px; padding: 12px 0 12px 14px; border-left: 3px solid var(--dsw-alias-brand-primary); display: flex; flex-direction: column; gap: 4px; }
.oma-driving p { font-size: 16.5px; line-height: 1.6; font-weight: 650; overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-roles { margin-top: 18px; display: flex; flex-direction: column; gap: 9px; }
.oma-role-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr)); gap: 9px; }
.oma-role { display: flex; align-items: flex-start; gap: 9px; padding: 11px 12px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); min-width: 0; }
.oma-role > div { min-width: 0; }
.oma-role strong { display: block; font-size: 12.5px; font-weight: 650; line-height: 1.5; }
.oma-role p { margin-top: 2px; font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.oma-milestones { margin-top: 18px; }
.oma-deliverable { display: flex; align-items: flex-start; gap: 5px; padding: 6px 9px; border-radius: 8px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, transparent); font-size: 12px; line-height: 1.6; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.oma-deliverable .oma-icon { flex: none; margin-top: 3px; color: var(--dsw-alias-brand-primary); }
.oma-deliverable strong { font-weight: 650; }
.oma-rubric { margin-top: 18px; display: flex; flex-direction: column; gap: 9px; }
.oma-rubric-list { display: flex; flex-direction: column; gap: 8px; }
.oma-rubric-item { padding: 10px 12px; border-radius: 11px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }
.oma-rubric-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; }
.oma-rubric-head strong { font-size: 12.5px; font-weight: 650; }
.oma-rubric-item p { margin-top: 4px; font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }

/* Scene toolbar: bookmark, complete, prev/next, notes */
.oma-tools { min-width: 0; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 16px; padding: 12px 14px 13px; display: flex; flex-direction: column; gap: 10px; }
.oma-tools-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.oma-tools-left { display: inline-flex; align-items: center; gap: 8px; min-width: 0; flex-wrap: wrap; }
.oma-tools-pos { font-size: 11px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.oma-tools-nav { display: inline-flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px; margin-left: auto; }
.oma-tool-star { min-height: 30px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-secondary); font-size: 12px; border-radius: 9px; }
.oma-tool-star:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); color: var(--dsw-alias-label-primary); }
.oma-tool-star-on { color: var(--dsw-alias-state-warn-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 36%, var(--dsw-alias-border-l2)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent); }
.oma-tool-star-on:hover:not(:disabled) { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); }
.oma-tools-error { display: flex; align-items: flex-start; gap: 6px; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-state-error-primary); }
.oma-tools-error .oma-icon { flex: none; margin-top: 2px; }
.oma-note { display: flex; flex-direction: column; gap: 6px; }
.oma-note-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px 10px; }
.oma-note-label { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 650; color: var(--dsw-alias-label-primary); }
.oma-note-label .oma-icon { color: var(--dsw-alias-label-secondary); }
.oma-note-status { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; color: var(--dsw-alias-label-secondary); min-height: 18px; }
.oma-note-status-saved { color: var(--dsw-alias-state-success-primary); }
.oma-note-status-error { color: var(--dsw-alias-state-error-primary); }
.oma-note-input { min-height: 72px; font-size: 12.5px; line-height: 1.7; background: var(--dsw-alias-bg-base); }
.oma-note-error { display: flex; align-items: flex-start; flex-wrap: wrap; gap: 6px; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-state-error-primary); }
.oma-note-error > span { flex: 1 1 160px; min-width: 0; overflow-wrap: anywhere; }
.oma-note-retry { flex: none; padding: 2px 9px; border-radius: 7px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent); background: transparent; color: var(--dsw-alias-state-error-primary); font-size: 11.5px; font-weight: 600; }
.oma-note-retry:hover { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }

/* AI tutor dock */
.oma-tutor { display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 16px; }
.oma-tutor-head { flex: none; padding: 12px 12px 11px; border-bottom: 1px solid var(--dsw-alias-border-l1); display: flex; flex-direction: column; gap: 9px; background: linear-gradient(180deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1)); }
.oma-tutor-title-row { display: flex; align-items: center; gap: 8px; }
.oma-tutor-mark { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: 10px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }
.oma-tutor-title-copy { display: flex; flex-direction: column; min-width: 0; line-height: 1.3; flex: 1; }
.oma-tutor-title { font-size: 13px; font-weight: 700; }
.oma-tutor-sub { font-size: 10.5px; color: var(--dsw-alias-label-secondary); margin-top: 2px; }
.oma-tutor-online { display: inline-flex; align-items: center; gap: 5px; flex: none; padding: 2px 7px; border-radius: 999px; font-size: 10px; font-weight: 600; color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 9%, transparent); }
.oma-tutor-online-dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
.oma-tutor-group { display: flex; align-items: center; gap: 7px; min-width: 0; }
.oma-tutor-group-label { flex: none; font-size: 10.5px; color: var(--dsw-alias-label-secondary); font-weight: 600; white-space: nowrap; }
.oma-tutor-chips { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }
.oma-chip { display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 550; line-height: 1.45; white-space: nowrap; transition: background-color .14s ease, color .14s ease, border-color .14s ease; }
.oma-chip:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }
.oma-chip-active { color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, transparent); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); font-weight: 650; }
.oma-tutor-msgs { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 13px 12px 6px; display: flex; flex-direction: column; gap: 11px; scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--dsw-alias-label-secondary) 32%, transparent) transparent; overscroll-behavior: contain; }
.oma-msg { display: flex; align-items: flex-start; gap: 7px; min-width: 0; animation: oma-fade .2s ease both; }
.oma-msg-avatar { flex: none; }
.oma-msg-body { min-width: 0; display: flex; flex-direction: column; gap: 4px; max-width: 100%; }
.oma-msg-user { justify-content: flex-end; }
.oma-msg-user .oma-msg-body { align-items: flex-end; flex: 0 1 auto; max-width: 88%; }
.oma-msg-ai .oma-msg-body { flex: 1 1 auto; }
.oma-msg-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; font-size: 10.5px; color: var(--dsw-alias-label-secondary); line-height: 1.4; }
.oma-msg-meta strong { font-size: 11.5px; font-weight: 650; color: var(--dsw-alias-label-primary); }
.oma-msg-meta-user { justify-content: flex-end; }
.oma-msg-tag { padding: 1px 6px; border-radius: 999px; font-size: 9.5px; font-weight: 650; line-height: 1.5; white-space: nowrap; }
.oma-msg-tag-teacher { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.oma-msg-tag-classmate { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 11%, transparent); }
.oma-msg-mode { font-size: 10px; opacity: .85; }
.oma-msg-offline { padding: 1px 6px; border-radius: 999px; font-size: 9.5px; font-weight: 650; color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 11%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 24%, transparent); }
.oma-msg-bubble { padding: 8px 10px; border-radius: 12px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); min-width: 0; max-width: 100%; }
.oma-msg-user .oma-msg-bubble { background: var(--oma-solid-bg); color: var(--oma-solid-fg); border-color: transparent; border-bottom-right-radius: 4px; }
.oma-msg-ai .oma-msg-bubble { border-bottom-left-radius: 4px; }
.oma-msg-text { font-size: 12.5px; line-height: 1.7; overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-msg-warning { font-size: 10.5px; line-height: 1.55; color: var(--dsw-alias-state-warn-primary); padding: 0 2px; overflow-wrap: anywhere; }
.oma-msg-pending { opacity: .94; }
.oma-thinking { display: inline-flex; align-items: center; gap: 7px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.oma-typing { display: inline-flex; align-items: center; gap: 3px; }
.oma-typing i { width: 5px; height: 5px; border-radius: 50%; background: var(--dsw-alias-brand-primary); animation: oma-bounce 1.05s ease-in-out infinite; }
.oma-typing i:nth-child(2) { animation-delay: .15s; }
.oma-typing i:nth-child(3) { animation-delay: .3s; }
.oma-tutor-empty { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; padding: 24px 10px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.7; }
.oma-tutor-footer { flex: none; padding: 9px 11px 10px; border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); display: flex; flex-direction: column; gap: 7px; }
.oma-tutor-error { display: flex; align-items: flex-start; gap: 6px; padding: 7px 8px; border-radius: 9px; font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 24%, transparent); }
.oma-tutor-error > span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.oma-tutor-error > .oma-icon { flex: none; margin-top: 2px; }
.oma-tutor-error-close { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: inherit; }
.oma-tutor-error-close:hover { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); }
.oma-tutor-form { display: flex; flex-direction: column; gap: 5px; }
.oma-tutor-inputwrap { display: flex; align-items: flex-end; gap: 6px; padding: 6px 6px 6px 10px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); transition: border-color .15s ease, box-shadow .15s ease; }
.oma-tutor-inputwrap:focus-within { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, transparent); }
.oma-tutor-input { flex: 1; min-width: 0; width: 100%; border: 0; outline: none; resize: none; background: transparent; color: var(--dsw-alias-label-primary); font-size: 12.5px; line-height: 1.6; padding: 2px 0; min-height: 42px; max-height: 120px; }
.oma-tutor-input:focus-visible { outline: none; }
.oma-tutor-input::placeholder { color: color-mix(in srgb, var(--dsw-alias-label-secondary) 72%, transparent); }
.oma-tutor-send { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 9px; border: 1px solid var(--oma-solid-bg); background: var(--oma-solid-bg); color: var(--oma-solid-fg); transition: opacity .15s ease, transform .15s ease, background-color .15s ease; }
.oma-tutor-send:hover:not(:disabled) { background: var(--oma-solid-hover); border-color: var(--oma-solid-hover); transform: translateY(-1px); }
.oma-tutor-send:disabled { opacity: .4; }
.oma-tutor-help { font-size: 10px; line-height: 1.5; color: var(--dsw-alias-label-secondary); text-align: center; overflow-wrap: anywhere; }

/* Evaluation report */
.oma-eval-heading { flex: 1 1 200px; }
.oma-eval-scroll { flex: 1 1 auto; }
.oma-eval-container { max-width: 1040px; display: flex; flex-direction: column; gap: 13px; }
.oma-eval-regen { display: flex; align-items: center; gap: 8px; padding: 9px 12px; border-radius: 11px; border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, var(--dsw-alias-bg-layer-1)); font-size: 12px; color: var(--dsw-alias-label-primary); }
.oma-eval-loading { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; padding: 40px 24px; }
.oma-eval-loading-orb { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 68px; height: 68px; border-radius: 22px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.oma-eval-loading-orb > .oma-spinner { position: absolute; inset: 0; width: 100% !important; height: 100% !important; border-width: 2px; border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); border-top-color: var(--dsw-alias-brand-primary); }
.oma-eval-loading-title { font-size: 18px; font-weight: 700; margin-top: 4px; }
.oma-eval-loading-text { max-width: 520px; font-size: 12.5px; line-height: 1.75; color: var(--dsw-alias-label-secondary); }
.oma-skeleton-lines { display: flex; flex-direction: column; gap: 8px; width: min(440px, 100%); margin-top: 8px; }
.oma-skeleton-lines span { display: block; height: 11px; border-radius: 999px; background: linear-gradient(90deg, color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent) 0%, color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent) 50%, color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent) 100%); background-size: 200% 100%; animation: oma-sweep 1.4s ease-in-out infinite; }
.oma-skeleton-lines span:nth-child(1) { width: 92%; }
.oma-skeleton-lines span:nth-child(2) { width: 76%; }
.oma-skeleton-lines span:nth-child(3) { width: 58%; }
.oma-report-hero { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: clamp(16px, 3vw, 30px); padding: clamp(18px, 2.6vw, 28px); background: linear-gradient(140deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 55%); }
.oma-ring { position: relative; flex: none; width: 132px; height: 132px; display: inline-flex; align-items: center; justify-content: center; }
.oma-ring svg { display: block; }
.oma-ring-track { stroke: color-mix(in srgb, currentColor 16%, transparent); }
.oma-ring-fill { stroke: currentColor; transition: stroke-dashoffset .9s ease; }
.oma-ring-text { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1.1; color: var(--dsw-alias-label-primary); }
.oma-ring-text strong { font-size: 32px; font-weight: 780; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
.oma-ring-text span { font-size: 10.5px; color: var(--dsw-alias-label-secondary); margin-top: 3px; }
.oma-report-hero-main { min-width: 0; display: flex; flex-direction: column; gap: 9px; }
.oma-report-tags { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
.oma-report-date { font-size: 11px; color: var(--dsw-alias-label-secondary); margin-left: 2px; }
.oma-report-summary { font-size: 13.5px; line-height: 1.8; overflow-wrap: anywhere; white-space: pre-wrap; color: color-mix(in srgb, var(--dsw-alias-label-primary) 94%, var(--dsw-alias-label-secondary)); }
.oma-evidence { display: flex; flex-wrap: wrap; gap: 8px 22px; margin-top: 3px; padding-top: 10px; border-top: 1px dashed var(--dsw-alias-border-l1); }
.oma-evidence-cell { display: flex; flex-direction: column; gap: 1px; min-width: 70px; }
.oma-evidence-cell span { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.oma-evidence-cell strong { font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.3; }
.oma-report-section { padding: clamp(15px, 2vw, 20px); display: flex; flex-direction: column; gap: 12px; }
.oma-report-h2 { display: flex; align-items: center; gap: 7px; font-size: 14px; font-weight: 700; }
.oma-report-h2 .oma-icon { color: var(--dsw-alias-brand-primary); }
.oma-criteria { display: flex; flex-direction: column; gap: 13px; }
.oma-criterion { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.oma-criterion-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.oma-criterion-name { font-size: 12.5px; font-weight: 650; overflow-wrap: anywhere; }
.oma-criterion-score { font-size: 12px; font-weight: 650; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.oma-criterion-comment { font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.oma-eval-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 13px; align-items: stretch; }
.oma-eval-two > .oma-report-section { height: 100%; }
.oma-check-list { display: flex; flex-direction: column; gap: 8px; }
.oma-check-list li { display: flex; align-items: flex-start; gap: 8px; font-size: 12.5px; line-height: 1.7; overflow-wrap: anywhere; }
.oma-check-list-ok .oma-icon { flex: none; margin-top: 3px; color: var(--dsw-alias-state-success-primary); }
.oma-step-num { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 21px; height: 21px; margin-top: 1px; border-radius: 7px; font-size: 10.5px; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.oma-gaps { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 9px; }
.oma-gap { padding: 12px 13px; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 24%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 4%, var(--dsw-alias-bg-layer-1)); }
.oma-gap h3 { display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 700; }
.oma-gap h3 .oma-icon { color: var(--dsw-alias-state-warn-primary); flex: none; }
.oma-gap p { margin-top: 5px; font-size: 12px; line-height: 1.7; color: color-mix(in srgb, var(--dsw-alias-label-primary) 88%, var(--dsw-alias-label-secondary)); overflow-wrap: anywhere; }
.oma-gap p strong { color: var(--dsw-alias-label-primary); font-weight: 650; }
.oma-mastery { display: flex; flex-direction: column; gap: 11px; }
.oma-mastery-row { display: flex; flex-direction: column; gap: 5px; }
.oma-mastery-head { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 3px 10px; font-size: 12.5px; font-weight: 600; }
.oma-mastery-head .oma-muted { font-weight: 450; font-size: 11px; }
.oma-teacher-note { display: flex; align-items: flex-start; gap: 12px; padding: clamp(15px, 2vw, 20px); background: linear-gradient(135deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 70%); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, var(--dsw-alias-border-l1)); }
.oma-teacher-note-body { min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.oma-teacher-note-head { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }
.oma-teacher-note-head strong { font-size: 12.5px; font-weight: 700; }
.oma-teacher-note p { font-size: 13px; line-height: 1.8; overflow-wrap: anywhere; white-space: pre-wrap; }
.oma-recommend { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px 18px; padding: clamp(15px, 2vw, 20px); }
.oma-recommend-main { min-width: 0; flex: 1 1 280px; display: flex; flex-direction: column; gap: 5px; }
.oma-recommend h3 { font-size: 15.5px; font-weight: 700; overflow-wrap: anywhere; }
.oma-recommend p { font-size: 12.5px; line-height: 1.7; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }

/* Feedback form */
.oma-feedback-form { display: flex; flex-direction: column; gap: 14px; padding: clamp(16px, 2.2vw, 22px); }
.oma-feedback-form-head { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 8px 14px; }
.oma-feedback-form-title { font-size: 16px; font-weight: 700; }
.oma-feedback-form-sub { margin-top: 4px; font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-secondary); max-width: 540px; }
.oma-fb-saved { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 550; color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 9%, transparent); white-space: nowrap; }
.oma-fb-row { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr); gap: 16px; align-items: start; }
.oma-fb-field { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.oma-fb-label { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 650; }
.oma-fb-optional { font-size: 10.5px; font-weight: 550; color: var(--dsw-alias-label-secondary); }
.oma-fb-rating-row { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; min-height: 34px; }
.oma-stars-input { display: inline-flex; align-items: center; gap: 1px; }
.oma-star-btn { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; padding: 0; border: 0; border-radius: 10px; background: transparent; color: color-mix(in srgb, var(--dsw-alias-label-secondary) 48%, transparent); transition: color .12s ease, background-color .12s ease, transform .12s ease; }
.oma-star-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 9%, transparent); transform: translateY(-1px); }
.oma-star-btn-on { color: var(--dsw-alias-state-warn-primary); }
.oma-star-btn:disabled { opacity: .6; }
.oma-fb-rating-text { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.oma-fb-diffs { display: flex; flex-wrap: wrap; gap: 7px; }
.oma-choice { padding: 6px 13px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-secondary); font-size: 12px; font-weight: 550; line-height: 1.5; transition: background-color .15s ease, color .15s ease, border-color .15s ease; }
.oma-choice:hover:not(:disabled) { color: var(--dsw-alias-label-primary); border-color: color-mix(in srgb, var(--dsw-alias-label-secondary) 55%, var(--dsw-alias-border-l2)); }
.oma-choice-active { color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 42%, transparent); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); font-weight: 650; }
.oma-choice-active:hover:not(:disabled) { color: var(--dsw-alias-brand-primary); }
.oma-fb-ok { display: flex; align-items: flex-start; gap: 6px; font-size: 12.5px; line-height: 1.6; color: var(--dsw-alias-state-success-primary); }
.oma-fb-ok .oma-icon { flex: none; margin-top: 2px; }
.oma-fb-foot { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px; }
.oma-fb-hint { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); line-height: 1.55; }
.oma-fb-hint .oma-icon { flex: none; }

/* Keyframes */
@keyframes oma-spin { to { transform: rotate(360deg); } }
@keyframes oma-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes oma-fade-up { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
@keyframes oma-rise { from { opacity: 0; transform: translate(-50%, 8px); } to { opacity: 1; transform: translate(-50%, 0); } }
@keyframes oma-float { 0%, 100% { transform: rotate(-2.5deg) translateY(0); } 50% { transform: rotate(-2.5deg) translateY(-7px); } }
@keyframes oma-float-alt { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
@keyframes oma-pulse { 0%, 100% { transform: scale(.72); opacity: .55; } 50% { transform: scale(1.05); opacity: 1; } }
@keyframes oma-breathe { 0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent); } 50% { box-shadow: 0 0 0 7px transparent; } }
@keyframes oma-shimmer { 0% { left: -45%; } 100% { left: 100%; } }
@keyframes oma-bounce { 0%, 80%, 100% { transform: translateY(0); opacity: .45; } 40% { transform: translateY(-4px); opacity: 1; } }
@keyframes oma-sweep { 0% { background-position: 100% 0; } 100% { background-position: -100% 0; } }

/* Responsive: container queries follow the Host panel width */
@container oma (max-width: 1040px) {
  .oma-workshop-grid { grid-template-columns: minmax(0, 1fr); }
  .oma-workshop-aside { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container oma (max-width: 1140px) {
  .oma-class-body { display: flex; flex-direction: column; align-items: stretch; gap: 11px; overflow-y: auto; overflow-x: hidden; padding: 11px 14px 20px; }
  .oma-class-mobilebar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; flex: none; }
  .oma-outline { display: none; flex: none; width: 100%; max-height: 46vh; }
  .oma-outline.oma-outline-open { display: flex; }
  .oma-stage-col { overflow: visible; padding-right: 0; flex: none; }
  .oma-tutor { flex: none; width: 100%; height: 440px; }
  .oma-class-model { display: none; }
  .oma-class-progress { flex: 1 1 160px; max-width: 280px; }
  .oma-brand-sub { display: none; }
  .oma-brand { flex: 1 1 auto; }
  .oma-topbar-right { margin-left: 0; }
  .oma-tabs { order: 3; width: 100%; overflow-x: auto; scrollbar-width: none; }
  .oma-tabs::-webkit-scrollbar { display: none; }
  .oma-tab { flex: 1 0 auto; justify-content: center; }
}
@container oma (max-width: 980px) {
  .oma-hero { grid-template-columns: minmax(0, 1fr); }
  .oma-hero-art { display: none; }
  .oma-eval-two { grid-template-columns: minmax(0, 1fr); }
  .oma-fb-row { grid-template-columns: minmax(0, 1fr); }
}
@container oma (max-width: 760px) {
  .oma-container { padding: 16px 14px 36px; }
  .oma-hero { padding: 20px 18px; border-radius: 18px; }
  .oma-hero-title { font-size: 25px; }
  .oma-hero-sub { font-size: 13px; }
  .oma-page-title { font-size: 23px; }
  .oma-form-row { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .oma-gen-stages { grid-template-columns: minmax(0, 1fr); }
  .oma-workshop-aside { grid-template-columns: minmax(0, 1fr); }
  .oma-stats { grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap: 8px; }
  .oma-stat { padding: 10px 11px; gap: 8px; }
  .oma-stat-icon { width: 28px; height: 28px; border-radius: 9px; }
  .oma-stat-value strong { font-size: 18px; }
  .oma-course { padding: 15px 14px 13px; }
  .oma-section-head { margin-top: 20px; }
  .oma-eval-cards { grid-template-columns: minmax(0, 1fr); }
  .oma-scene-pos { margin-left: 0; }
  .oma-report-hero { grid-template-columns: minmax(0, 1fr); justify-items: center; }
  .oma-report-hero-main { width: 100%; }
  .oma-attempt-date { display: none; }
  .oma-attempt-body { padding-left: 13px; }
  .oma-attempt-head { gap: 8px; padding: 10px; }
  .oma-stars-input .oma-star-btn { width: 32px; height: 32px; }
  .oma-topbar { padding: 8px 12px; gap: 7px 10px; }
  .oma-tab { padding: 0 9px; font-size: 12px; }
  .oma-model-chip { max-width: 155px; font-size: 10.5px; padding: 3px 8px; }
  .oma-class-head { padding: 8px 12px; gap: 7px 9px; }
  .oma-class-title { flex: 1 1 110px; min-width: 90px; }
  .oma-class-progress { order: 5; flex-basis: 100%; max-width: none; }
  .oma-class-body { padding: 10px 11px 18px; }
  .oma-stage-panel { padding: 16px 14px; border-radius: 14px; }
  .oma-outline { max-height: 54vh; }
  .oma-tools { padding: 11px 12px 12px; }
  .oma-tools-nav { width: 100%; justify-content: space-between; }
  .oma-tools-nav .oma-btn { padding: 0 8px; font-size: 11.5px; }
  .oma-tutor { height: 420px; }
  .oma-feedback-form { padding: 14px; }
  .oma-toast { bottom: 12px; }
  .oma-page-head-row { align-items: flex-start; }
  .oma-empty { padding: 34px 16px; }
  .oma-fb-foot { align-items: flex-start; }
}
@media (prefers-reduced-motion: reduce) {
  .oma-root *, .oma-root *::before, .oma-root *::after { animation-duration: .001ms !important; animation-iteration-count: 1 !important; transition-duration: .001ms !important; scroll-behavior: auto !important; }
}
`;

    // ---------------------------------------------------------------------------
    // DSH slots registration
    // ---------------------------------------------------------------------------
    return {
      inject: ['slots'],
      apply(ctx) {
        function OpenMaicMain() {
          return h(App, { ctx: ctx });
        }
        const label = function () {
          try { return sidebarLabel(ctx); } catch (e) { return 'OpenMAIC 学堂'; }
        };
        ctx.slots.inject('main', function () {
          return ctx.slots.register({ name: 'main', key: 'openmaic' }, OpenMaicMain);
        });
        ctx.slots.inject('sidebar.panellist', function () {
          return ctx.slots.register({
            name: 'sidebar.panellist', id: 'openmaic', order: 15, label: label,
          }, OpenMaicIcon);
        });
      },
    };
  },
});
