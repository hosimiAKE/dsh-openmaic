# OpenMAIC 学堂 · DSH 原生插件

> 把任何主题变成一堂可以**学、可以练、可以评价**的互动课——直接在 DeepSeek Harness（DSH）里完成，不必跳转浏览器或部署第二套服务。

`dsh-openmaic` 是一个独立的 DSH 原生插件。它借鉴 [OpenMAIC](https://github.com/THU-MAIC/OpenMAIC) 的多智能体互动课堂与“两阶段生成”教学理念，为 DSH 补上从**课程生成 → 课堂学习 → 测验与反馈 → 学情评价 → AI 助教**的完整闭环，并把同一套能力开放给 DSH 里的 AI Agent 作为原生工具调用。

- **Host 半**：用 DSH 自带的 `llm`、`agentDefaultModel`、`tools`、`webServer` 扩展点，不另起服务、不保存 API Key；使用 `pdfjs-dist` 与 `fflate` 在本机解析 PDF/DOCX 参考资料。
- **Client 半**：在侧栏注册 **OpenMAIC 学堂**，打开后是 DSH 主题内的完整学习中心（课程库、课程工坊、课堂、AI 助教、学情评估、学习档案）。
- **Agent 半**：注册原生工具 `openmaic`，让 DSH 里的 Agent 可以生成课程、出题、按真实 `sceneId` 批改、调用 AI 助教与解读学情——与界面调用同一个 Host 服务。

> 状态：已安装到当前 DSH `desktop` profile。版本 `0.3.0`，适配 DSH `0.3.0-rc.4`（`engines.dsh: ^0.3.0-rc.4`）。

---

## 为什么是“原生”的

| 常见做法 | OpenMAIC 学堂在 DSH 里的做法 |
|---|---|
| 内嵌网页/iframe 或另起服务 | 通过 DSH Slot 注册侧栏入口与主面板，使用宿主主题与布局；Host 与 Client 在同一个插件包内 |
| 单独配置一套模型 Key | 复用 DSH 当前默认模型（`agentDefaultModel`）和 `ctx.llm` 流式调用；模型不可用时明确回退，并在界面/结果中标注 |
| 只做聊天或只做题库 | 课程生成、讲义、测验、讨论、实验、项目、进度、笔记、测验、评价、助教共用一套学习记录 |
| AI 只能“看到文字”，不能操作课程 | 原生工具 `openmaic` 与界面共用 `OpenMaicService`；Agent 也能生成、出题、提交批改、提问、评估 |
| 评价只有“对/错” | 确定性判分 + 简答题 AI 量规评分 + 知识点掌握度 + AI 学情报告 + 学习者课程反馈 |

---

## 功能总览

### 1. 课程工坊：参考资料文件 + 弹性课时 + 可靠生成

- 输入主题、受众、学习目标、难度、语言、**课时数 3–12 或默认自动**，并可添加 **PDF / DOCX / TXT / MD** 参考资料文件（最多 6 个，每个 ≤128 MB，总量 ≤128 MB）或粘贴 12,000 字以内的文字。PDF 还可填写**物理页码范围**（如 `24-26,75-89`），只读取所选页做精准学习。
- **参考资料读取**：文件在本机 Host 进程解析；PDF 使用 `pdfjs-dist` 读取内嵌文本层，DOCX 使用 `fflate` 解压并提取段落/标题/表格文字，TXT/MD 自动识别 UTF-8/UTF-16/GB18030。可选的 `pdfPageRanges` 只提取所选物理页，并在正文中插入 `[PDF 第 N 页]` 供引用；未选页不提取正文、不进入提示词。未指定范围或长正文超出预算时按篇幅均匀节选，全部资料通过带来源标签的边界提示进入规划与扩写。原文不写入课程数据，只保存名称、类型、页数、字数、是否节选、页码选择等元数据。
- **成功生成也披露节选**：附件区常驻说明「文件在本机提取文字；生成时正文节选会发送给当前 DSH 模型，原文不保存到课程数据」。若长文/页数限制导致任何节选，或规划用了本地兜底蓝图，课程页顶部会显示“参考资料使用说明”，列出被节选的文件、约用字数/原文字数，并说明未使用部分不会发送给模型。
- **文件读取失败不降级成模板**：遇到扫描版 PDF（无文字）、加密 PDF、损坏/旧版 DOCX、扩展名不符或过大的文件时直接报出具体文件名和原因；不做 OCR，也不静默忽略。
- **弹性课时与教学负荷**：自动模式按参考正文（约每 3,200 字一课，目标区间 2,200–4,800 字）与目标数量在 4–12 之间排课，也可手动指定 3–12；每节课要求 4–6 幕，目标约 900–3,600 个非空白可见字符（硬护栏 550–5,000），并要求每课至少 1 个 quiz，场景与题型必须覆盖齐全。这里的“信息密度”是可解释的教学负荷代理指标，不冒充严格的香农熵。
- **可靠的两阶段生成**：规划 → 按 **2 课时一批**扩写，避免超大单次 JSON 被截断；规划与每批扩写都重试；某一批连续失败会拆成单课时再试；规划模型不可用时先用本地结构化蓝图，再让 AI 扩写内容；AI 规划路线失败时自动用兜底蓝图再试一轮。只有所有 AI 路线都失败才回退离线模板，并明确标注 `generation.mode = "offline"`、`pipeline = "template"` 与完整 `warning`。
- **最低结构与密度门槛**：AI 生成的课程必须包含 `slide / quiz / discussion / experiment / project` 五类场景，单选 + 多选 + 简答三种题型齐全，每节课至少 1 个 quiz，总场景不少于 9 幕；还要满足目标课时数、每课 4–6 幕和可见字符护栏。`generation.planCheck` 记录实际幕数与可见字符数，`generation.lessonPlan` 说明自动/手动课时规划与依据，`generation.planSource` 记录规划来自 `ai` 还是 `local-fallback`。
- **内置示例课**：《学会提问：让 AI 成为你的思考搭档》，11 幕、3 节课、4 个测验，完全离线可学，用于首次体验。

### 2. 课堂学习：五类可参与的场景

| 场景 | 在课堂里做什么 | 记录 |
|---|---|---|
| `slide` 讲授 | 教师讲解稿、要点列表、可读的“白板”；可选浏览器朗读（存在 `speechSynthesis` 时出现） | 学习位置、完成状态、笔记、收藏 |
| `quiz` 测验 | 单选、多选、简答；提交后看分数、解析、评分量规、知识缺口；可重试保留最佳分 | 每次尝试、最佳分、自动完成本幕 |
| `discussion` 讨论 | 讨论题、背景、2 位 AI 同学的不同开场观点；可邀请 AI 老师点评或 AI 同学补充 | 可继续与右侧助教对话 |
| `experiment` 实验 | 先预测、再按步骤动手/思考/解释；里程碑式复选框记录 | 可勾选进度、笔记、完成状态 |
| `project` PBL | 真实情境、驱动问题、角色、里程碑、可交付物、评价量规 | 可勾选里程碑、笔记、完成状态 |

辅助能力：

- 左侧课程目录按课次展示场景与完成状态；进度条和“下一幕”由服务端计算。
- 笔记失焦/收藏/清单保存到服务端；页面刷新后可恢复位置与记录。
- 上一幕/下一幕、完成本幕；可选“朗读本幕”（使用浏览器 Web Speech，不发送学习内容给插件）。
- 某节课全部场景完成时，服务端自动把该课时计入 `completedLessonIds`。

### 3. AI 助教：可被界面与 Agent 共同调用

- 角色：**AI 老师** 或 **AI 同学**（选择课程里生成的不同人设）。
- 模式：`auto`、`explain`（讲解）、`socratic`（引导提问）、`hint`（只给提示）、`debrief`（复盘）。
- 助教能看到：课程目标、当前课时与场景、已提交的测验与反馈、最近对话、当前笔记之外的学习进度。**未提交测验时不会把正确答案放进提示词**，并要求模型不要直接泄露。
- 每次对话持久化到本课程；界面展示最近记录与开场问候。
- 模型不可用时给出与场景相关的离线引导建议，并标注 `modelUsed: "offline"` 与 `warning`。
- Agent 也可以用 `openmaic(action="ask_tutor")` 让 AI 老师/同学回答，与界面走同一逻辑。

### 4. 评价体系：从“判分”到“可行动的学情报告”

**逐题评价**

- 单选/多选：确定性判分，立即给出正确答案、解析与知识缺口；标记 `gradedBy: "deterministic"`。
- 简答：把题干、参考答案、评分量规、学习者回答交给默认模型，输出 0–满分的分数、逐条量规是否达成与理由、面向学习者的反馈、知识缺口；标记 `gradedBy: "ai"`。
- 简答失败/离线：使用透明的关键词覆盖与完整度启发式评分，明确标注 `gradedBy: "heuristic"` 与 `warning`，不会谎称 AI 评分。
- 每次作答保存；重试不覆盖历史，`bestScore` 取该题历史最佳百分比（整数）。

**课程级评价**

- 本地基线：完成度 35% + 测验最佳成绩均值 65%；四个维度：概念掌握、学习推进、应用与探究、反思与迁移。
- AI 报告：模型接收课程目标、课时结构、最近作答证据、知识点最佳掌握与学习者反馈，输出 0–100 总分、等级、摘要、四维评分与评论、优势、待加强知识点（证据 + 建议）、下一步、推荐课时、教师寄语；标记 `mode: "ai"`。
- AI 不可用/失败时返回本地统计评估并带 `warning`；绝不把本地评估标成 AI。
- 评估写入学习档案；每门课只保留最新一份，历史保留最近 5 份（服务端）。
- 评估新鲜度：报告生成后若又有新作答、完成场景或反馈，`get_course.evaluationStale` 与界面警示条会明确提示“这份报告尚未纳入最新学习记录”；点击“重新生成评估”后更新并清除提示。
- 课程反馈：1–5 星、难度感知（偏简单/刚好/偏难）、文字评论；可被后续 AI 评估作为学习者声音参考。

**学习档案**

- 汇总最近评估、最近 50 条答题记录、全部课程反馈与累计统计。
- 支持从评估/档案回到对应课程；评估推荐课时可直接跳转。

### 5. 原生 Agent 工具 `openmaic`

在 DSH 任意会话中，Agent 可调用：

```
openmaic(action="bootstrap")
openmaic(action="generate_course", topic="...", lessonCount=3, ...)
openmaic(action="generate_course", topic="社区如何应对热岛", lessonCount="auto", referencePaths=["C:/资料/报告.pdf", "C:/资料/笔记.docx"])
openmaic(action="create_demo_course")
openmaic(action="get_course", courseId="course_...")
openmaic(action="submit_quiz", courseId, sceneId, selectedOptionIds=["A","B"])
openmaic(action="submit_quiz", courseId, sceneId, text="我的回答")
openmaic(action="set_scene_progress", courseId, sceneId, status="completed", note="...")
openmaic(action="ask_tutor", courseId, sceneId, role="teacher", mode="hint", message="...")
openmaic(action="evaluate_course", courseId, useAi=true)
openmaic(action="submit_feedback", courseId, rating=5, difficulty="just_right", comment="...")
openmaic(action="get_archive")
```

- 删除课程是**用户操作**：只存在于界面（需二次确认）与服务端服务方法中，故意不加入 Agent 工具的可调用 action，避免模型误删学习记录。
- 工具输出是 Agent 可读的结构化文本（课程带真实 `courseId` / `sceneId`、答案判分带 `gradedBy`、评估带 mode/warning）。生成/评分/评估可按 `useAi` 控制是否调用模型。
- `generate_course` 支持 `referencePaths`（Agent 侧本机路径）和界面侧的 `referenceFiles`（base64 上传）；`referencePaths` 只接受通过原生 `openmaic` 工具发起的请求。`lessonCount` 可为 3–12 或 `"auto"`；省略 `topic` 且有可读资料时，会用第一份资料的文件名派生主题。可选 `generation` 元数据包含 `lessonPlan`、`references`、`planSource`、`planCheck`。
- 所有 action 的参数与返回见 [docs/CONTRACT.md](docs/CONTRACT.md)。

### 6. 原生界面

- 侧栏图标与主面板：注册于 `sidebar.panellist`（id `openmaic`，order 15）和 `main`（key `openmaic`）。
- 一级导航：**课程库 / 课程工坊 / 学习档案**；进入课程后为课堂与学情评估子视图。
- 实现细节：只在 `client.js` 单文件中使用 `window.__ModuleLoader__.load` 与 `require('react')`；不导入任何 Harness Client 包；不使用 iframe；不把样式写进 `document.head` 或篡改其他插件 DOM。
- 颜色仅使用 DSH 主题 token（`--dsw-alias-*` 等）与 `color-mix`，跟随浅色/深色主题；主按钮、发送键与用户气泡使用 `--oma-solid-bg/fg`（由 `label-primary` 与其成对的不透明 `label-primary-foreground` 构成；不再拿 `bg-base` 当实心文字色，因为皮肤/壁纸可能把它设为 `transparent`），即浅色为黑底白字、深色为白底黑字；次级/幽灵按钮使用 `bg-layer-1` 与 `label-primary`，两套主题都保持高对比。表单控件重置用零特异性 `:where()`，避免覆盖 `.oma-btn-*` 的字体与颜色。窄屏时布局自适应。
- 顶部显示模型状态：`available` 时显示 provider/model，未配置时显示离线提示。

---

## 快速开始

### 当前 profile（已安装）

1. 在 DSH 左侧栏点击 **OpenMAIC 学堂**（书本 + 星光图标）。
2. 首次看到空状态：点击 **载入示例课** 立刻体验离线课堂，或点击 **生成我的第一门课**。
3. 课程工坊填写主题（如“用第一性原理拆解一个商业问题”），选择自动或 3–12 课时，展开 **参考资料** 可直接添加 PDF/DOCX/TXT/MD 文件（最多 6 个，单个 ≤128 MB）。PDF 可再填**精读页码**（物理页）只提取相关页，也可粘贴文字；点击生成。主题在有可读资料时可留空，会用第一份资料的文件名作为主题。
4. 在课堂里：阅读讲授 → 提交测验 → 让 AI 老师给提示 → 讨论/PBL → 点击 **AI 学情评估** 查看报告并留下课程反馈。
5. 或在任意 DSH 对话里直接对 Agent 说：“用 OpenMAIC 学堂帮我生成一门关于 ____ 的 3 节课课程，然后从第一课开始辅导我。”

### 在新环境安装

本包是标准 DSH bundle：

- 通过 DSH **Plugins → Add plugin** 选择本地目录 `dsh-openmaic`；或在 DSH 中调用 `plugin_manager` `install_bundle`，目标为这个目录的绝对路径。
- `cordis.patch.yml` 会插入一行 `id: openmaic`、`name: dsh-openmaic`、`config: {}`。
- 安装后无需重启：Host 行热加载，Client 模块按 DSH 的 Client HMR 刷新；若当前页面未出现，按 DSH 提示刷新一次页面。
- 开发时修改本地源码：Client 端通常随 HMR 更新；若 Host 行没有重新初始化（例如仍读到旧数据/旧行为），在 Plugins 中把 **OpenMAIC 学堂** 关闭再启用一次，或按 DSH 提示重启。本环境已验证 `enabled:false` → `enabled:true` 会让 Host 重新加载；单次“启用”不保证重载。
- 卸载：在 Plugins 中停用/移除该 bundle。**卸载不会删除** `~/.dsh/openmaic/data.json` 里的课程与学习记录；如需彻底清理请自行备份后删除该文件。

### 环境要求

- DSH `0.3.0-rc.4`（已按当前运行版本校验）。
- 想使用 AI 生成/评分/助教/评估：DSH 已配置一个可用的默认模型（当前 profile 为 `deepseek-account · deepseek-flash`）。没有模型也能使用示例课与离线功能。
- Host 依赖 `pdfjs-dist@4.2.67` 和 `fflate@0.8.2`（仅用于本机 PDF/DOCX 解析）。当前插件目录已安装这些依赖；从源码/压缩包在新环境安装前请在插件目录执行 `npm install --omit=dev`。不需要独立数据库或第二个端口。

---

## 数据、模型与隐私

- **数据位置**：默认 `$DSH_HOME/openmaic/data.json`（当前环境即 `C:\Users\86139\.dsh\openmaic\data.json`）。可用配置 `dataDir` 或 `dataFile` 覆盖。
- **保存内容**：课程结构与生成元数据、学习进度、笔记、收藏、清单、测验尝试、AI 助教对话、学情评估、课程反馈；全部在本地。**参考资料原文不会写入数据文件**，只保存名称、类型、字节数、页数、提取字数、节选字数与警告等元数据。
- **写入方式**：同一进程内串行化变更；先写临时文件再原子重命名；写入失败会回滚内存状态。解析损坏的数据文件时会保留 `data.json.corrupt-<时间戳>` 备份并以空数据启动。
- **模型调用**：通过 DSH Host 的 `ctx.llm.stream`，使用当前默认模型；可含：主题、受众、目标、参考资料文字（上传文件提取正文最多约 2.4 万字，粘贴文字最多约 1.2 万字，合计约 3.6 万字进入单次提示；长文按篇幅均匀节选；指定 `pdfPageRanges` 时只处理所选页）、课程结构与学习记录、最近对话、测验作答与反馈。参考资料会通过 DSH 当前默认模型发送给其提供方；不会另发第三方请求，也不在本插件中存储 API Key。
- **参考资料解析**：文件内容在 Host 本机进程解析，不调用外部命令；无 OCR，扫描/图片 PDF 会明确报错；加密 PDF 需先解除密码保护；旧版 `.doc` 不支持，请先转为 `.docx`。
- **单用户/单 profile**：学习记录是当前 DSH profile 的本地学员记录，不是多租户 LMS，没有账号隔离、班级或教师后台。若多人共用同一 DSH profile，他们会共享同一份数据。
- **AI 不是裁判**：AI 学情评估是基于课程内证据的教学反馈，不是心理测评、正式学分或高风险决策依据；模型输出可能出错，请以教师与学习者的判断为准。
- **模型故障**：生成/简单题评分/助教/评估均有明确回退和 `warning`；**不**将离线回退伪装成模型成功。

---

## 配置（可选）

在 profile 的 `cordis.patch.yml` 覆盖 `openmaic` 行（或你的 bundle 的组合层）即可。全部字段都有安全默认值：

```yaml
- id: openmaic
  name: dsh-openmaic
  config:
    # 留空 = 使用 DSH 当前默认模型（推荐）
    provider: deepseek-account
    model: deepseek-flash
    # 可选；默认取模型支持的最低推理档，减少辅助调用延迟
    reasoningEffort: low
    # 各阶段 token/超时预算（毫秒）
    # 默认自动：规划上限 = min(8200, 2800 + 500×课时数)
    # planMaxTokens: 8200
    planTimeoutMs: 90000
    # 每次两课时扩写的上限；默认 8000
    generationMaxTokens: 8000
    generationTimeoutMs: 180000
    gradingTimeoutMs: 60000
    tutorTimeoutMs: 60000
    evaluationTimeoutMs: 70000
    # 数据位置（二选一）
    dataDir: C:\Users\yourname\.dsh\openmaic
    # dataFile: C:\Users\yourname\.dsh\openmaic\data.json
```

说明：

- 只设置 `provider` 或只设置 `model` 会被视为不完整覆盖，插件不会静默切换到其他模型（AI 路径会回退/离线）。
- 插件不为每节课/每场景单独存模型；同一课程记录生成时的 `provider/model`。
- 修改数据位置不会自动迁移旧数据；请先备份并在新位置保留原 `data.json`。

---

## 给开发者的架构

```
src/
  host.js        DSH Host 入口：apply、鉴权 RPC（/api/openmaic/rpc）、健康检查、openmaic 工具
  service.js     唯一业务服务 OpenMaicService：UI 与 Agent 工具共用；规划→分批扩写→质量门→离线兜底
  ai.js          ctx.llm 桥接：模型路由、流式聚合、超时/取消、JSON 解析与一次修复
  curriculum.js  输入规范化、两阶段/分课提示词、本地兜底蓝图、模型输出→严格课程模型、离线模板
  planning.js    弹性课时、信息负荷区间/质量检查（不是香农熵）
  documents.js   PDF/DOCX/TXT/MD 本机解析、限额、编码回退、长文均匀节选与来源元数据
  demo.js        内置示例课原始数据（独立编写）
  grader.js      确定性判分、启发式短答、AI 评分结果规范化、掌握度/本地&AI 评估规范化
  tutor.js       助教系统提示词、场景上下文装配、离线引导回复
  store.js       JsonStore：原子写、串行变更、坏文件备份、schema 版本
  errors.js      稳定错误码（INVALID_ARGS / NOT_FOUND / MODEL_UNAVAILABLE 等）
  utils.js       小工具（id、裁剪、列表规范化）
client.js        DSH 浏览器模块（单文件 React，无 JSX/build；主题 token、完整 UI）
locale/          插件元数据 zh/en
docs/            契约、调研笔记、详情图、用户文档
tests/           Node 原生测试（无外部测试框架）
scripts/         打包/清单静态检查
```

### 请求路径

```
浏览器 (DSH 页面)
   └─ POST /api/openmaic/rpc  {action, params}      （同源、DSH 鉴权 required）
         └─ openmaic Host 行 → OpenMaicService.dispatch
                ├─ JsonStore (data.json)
                ├─ AiBridge → ctx.llm.stream → 默认 provider/model
                └─ 课程/评分/评估逻辑

DSH Agent
   └─ 原生工具 openmaic → OpenMaicService.dispatch（同一实现、同一数据）
```

### 测试

```powershell
node --test tests/
node scripts/check-package.mjs
node --check src/host.js
node --check client.js
```

`tests/service.test.mjs` 与 `tests/upgrade.test.mjs` 使用临时目录 + Fake AI 覆盖：示例课结构、客观题判分、简答 AI/启发式回退、助教角色/提示词不泄题/离线回退、AI/本地评估、档案与反馈、两阶段生成与离线回退、英文 5 课时离线生成、脏模型输出规范化、删除级联、跨重启数据恢复；以及 PDF/DOCX/TXT/MD 解析（真实 Chrome 生成 PDF 与 python-docx 生成 DOCX 样本）、表格/标题/GBK/扫描件/加密 PDF/损坏 DOCX、文件限额、长文节选、弹性 3–12 课时与离线 12 课时、自动/手动课时负荷门、4 文件接入真实提示词、两课时分批扩写、批失败重试、拆成单课、规划失败救援与主题推导。

当前 DSH 实时验收记录见 [docs/VERIFICATION.md](docs/VERIFICATION.md)；0.2.0 追加能力与真实证据见 [docs/UPGRADE-0.2.md](docs/UPGRADE-0.2.md)；0.3.0 超大 PDF 与精准分页见 [docs/LARGE-PDF-0.3.md](docs/LARGE-PDF-0.3.md)。

---

## 设计取向与已知边界

**取向**

- 教学上采用逆向设计：先目标，再评价证据，再学习活动；强调可验证的问题、反例与反思，不把“生成内容”本身当作学习。
- 多智能体并非为了堆角色：AI 教师负责讲解/追问，AI 同学负责不同视角与反例，助教只有“老师/同学”两种真实可调用的发言身份，避免无意义的大群聊。
- AI 输出永远是不可信输入：所有模型 JSON 都经过结构校验/规范化；分数被夹在合法范围；推荐课时 ID 必须存在；不存在的引用不会被保留。
- 学习评价优先证据：每个维度的分数都有本地记录可解释，AI 只能基于给定证据解读，不能改写原始 attempt。

**已知边界（v0.3.0）**

- 不做 PPTX/HTML/ZIP 导出与 OpenMAIC 运行时互通；不调用 OpenMAIC 在线服务，也不复用其源码/提示词/模板。课程是可移植的本地 JSON（`data.json` 中的 `courses`）。
- 交互实验是**原生引导式**（预测→步骤→解释→清单），不是任意 HTML/JS 沙箱；PBL 是里程碑清单 + 量规，不提供逐里程碑的 AI 自动批改或多人协作。
- 不包含语音 TTS 接口；界面可选使用浏览器自带 `speechSynthesis` 朗读讲解，是否可用取决于运行环境。
- 参考资料支持 PDF/DOCX/TXT/MD，只读取已有文本层，不做图像识图/OCR、旧版 `.doc`、PPT/Excel 或联网检索。无文本层的扫描/图片 PDF 会被明确拒绝；加密 PDF 需先解除密码保护。可选 `pdfPageRanges` 只提取指定物理页；未指定时按页数/字数上限读取，长文做均匀节选，不是完整 RAG/向量检索。分页模式会带页码标记并要求模型引用页码，但仍不是逐字级的自动事实校验。
- 生成可靠性做了两课时分批、重试、拆批与本地规划蓝图救援，但模型提供方持续不可用/认证失败时仍会按设计诚实回退离线模板并带 warning；离线模板不会冒充已读取参考内容。
- 评估/掌握度是基于本插件内测验与进度的教学性推断，未做心理测量学标定；对知识点的归并只按名称做简单聚合。
- UI 先完整提供中文；英语课程内容可生成，界面文案按内部字典有限切换（以中文为主）。
- 单用户本地 profile；没有权限模型、多用户隔离、云同步、导入导出 UI、或与 DSH Session 日志的逐事件绑定。数据随 profile 持久化，但不属于 DSH Session 日志。

**可能的下一次迭代**：PBL 里程碑 AI 点评与提交、课程 JSON 导入/导出、场景编辑（用 AI 重写某一幕）、教师视角/多学习者档案、间隔重复与复习队列、真实 OpenMAIC 课堂 ZIP 适配器（单独可选包）。

---

## 与 OpenMAIC 的关系与许可证

- [OpenMAIC](https://github.com/THU-MAIC/OpenMAIC) 是清华大学 THU-MAIC 团队的开源多智能体互动课堂项目。本插件**独立实现**，不复制、不翻译、不内联其源代码、提示词、模板、SDK、素材或生成结果，也不依赖其 Next.js/PostgreSQL 运行时或在线服务。
- 我们借鉴的是公开介绍的教学模型：两阶段“大纲 → 场景”的生成管线、多种场景（幻灯片、测验、互动/PBL）、AI 教师 + AI 同学 + AI 助教的角色分工，以及“即时反馈、解释理由、识别盲点、建议下一步”的评价取向。我们的 `discussion` 升格为独立场景、原生引导式 `experiment` 替代任意 HTML 仿真、rubric/掌握度/报告结构等属于本插件自己的设计。
- **许可证口径**：OpenMAIC 官网（截至 2026-12-23）仍标注 AGPL-3.0；其 GitHub 仓库当前（v0.3.0 起重许可）的 LICENSE / 仓库元数据显示为 **MIT**。来源之间存在差异，详见 [docs/research/openmaic-notes.md](docs/research/openmaic-notes.md)。无论以哪个为准，本插件均不复制其代码，因此不受其代码许可证约束；本插件自身以 [MIT](LICENSE) 发布，与 THU-MAIC 无隶属或背书关系。
- 官方参考：[OpenMAIC 中文官网](https://openmaic.io/zh/)、[快速上手](https://open.maic.chat/docs/zh-cn/getting-started)、[GitHub](https://github.com/THU-MAIC/OpenMAIC)。

## 参考的 DSH 扩展点

- 当前运行版本：`0.3.0-rc.4`（`DSH Host Runtime.getVersion`）。
- 已使用：`ctx.tools.register`、`ctx.webServer.register`（同源鉴权路由）、`ctx.get('llm')` / `ctx.llm.stream`、`ctx.get('agentDefaultModel')`、`ctx.effect`、`ctx.logger`。
- Client：`ctx.slots.inject` + `ctx.slots.register`，注册 `main` 与 `sidebar.panellist`；`window.__ModuleLoader__.load`；主题 token `--dsw-alias-*`。
- 数据独立于 Session 日志；不修改 DSH 会话格式、不写 profile 文件（安装由 `plugin_manager` 完成）。

## 文档索引

- [docs/CONTRACT.md](docs/CONTRACT.md) — Host ↔ Client RPC 契约（真实 action/字段）
- [docs/research/openmaic-notes.md](docs/research/openmaic-notes.md) — OpenMAIC 公开资料调研与独立实现边界
- [docs/VERIFICATION.md](docs/VERIFICATION.md) — 当前环境验收记录、已测/未测与修复
- [docs/UPGRADE-0.2.md](docs/UPGRADE-0.2.md) — 0.2.0：参考资料读取、弹性课时、可靠生成、深浅色按钮与真实验收
- [docs/LARGE-PDF-0.3.md](docs/LARGE-PDF-0.3.md) — 0.3.0：128 MB 大文件支持、RPC 信封同步、PDF 精读页码与实证
- [docs/UX-REVIEW.md](docs/UX-REVIEW.md) — 独立 UX 评审（7.5/10，无 P0，2 个 P1）
- [docs/UX-RESOLUTION.md](docs/UX-RESOLUTION.md) — UX 评审处理结果（P1 已修复并真实复核、P2 处理/剩余项）
- [docs/UX-REVIEW-0.2.md](docs/UX-REVIEW-0.2.md) — 0.2.0 追加 UX 评审（7.8/10，无 P0，1 个 P1）
- [docs/UX-RESOLUTION-0.2.md](docs/UX-RESOLUTION-0.2.md) — 0.2.0 UX 发现处理清单（P1 已修、P2 处理/顺延）
- [docs/DETAIL.zh.md](docs/DETAIL.zh.md) / [docs/DETAIL.en.md](docs/DETAIL.en.md) — 插件详情页配图文档

---

**一句话**：OpenMAIC 学堂不是把“聊天框”改名叫课程，而是把 DSH 的模型、工具与原生界面连成一个真正能学完、能评价、能被 Agent 调用的教学闭环。
