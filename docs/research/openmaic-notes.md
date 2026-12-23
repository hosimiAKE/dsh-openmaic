# OpenMAIC 调研笔记：教学模型、许可边界与 DSH 原生插件映射

> 调研日期：2026-12-23（Asia/Shanghai）；以下链接均为该日访问。来源标记 [S#] 对应文末来源表。
>
> 性质：公开资料桌面调研，供 DSH 原生 OpenMAIC 课程插件做设计底稿。本文不是 OpenMAIC 官方文档，也不是法律意见；凡标为“我们的设计/建议/映射”的内容，均不是 OpenMAIC 官方事实。

## 摘要

- OpenMAIC（Open Multi-Agent Interactive Classroom）是清华大学 THU-MAIC 团队开发的开源多智能体互动课堂平台，官方定位是把任意主题或上传材料转化为可互动的 AI 课堂。[S1][S3]
- 官方课程生成管线是**两阶段**：先产出结构化大纲，再把大纲每一项生成为场景；官方列出的四类场景是 slide、quiz、interactive HTML simulation、PBL。[S1][S3]
- 官方课堂角色包括具有不同风格的 AI 教师、提供辅助的 AI 助教、参与讨论和辩论的 AI 同学。讨论、圆桌辩论、自由问答在官方材料中属于**互动模式**，不是与四类场景并列的第五类生成场景。[S1][S7][S8][S13]
- 评分理念不止于“给分”：官方强调与学习目标对齐、实时或按里程碑反馈、解释对错原因、识别知识盲点并给出下一步建议；PBL 还提供评价标准并逐里程碑点评交付物。[S1][S7][S9]
- 许可证存在官方口径差异：官网仍标 AGPL-3.0，但 GitHub 仓库元数据、LICENSE 文件与 v0.3.0 发布说明均表明仓库已重许可为 **MIT**。不能把 AGPL-3.0 写成仓库当前许可。[S1][S4][S5][S6]
- 我们的边界：不复用 OpenMAIC 的源码、提示词、模板或 SDK，不连接其在线或自建服务，只借鉴教学法与交互模型；第 3 节是独立设计建议。

## 1. 官方事实（截至访问日公开来源可核对的内容）

### 1.1 两阶段生成管线

| 阶段 | 官方描述 | 产物 |
| --- | --- | --- |
| ① 大纲 Outline | AI 分析用户输入——主题描述或上传的文档——生成结构化的课程大纲。[S1] | 结构化课程大纲；官方 Skill 文档描述随后还会生成课程专属智能体、按顺序生成场景及旁白/图像/视频。[S15] |
| ② 场景 Scenes | 把大纲中的每一项转化为丰富的多媒体场景。[S1] | 带语音旁白的幻灯片、带评分标准的测验、互动 HTML 模拟、项目制学习活动。[S1][S3] |

补充：当前 README 还把“两阶段课程生成”与“实时多智能体互动”分列说明；两阶段解决课程内容搭建，课堂上的讨论、问答和反馈是运行时的交互层。[S1][S3]

官方仓库还公开了面向外部 Agent 工作台的 OpenMAIC Skill：它是一份确认式操作 SOP，覆盖安装、配置、生成与二次开发，强调状态变更前征得用户确认、使用 OpenMAIC 服务端模型配置。[S12] 其生成流程参考补充了上表的服务端细序。[S15] 上游的 Skill 是操作与接入 OpenMAIC 的引导，不是本插件可直接复用的教学运行时；我们只研究其公开流程描述。

### 1.2 四类场景（官方 scene / classroom components）

| 场景类型 | 官方功能描述 | 教学交互要点 |
| --- | --- | --- |
| slide 幻灯片 | AI 教师用语音旁白授课，配聚光灯与激光笔动画。[S1][S3] | 以讲授、演示、提问推进；官方另列共享白板可用于板书和逐步演算。[S1][S8] |
| quiz 测验 | 单选、多选、简答题；带评分标准生成，实时 AI 评分与反馈。[S1][S3][S7] | 即时反馈不仅判对错，还解释正确答案的理由或推理出错的位置。[S7] |
| interactive 互动实验 | AI 生成自包含 HTML 实验：物理模拟器、数据可视化、流程图、概念演示；用滑块、按钮等调参并观察结果。[S10] | “做中学”：操控变量、观察结果、建立直觉；当前 README 还列出 3D、模拟、游戏、思维导图、在线编程等深化互动形态。[S3][S10] |
| project / PBL 项目制学习 | 自动生成项目情境、角色、里程碑、交付物与评价标准；学生选角色，AI 同学补足其他角色。[S9] | 逐里程碑完成具体交付物；AI 教师在每个里程碑点评质量、改进建议、与概念的联系及下一步。[S9] |

> 术语提醒：官网的“课堂讨论 / 圆桌辩论 / 自由问答（协作问答）”属于多智能体互动模式，不是官方四类 scene 之一。[S1][S8] 本插件若把 discussion 设为与 quiz 并列的 scene 类型，那是我们的建模选择（见第 3 节）。

### 1.3 多智能体角色

| 角色 | 官方公开描述 | 解读与证据边界 |
| --- | --- | --- |
| AI 教师 | 具有不同教学风格，负责讲授、答疑、评分与引导讨论；AI 教师专题列出四种可配置人设：Patient Tutor（耐心引导）、Socratic Questioner（苏格拉底式提问）、Energetic Lecturer（活力讲授）、Expert Mentor（专家导师）。[S1][S7][S8] | 同一门课可由教师智能体按节奏推进；讨论中负责主持、点名 AI 同学分享观点、引导辩论。[S7][S8] |
| AI 同学 | 作为同伴参与讨论和辩论，主动提问、分享观点、提出质疑。[S1][S8] | 团队 2024 年预印本给出早期四种同学原型：Class Clown、Deep Thinker、Note Taker、Inquisitive Mind，并称可自定义。[S13] 这是预印本描述，不等同于当前产品全部人设。 |
| AI 助教 | 官网概览称 AI 助教“提供辅助帮助”。[S1] | 预印本进一步称 AI 助教维护课堂秩序、防止内容偏离；[S13] 当前官网专题页对助教的具体职责着墨较少，宜视为早期设计说明而非完整现行规格。 |
| 导演 / 管理智能体（编排角色，非教学角色） | 官网称由导演智能体决定何时教师讲、何时同学讨论、何时让学生参与；[S8] 官网技术栈称由 LangGraph 状态机驱动。[S1] | 它属于编排层，不应当作“第四位课堂角色”；当前 README 的架构描述与官网技术栈表述有差异，见第 4 节。[S3] |

### 1.4 课堂互动与反馈

- **课堂讨论**：AI 智能体主动发起主题讨论；学生可随时加入或被 AI 教师点名回答。[S1][S8]
- **圆桌辩论**：多个具有不同人设与观点的智能体讨论议题，并用白板图示论点，以多元视角促进批判性思维。[S1][S8]
- **自由问答 / 协作问答**：学生自由提问，AI 教师以讲解、幻灯片、图表或白板绘图回应；协作问答中同学补充观点。[S1][S8]
- **随堂反馈**：测验是即时评分与解释性反馈；PBL 是里程碑式点评与下一步指导；互动实验则以可视化和操作结果作为即时反馈。[S1][S7][S9][S10]
- **适应性线索**：官网称导演智能体可依内容复杂度调整课堂节奏；[S8] 预印本称智能体会依据学生表现持续调整教学过程与部分内容。[S13]

### 1.5 AI 评分理念（官方可核对表述）

- **目标对齐**：测验自动生成时强调与学习目标对齐，题型含单选、多选、简答。[S1]
- **解释性而非单分数**：AI 评分提供即时详细反馈，识别知识盲点并建议个性化学习路径；[S1] 对单选与简答均给出个性化反馈，解释答案为何正确、推理在哪里出错。[S7]
- **表现性评价**：PBL 的评价标准随项目一起生成；每个里程碑由 AI 教师评价具体交付物的质量，并给出改进建议、概念联系和下一阶段指导。[S9]
- **“试错—后果—复检”补充**：实验性职教任务引擎文档要求为错误判断提供步骤阻断、复检等操作后果反馈，并支持重置；同时明确其内部步骤状态**不是**平台持久化考核记录，也**不是**物理仿真，且生成页面需人工检查。[S11]
- **未公开 / 未核实**：本次已读官方页面未给出 rubric 字段与权重、掌握度计算公式、学习报告结构，也未说明评分是否有人工复核。因此后文的 rubric、掌握度、报告均为我们的设计，不应归因于 OpenMAIC。[S1][S3][S7][S9]

### 1.6 许可证：官网与仓库当前口径不一致（重要）

| 来源（访问日 2026-12-23） | 公开表述 |
| --- | --- |
| 官网中文首页 FAQ 与页脚；AI 教师、多智能体、PBL、实验等专题页页脚 | “采用 AGPL-3.0 许可证发布”，并称提供商业授权。[S1] 各专题页页脚同样标注 AGPL-3.0。 |
| GitHub 仓库元数据 API（默认分支 main） | `license.spdx_id` 为 `MIT`。[S4] |
| GitHub LICENSE API | LICENSE 文件为 MIT License，`license.spdx_id` 为 `MIT`；版权行 “Copyright (c) 2026 THU-MAIC”。[S5] |
| v0.3.0 发布说明（published_at 2026-06-29T02:38:27Z） | “Relicense the project from AGPL-3.0 to MIT”，即从 AGPL-3.0 重许可为 MIT。[S6] |
| 当前 README | 徽章与文末 License 均写 MIT，更新日志称 v0.3.0 “relicensed to MIT”；并说明个别随仓库分发的第三方包保留各自许可（如 `mathml2omml` 为 LGPL-3.0-or-later）。[S3] |

**结论**：可以确认官网**仍标注** AGPL-3.0；但仓库当前实际许可是 **MIT**，且重许可有官方发布说明佐证。两处官方来源不一致的原因（例如官网未同步）未找到官方解释，属于推测。对插件文档的建议写法是：“OpenMAIC 官网标注 AGPL-3.0；其 GitHub 仓库自 v0.3.0 起改为 MIT。本项目不复用其源码，仅借鉴教学法。”本插件独立实现策略不因上游是 AGPL 还是 MIT 而改变。

## 2. 独立实现边界（我们的立场）

1. **不复用上游代码与制品**：不复制、改写、翻译或内联 OpenMAIC 的源代码、提示词、场景模板、DSL、SDK、素材或生成结果；不把其仓库作为依赖、子模块或构建输入。这里的“借鉴”仅指公开描述的教与学关系、流程与交互模式。
2. **不依赖其运行服务**：插件不调用 openmaic.io、open.maic.chat 或任何自建 OpenMAIC 实例的 API；不要求用户部署其 Next.js 应用、PostgreSQL、渲染服务或 LangGraph。官方当前快速上手也表明它是需要独立服务端与数据库的应用，而不是本插件必须嵌入的组件。[S2]
3. **自有数据与规则**：课程 schema、提示词、rubric、掌握度模型、报告格式、界面与状态机均由本项目独立设计、独立实现；DSH 原生插件复用 DSH 会话、模型、工具与界面能力，自带独立命名与图标，并明确标注“非官方独立实现”。
4. **对 AGPL 官网口径保持保守**：即使仓库当前为 MIT，官网页脚仍主张 AGPL-3.0；在权利人不澄清前，不把“官网说 AGPL”当作可复制其表达的许可依据，也不把“仓库是 MIT”当作可照搬其整套实现的捷径。本文不构成法律意见，发布前应由项目负责人做合规复核。
5. **许可与学术引用分开**：仓库代码许可不等于论文许可；[S13] 预印本页面标注 CC BY-NC-ND 4.0。我们只转述公开观点并注明出处，不转载其图表或大段正文。

## 3. 映射设计建议：DSH 原生插件怎么承接这套教学模型

> 以下是我们的产品与工程建议，不是 OpenMAIC 官方功能承诺，也不是对当前代码的验收报告。落位已对照本仓库当前设计约定 `docs/CONTRACT.md` 及 `src/curriculum.js`、`src/grader.js`、`src/ai.js`（2026-12-23 只读核对；团队仍在实现，如与最终代码冲突，以最终代码为准）。总体方案是 DSH 原生插件：Host 注册同源 RPC、Agent 工具与插件自有 JSON 存储；Client 用 DSH 的 `sidebar.panellist` 与 `main` 槽位渲染；生成、评分、助教均走 DSH 当前模型路由，不另存 API Key。

| 能力域 | 从 OpenMAIC 借鉴的教学模型（官方依据） | 本仓库的 DSH 原生落位（我们的设计 × 当前契约） |
| --- | --- | --- |
| course / lesson / scene | 主题/材料 → 结构化大纲 → 逐项生成场景。[S1] README 当前工作台亦提到多课课程规划与课程/文件夹管理，但未公开承诺固定三级 schema。[S3] | 契约已有 `Course → lessons[] → scenes[]`：`course` 存目标、教师/同学人设与课程序列，`lesson` 存 objectives 与场景顺序，`scene` 为 slide、quiz、discussion、experiment、project 五种类型之一。由 Host 规范化并存入插件自有 JSON（默认 `DSH_HOME/openmaic/data.json`），不写工作区课程文件，也不依赖上游数据库；避免把整门课塞进一次对话。 |
| 生成管线与状态 | 两阶段：先大纲、后场景；场景生成可携带旁白、媒体等后续步骤。[S1][S15] | 两阶段落为契约中的 `generation.pipeline = 'plan-expand'`：`src/curriculum.js` 提供 `buildPlanPrompt`（大纲）与 `buildExpandPrompt`（展开）；契约还列有 single-pass、template、curated，AI 不可用或结构化生成失败时回退离线模板。`generation.mode/pipeline/warning` 必须如实展示，离线不能冒充 AI 成功。当前契约没有后台任务队列；逐场景重试与媒体后处理列为后续建议。 |
| slide | 教师讲授配语音、聚光灯、激光笔等；核心仍是清晰讲解与引导。[S1][S3][S7] | 文本原生授课卡：契约字段为 `title/eyebrow/bullets/narration/board`，由 Host/Client 在课程面板原生渲染，不生成任意 HTML，不做 TTS、激光笔。教师讲解由结构化要点、旁白稿与 `ask_tutor` 对话承担。当前设计是一个学习教练（默认“先追问、再示范、最后让你亲手练习”）加 `TutorMode` 辅导模式，而不是上游四种独立教师人设；多种教师风格可后置。 |
| quiz | 单选、多选、简答；面向目标、实时评分、解释错因与下一步。[S1][S7] | 契约字段覆盖 single/multiple/short、选项、`correctOptionIds`、`referenceAnswer`、rubric、points、explanation、knowledgePoint、difficulty。`gradeObjective` 对选项集合确定性判分；简答优先 AI 按 rubric 评分，失败回退带 warning 的透明启发式，`gradedBy` 区分 deterministic、ai、heuristic。`QuizAttempt` 保存每次得分、反馈、criteria 与 knowledgeGaps，重试取最佳作为掌握度证据。 |
| discussion | 课堂讨论、圆桌辩论、自由问答；同学有不同人设，教师主持并总结。[S1][S7][S8] | 契约把 discussion 升为一等 scene（`prompt/context/teacherPrompt/classmateOpeners`）；`ask_tutor` 支持 `role` 为 teacher 或 classmate、`mode=auto/explain/socratic/hint/debrief`、`classmateId`。由 Host 按角色提示调用当前 DSH 模型生成回复，同一会话内轮流发言，不并发多个 Agent；`TutorMessage` 标注 speaker、speakerName、mode、modelUsed，AI 不可用时返回离线引导并标明 offline。上游的圆桌辩论、被点名等更复杂流程当前仅部分映射，后续可加。 |
| experiment | 调参、观察、可视化反馈；官方职教实验还强调错误判断的后果反馈，但声明不是持久考核记录或物理仿真。[S10][S11] | 契约已有原生引导式实验：`goal`、`steps`（instruction/observation）、`predictPrompt`、`explainPrompt`；由 DSH 原生 UI 渲染步骤，并用进度清单与笔记记录观察。**不做**模型即时生成的 HTML/iframe，也不冒称物理仿真；调参类模拟、程序运行暂不在当前契约内，若后续加入应在 DSH 沙箱或受控工具中运行并明确提示。 |
| project | 角色选择、里程碑、交付物、评价标准；AI 教师逐里程碑点评。[S9] | 契约已有 PBL 场景：`scenario`、`drivingQuestion`、`roles`、`milestones`（含 deliverable）、`rubric`（criterion/description/weight）；进度可勾选里程碑并记笔记。与上游逐里程碑 AI 点评相比，当前契约只有课程级 `evaluate_course`，尚无独立里程碑提交评分；建议后续补“提交物 → 证据 → 反馈 → 重交”闭环，在此之前不应宣称已实现上游的 PBL 评价。 |
| AI 助教角色 | 官网称 AI 助教提供辅助；预印本称其维护课堂秩序、防止内容偏离；教师负责主讲、提问、评分、主持。[S1][S7][S13] | 当前契约把可见角色压缩为 `teacher` 与 `classmate`：教师/学习教练承担主讲、答疑、评分与学情评价，AI 助教职责并入 `ask_tutor` 的辅导模式（auto/explain/socratic/hint/debrief）。设计原则是先诊断卡点，再给分层提示、类比、复述与下一步；学生先尝试后不直接抛出完整答案；跑题或挫败时拉回目标或降低难度。AI 同学用批判追问者、行动派等人设补充视角；所有回复明确标注 AI 角色，不冒充真人。 |
| 评价：rubric | 官方只说明测验带评分标准、PBL 有评价标准与里程碑反馈，未公开 rubric 结构。[S1][S9] | 契约已有测验 rubric（criterion、weight）与 PBL rubric（criterion、description、weight），简答 AI 评分返回逐条 criteria 的 met/note；但尚未把 rubric 维度强制绑定 lesson objectives，也没有等级描述或人工复核实体。建议下一版为每维补目标、可观察表现等级、证据来源，并保留学生自评与教师修正入口，不把单次 AI 分数当终局裁决。 |
| 评价：掌握度 | 官方强调识别盲点、个性化路径；未公开掌握度模型。[S1] | 当前契约按 `knowledgePoint` 记 `bestPercent` 与 `attempts`，课程证据取每个已答测验的最佳得分均值；这是透明、可解释的基线，不是上游公开的掌握度算法。需注意最佳分可能高估稳定掌握、未测知识点不出现。建议报告同时显示最近一次、尝试次数与趋势，未测或样本少标“待评估”，并明确它只是学习建议而非正式成绩。 |
| 评价：报告 | 官方强调即时反馈与个性化学习路径；未公开报告格式。[S1][S7] | 契约的 `Evaluation` 已有学情总评结构：overallScore、level、summary、criteria（概念掌握、学习推进、应用与探究、反思与迁移）、strengths、gaps、nextSteps、recommendedLessonId、teacherNote、evidence；`get_archive` 汇总课程评价、最近作答与学习反馈。AI 不可用时本地统计评估标 `mode='local'` 与 warning；建议 AI 只润色叙述、不得改证据，Markdown/PDF 导出与教师人工评语列为后续增强。 |

### 3.1 当前覆盖与后续优先级（我们的建议）

- **当前契约已覆盖的闭环**：AI 或离线生成课程 → 学习五种场景 → 客观题确定性判分、简答题 AI/启发式评分 → 学习教练对话 → 课程级学情评价与档案汇总。当前重点是测试并如实标注离线降级、AI 分数与证据边界。
- **建议下一步优先补**：① PBL 逐里程碑提交与反馈；② 简答 rubric 的逐条证据、评分校准与人工复核；③ 掌握度从 bestPercent 升级为含最近表现、尝试次数、待评估标记；④ discussion 的完整主持、辩论与被点名模式；⑤ 报告 Markdown 导出。TTS、白板、激光笔、视频导出不是当前教学闭环的必需项。
- **明确不做**：不照搬其 Web 课堂运行时、生成式 HTML/UI 全量渲染、多模型路由、语音/视频管线或整个 Skill 包；保持 DSH 原生服务、模型路由、自有存储与界面。

## 4. 口径差异、限制与尚未回答

- **官网与当前仓库不完全同步**：官网首页与专题页仍写 LangGraph 状态机、28+ 动作类型及 AGPL-3.0；[S1][S8] 当前 README 的 Key Architecture 则写服务端 Pi director loop、21 种动作类型与 MIT。[S3] 本文只采用双方一致或可明确归属的教学层描述，不把实现栈细节当作稳定事实。
- **预印本不是最终版**：团队 2024-09-05 的 arXiv 预印本题为 “Reshaping…” 并描述较早期 MAIC；[S13] 官网引用的是 JCST 2026 的 “Reimagine…” 版本（DOI: 10.1007/s11390-025-6000-0）。[S1][S14] 本次未读 JCST 全文，角色细节主要来自官网与预印本交叉核对。
- **官方自述未独立验证**：官网称在清华 700+ 名学生中验证并发表论文；[S1] 本文未独立复现实验，不评价学习成效大小。
- **未实测产品**：本文是公开资料调研，未注册或运行 OpenMAIC，也未核对其当前代码行为；如后续要声称“OpenMAIC 实际如何评分/掌握度如何计算”，须另做产品实测或读官方规格，不能由本文推断。
- **给插件文案的底线**：写“受 OpenMAIC 教学模型启发”“参考其公开描述的两阶段生成、角色分工与反馈理念”，不写“复刻/内置 OpenMAIC”“与 OpenMAIC 评分一致”，也不要沿用其名称、Logo 使人误认官方关系。

## 5. 参考链接（给插件文档的简短清单；访问日期均为 2026-12-23）

- [S1] [OpenMAIC 官网中文首页](https://openmaic.io/zh/) — 定位、两阶段管线、四类场景、三类角色、评分与互动概览；许可证官网口径。
- [S2] [官方中文文档·快速上手](https://open.maic.chat/docs/zh-cn/getting-started) — 当前部署/运行形态与导出方式，用于确认它不是可内嵌的零依赖组件。
- [S3] [THU-MAIC/OpenMAIC GitHub 仓库与 README](https://github.com/THU-MAIC/OpenMAIC) — 功能、当前架构与 MIT 许可证；具体细节以 main 当日内容为准。
- [S4] [GitHub API：仓库元数据](https://api.github.com/repos/THU-MAIC/OpenMAIC) — `license.spdx_id = MIT` 的机器可读佐证。
- [S5] [GitHub API：LICENSE 文件](https://api.github.com/repos/THU-MAIC/OpenMAIC/license) — MIT License 原文（base64）与许可元数据。
- [S6] [v0.3.0 发布说明](https://github.com/THU-MAIC/OpenMAIC/releases/tag/v0.3.0) — “Relicense the project from AGPL-3.0 to MIT”的官方公告。
- [S7] [官方专题：AI Teacher Assistant](https://openmaic.io/openmaic-ai-teacher-assistant.html) — 四种教师人设、智能评分解释、答疑与主持讨论。
- [S8] [官方专题：Multi-Agent Learning](https://openmaic.io/openmaic-multi-agent-learning.html) — 导演智能体、讨论/辩论/协作问答、角色分工。
- [S9] [官方专题：Project-Based Learning](https://openmaic.io/openmaic-project-based-learning.html) — 角色、里程碑、交付物、评价标准与逐里程碑反馈。
- [S10] [官方专题：Interactive Simulation](https://openmaic.io/openmaic-interactive-simulation.html) — 自包含 HTML 实验、可调参数与即时可视化。
- [S11] [官方中文文档·职教任务引擎（实验性）](https://open.maic.chat/docs/zh-cn/vocational-task-engine) — 后果反馈、完成标准与“非持久考核记录/非物理仿真”的官方边界。
- [S12] [官方仓库：OpenMAIC Skill 入口](https://github.com/THU-MAIC/OpenMAIC/blob/main/skills/openmaic/SKILL.md) — 面向外部 Agent 工作台的配置/生成/二开 SOP，强调变更前确认、使用服务端模型配置；不是本插件要复用的代码。
- [S13] [arXiv:2409.03512 预印本](https://arxiv.org/abs/2409.03512)（[HTML 全文](https://arxiv.org/html/2409.03512v1)）— 团队早期 MAIC 论文；用于角色分工与“1 学生 + N AI 智能体”的理念佐证。
- [S14] [JCST 2026 论文 DOI](https://doi.org/10.1007/s11390-025-6000-0) — 官网引用的最终研究入口；本次未读全文。
- [S15] [官方 Skill·生成流程参考](https://github.com/THU-MAIC/OpenMAIC/blob/main/skills/openmaic/references/generate-flow.md) — 说明服务端生成顺序：大纲 → 课程专属智能体 → 场景、旁白与媒体；仅作流程研究，不复用其脚本。

> 插件 README 如需最短引用集：S1、S3、S6、S7、S9、S12。
