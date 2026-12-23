# 验收记录 · dsh-openmaic 0.1.0

- 验收日期：2026-12-23（Asia/Shanghai）
- 运行环境：DeepSeek Harness Desktop，profile `desktop`
- DSH 版本：`0.3.0-rc.4`（Host `Runtime.getVersion`）
- 默认模型：`deepseek-account · deepseek-flash`（profile `agent-default-model`）
- 数据：`C:\Users\86139\.dsh\openmaic\data.json`

> 本文件只记录实际做过并观察到结果的验收；未执行的项目明确标为“未验证”，不把安装成功或静态检查当作功能验证。

## 1. 安装与热加载

| 检查 | 结果 | 证据 |
|---|---|---|
| `plugin_manager install_bundle`（本地目录 `C:\Users\86139\Desktop\dsh-openmaic`） | `application: applied`，`warnings: []`，version 0.1.0 | 安装返回（`stage: enable`, `changed: true`） |
| Host 行状态 | `include:openmaic` / `dsh-openmaic` / enabled / fiber active | `plugin_manager list_plugins` |
| 修改 Host 源码后热加载 | `plugin_manager set_plugin(include:openmaic, enabled: true)` → `application: applied`，`warnings: []` | 热加载返回；随后工具列表出现新的 `openmaic` 工具 |
| Client slot | `sidebar.panellist` 出现 `id=openmaic, order=15, active=true`；`main` 出现 `key=openmaic`（随 UI 完成复核） | `cordis_inspect` / 界面复核见下 |
| 图标与显示元数据 | 图标为 36×36、原创几何 SVG；中英文 locale 带标题/描述/详情路径；`check-package` 校验通过（UI 完成后复核） | 见静态检查章节 |

## 2. 真实模型与原生工具链路（live-probe 实测）

验收由独立子代理通过已注册的原生工具 `openmaic` 完成，未读源码/未改文件/未伪造结果。全程 11 次调用无报错。

| 步骤 | 调用 | 实测结果 |
|---|---|---|
| 1 | `bootstrap` | 插件 0.1.0；模型可用 `deepseek-account · deepseek-flash`；初始 0 门课程；约 5.7 秒内（含首调）返回 |
| 2 | `create_demo_course` | 成功；`course_26a7afe5631c`《学会提问：让 AI 成为你的思考搭档》；`curated / offline`；提示为“内置示例课，不调用 AI”；3 课时 / 11 幕 / 4 测验 / 约 48 分钟；自动报名 |
| 3 | `get_course` | 返回全部 11 幕的真实 sceneId；四道 quiz 的 id、题型与答案可用 |
| 4a | `submit_quiz` 多选题 `scene_5dcf079c732d`，选 A/B/D | 10/10，确定性判分；最佳 100%；解析反馈正常；无 warning |
| 4b | `submit_quiz` 简答题 `scene_e83084ccfa09`（约 90 字回答） | **AI 按量规评分 9/10**；3 条量规均 ✓，反馈指出“未明说补上了哪一个关键信息”；无 warning |
| 5 | `ask_tutor`（teacher / socratic / 当前讨论场景） | 以“林知远”署名的苏格拉底式追问，引用本课内容与学员上次简答反馈；输出无 offline/回退标记（AI 成功） |
| 6 | `evaluate_course(useAi=true)` | `mode=ai`，模型 `deepseek-account · deepseek-flash`；总分 55/100“成长中”；4 个维度：概念掌握 95、学习推进 18、应用与探究 0、反思与迁移 70；含优势、待加强、下一步、推荐课时；无 warning |
| 7 | `get_archive` | 1 份评估 / 2 条答题记录 / 0 条反馈（反馈前）；课程标题附着正确 |
| 8 | `submit_feedback(5, just_right, "工具链路测试通过")` | 保存成功；再读档案为 1 条课程反馈 |
| 9 | `bootstrap` | 课程 0→1、完成场景 0/11→2/11、测验 0→2、平均 —→95%、学习约 0→8 分钟；已学课时仍 0（仅完成两幕，符合派生规则） |

### 真实课程生成（同一 live-probe 后续）

调用 `generate_course(topic="用第一性原理拆解一个商业问题", audience="产品经理与创业者", goals=[...2 条...], level="intermediate", language="zh", lessonCount=3)`：

- 成功创建 `course_894e1252db11`：《拆到不能再拆：用第一性原理重做商业决策》，副题“把‘我觉得’拆成可验证的事实，再用小实验换回真答案”。
- `pipeline=plan-expand`、`mode=ai`、`provider/model=deepseek-account · deepseek-flash`，**无 warning、无离线回退**。
- 结构：3 课时 / 12 幕 / 4 个测验（single×2、multiple×1、short×1）/ 约 60 分钟。
- 场景类型齐全：slide×5、quiz×4、discussion×1、experiment×1、project×1；discussion 有两位 AI 同学发言，experiment 4 步 + 预测/解释，project 3 个里程碑 + 量规，教师“林砚”与同学人设/白板/讲解稿/参考答案均有实质内容。
- 耗时：调用窗口上限约 34.7 秒（含模型与调度），一次成功。

### 最低结构门槛回归（强化校验后）

Lead 强化了 AI 课程最低结构要求（五类场景齐全、单选/多选/简答各至少 1、每节课至少 1 个 quiz、总场景 ≥9；未满足则先尝试单次生成，仍失败回退离线模板）。随后同一 live-probe 用真实模型调用一次 `generate_course(topic="如何设计一份让读者愿意读完的周报", audience="职场新人", goals=[...], level="beginner", language="zh", lessonCount=3)`：

- 成功创建 `course_0de74baafed9`《让周报不再被划走：三节课写出读者愿意读完的周报》；`pipeline=plan-expand`、`mode=ai`、`provider/model=deepseek-account · deepseek-flash`，**无 warning**；耗时窗口上限约 29.8 秒。
- 3 课时 / 12 幕：slide 3、quiz 3（single / multiple / short 各 1）、discussion 3、experiment 2、project 1；每节课都有测验；含教师“林知远”、两位 AI 同学“周予安/陈墨”、讲解稿、白板、参考答案与量规。
- 说明：此前经 UI 生成的一门《讲不明白，就是没学会：用费曼技巧拆解复杂概念》缺少 short 题型（当时校验尚未要求三种题型）；该课程已作为测试中间产物从最终数据中移除，新门槛回归以“周报”课为准。

**结论（仅限模型/工具链路）**：真实默认模型可完成规划→扩写、简答量规评分、助教对话与学情评估；无回退发生。此结论不代替 UI 验证。

## 3. 自动化测试

- `node --test tests/`：**11/11 通过**（含“最低结构门槛未通过→single-pass 尝试→离线模板回退”“评估新鲜度”“继续学习落点”单测；使用临时目录与 Fake AI，不依赖真实模型）。
- `node scripts/check-package.mjs`：通过（清单、patch、icon、locale、client 注册、require 白名单、无 body 追加等静态检查；最终运行见第 7 节）。
- `node --check`：Host 各模块与 `client.js` 通过。

## 4. 原生界面与 HTTP RPC

通过 CUA 对真实 DSH Desktop 窗口做 **Level 4 / background** 操作（未激活窗口、未用系统键鼠；accessibility tree 真实读取，非源码推断）：

| 验收项 | 操作 | 观察到的结果 |
|---|---|---|
| 侧栏入口与 RPC 鉴权 | 点击左侧栏“OpenMAIC 学堂”；另用 shell 未认证 GET `/api/openmaic/health` | 主面板打开并真实读到课程库数据；未认证 HTTP 返回 401，说明路由保持 DSH 同源鉴权要求 |
| 课程库 | 读取侧栏/主面板 | 标题、AI 就绪模型 chip、统计（课程/课时/场景/平均分/时长）、课程卡（进度/平均分/下次场景/继续学习/查看/删除）与已有真实数据一致 |
| 课堂 slide + 目录 | 打开 AI 课程《拆到不能再拆…》 | 课程目录 3 课 12 幕、进度条、讲授页的要点、教师讲解稿、白板、笔记、上一幕/下一幕、完成本幕、收藏均显示；点击目录第 3 幕切到 quiz |
| 测验提交闭环 | 在单选题选第②条 → “提交答案” | 服务端即时判分 10/10 / 100%，显示“已回答 1 次”、自动判分、反馈与解析；页面状态变为“已完成本幕”，课程进度 1/12 |
| AI 助教 | 在右侧输入“如果把第②条拆开，我第一步该核实什么？请先给提示，不直接说答案。”并发送 | 输入框清空，出现“我”的提问与“林砚 / AI 老师 / 引导”的 AI 回复；回复给出两个引导提示并反问，未直接给出答案；约 9 秒返回 |
| AI 学情评估 | 点击“AI 学情评估”，等待生成 | 页面切到评估视图，显示“AI 评估 / deepseek-flash”、起步、四维分数与说明、优势、下一步、gaps、知识点掌握、教师寄语、推荐课时、课程反馈表单；报告内容与本次作答一致 |
| 课程反馈 | 点 5 星、刚好，填评论并“提交反馈” | 显示“已于 12月23日 08:43 提交”“5 星 · 非常满意”和“反馈已保存”，按钮变“更新反馈” |
| 学习档案 | 返回课堂 → 课程库 → “学习档案” tab | 显示 2 门报名课程、3 次测验、2 份评估、反馈列表、全部答题与课程标题；与数据一致 |
| 课程工坊 | 填主题/受众/目标，选 3 课时，点“生成课程” | 出现“正在生成课程”三阶段进度面板并禁用重复提交；等待后提示“课程已生成，开始学习吧。”并自动进入课堂，3 课时/12 幕均显示 |
| 持久化/恢复 | 多次刷新与重新进入；UX 修复后曾停用再启用 Host 并刷新 | 刷新/重新进入后进度、测验、评估、反馈与对话保持；最终清理后 `openmaic bootstrap` 与 UI 刷新双双重读为 3 门课程、0 学习痕迹；空学习档案页面真实可见 |

**验证限制**：CUA `getScreenshot()` 在此环境反复返回 `WINDOW_CHANGED`，未能取得位图；因此**没有做像素级视觉、真实浅色/深色对照、窄屏视口的截图验收**。已交付的 UX 评审见 `docs/UX-REVIEW.md`，其基于真实 accessibility tree 操作与静态 CSS 检查，并记录同样限制。未把“界面可访问”夸大为“视觉已逐像素验证”。

## 5. 持久化与恢复

- 真实数据文件：`C:\Users\86139\.dsh\openmaic\data.json`，schemaVersion 1。**最终交付状态**：3 门课程，`progress` / `attempts` / `evaluations` / `tutorThreads` / `feedback` 均为空；`lastActiveCourseId = null`。
- 备份（均在 `C:\Users\86139\.dsh\cache\dsh-openmaic-tools\`）：`data-after-tool-probe.json`（工具链路验收后）、`data-pre-cleanup.json`（UX 测试后、清理前）、`data-after-ux-fixes.json`（UX 修复复核后、删除中间课程后）、`data-final-clean.json`（最终干净状态）。
- **Host 重载观察**：本地源码改动后，单纯调用 `set_plugin(include:openmaic, enabled:true)` 在本环境不保证 Host 重新初始化（曾观察到 bootstrap 仍读旧内存数据）；执行 `enabled:false` → `enabled:true`（`changed:true`, `application:applied`）后可确认 Host 重新加载（工具列表出现，bootstrap 读到清理后的数据）。最终清理即用该方式重载。
- **恢复**：刷新/重新进入页面后课程与学习记录从 `data.json` 恢复；最终清理后的空档案状态在真实 UI 中可见（“学习档案还在等待第一笔记录”）。

## 6. 尚未验证 / 明确限制

- 位图/截图级别视觉、浅色/深色真实渲染、窄屏视口视觉：受 CUA `getScreenshot()` 的 `WINDOW_CHANGED` 限制未完成；仅通过 accessibility tree、真实交互、CSS 主题 token/容器查询静态检查。没有把 accessibility tree 当作像素级视觉证明。
- 真实断网/离线回退、服务端 500 后的重试、浏览器朗读音频、多选/少选异常、纯防抖且未失焦的笔记保存：未在真实 Host 逐项触发（部分由单元测试或 UI 子代理迷你渲染测试覆盖，不能等同于真实浏览器）。
- 存档→报告后返回上下文（仍返回课堂）、AI 同学显式人物选择器（目前自动轮换）、完整英文 UI（仅部分本地化，README 已披露）、应用重启后的 Host 恢复、卸载/重装与数据保留：未做或未完整实现。
- 长时间并发、多会话同时写：未做压力测试；实现采用串行队列、内存快照回滚与原子重命名。
- 其他 DSH 版本：仅验证 `0.3.0-rc.4`；`engines.dsh` 下限为 `^0.3.0-rc.4`。
- 多用户、PDF/Office 解析、PPTX/HTML 导出、任意 HTML 仿真、PBL 逐里程碑 AI 批改、RAG：本版本未实现，见 README“已知边界”。

## 7. 最终静态检查与交付状态

- `node --test tests/` → 11 tests / 11 pass / 0 fail。
- `node scripts/check-package.mjs` → `OK ... (0 warnings)`（清单、exports/files、patch、icon、locale 与 detail 配图、client 注册、只 require react、无 body 追加、无硬编码色值）。
- `node --check` → `index.js`、`client.js`、`src/*.js` 通过。
- 原生工具 `openmaic` 已出现在当前会话工具列表；`bootstrap` 实测返回 3 门课程（周报 / 第一性原理 / 内置示例），0 报名、0 已完成场景、0 测验、模型 `deepseek-account · deepseek-flash` 可用。
- DSH 行 `include:openmaic` 当前 enabled、fiber active。
- 交付文件：`index.js`、`client.js`、`src/`、`locale/`、`docs/`、`icon.svg`、`cordis.patch.yml`、`README.md`、`LICENSE`、`package.json`、`tests/`、`scripts/`。
- 最终界面停留在“OpenMAIC 学堂 → 课程库”（3 门课程、0 学习痕迹），可直接点击任一课程“开始学习”，或到“课程工坊”生成新课程。
- 独立 UX 评审：[docs/UX-REVIEW.md](UX-REVIEW.md)；处理与复核：[docs/UX-RESOLUTION.md](UX-RESOLUTION.md)。

---

## 8. 0.2.0 追加验收（2026-12-23）

以上 1–7 节为 0.1.0 的历史验收，保留不改。0.2.0 新增参考资料文件读取、弹性课时、两课时分批可靠生成与深浅色按钮，详见 [UPGRADE-0.2.md](UPGRADE-0.2.md)。

- 自动化：24 tests / 24 pass / 0 fail；`node scripts/check-package.mjs` 为 0 warnings；新增 `tests/upgrade.test.mjs` 与 `tests/fixtures/references/`（真实 Chrome 打印的中文 PDF、python-docx 生成的带表格 DOCX、TXT/MD/GBK、空白与加密 PDF、损坏 DOCX）。
- 真实模型：自动 4 课时 `course_aba7d1829cf2` 与手动 6 课时 `course_3f0a1befbfc8` 均成功，`plan-expand / ai`、4 份参考全部读取（共 10,945 字）、无 warning、`planSource=ai`；auto 4 的每课 5 幕/可见字符 2154–2440，fixed 6 的每课 5 幕/可见字符 1597–2045。
- 真实 UI：课程工坊新增的 3–12/自动课时选择、一次性多选四个 PDF/DOCX/TXT/MD 文件、文件列表/移除控件、文件大小与解析提示、主题留空提示均通过 DSH Accessibility tree 与实际 invoke 验证；未取得位图截图，因此深浅色仍只有 token 数值审计。
- 事故与修复：初版确实在 UI 6 课时和工具 auto 4 课时上发生过 JSON 截断导致的离线回退；改为固定两课时分批、重试/拆批、规划兜底后，最终上述自动与手动真实生成均成功且无 warning。
- 最终测试数据已恢复到 0.1.0 交付后的 3 门基线课程、0 学习痕迹；备份 `C:\Users\86139\.dsh\cache\dsh-openmaic-tools\data-pre-upgrade.json` 与测试后的 meta 均保留。
- 独立 UX 评审：[docs/UX-REVIEW-0.2.md](UX-REVIEW-0.2.md)，7.8/10，无 P0，1 个 P1（成功路径节选未提示）。P1 已修复：课堂页现在根据 `generation.references[].truncated/warnings` 显示“参考资料使用说明”Notice，并一并披露 `planSource=local-fallback`；处理清单见 [UX-RESOLUTION-0.2.md](UX-RESOLUTION-0.2.md)。
- 修复后新增静态断言，界面上限（6 份时禁用添加）、隐私说明（正文节选会发送给当前 DSH 模型）、隐藏 input 的 aria-hidden 与文件计数 live 区均有测试覆盖。

---

## 9. 0.2.0 修复复核：主按钮白底无文字（2026-12-23 10:09）

用户截图显示深色主题下 hero「生成我的第一门课」和课程卡「开始学习」只剩白底。实机定位到**两个叠加根因**：

1. **表单控件重置特异性过高**：`.oma-root button, .oma-root input, .oma-root textarea, .oma-root select { font: inherit; color: inherit; }` 特异性 (0,1,1)，盖过 `.oma-btn-primary` 的 (0,1,0)，按钮文字被迫 `inherit` 成 `label-primary`；背景也是 `label-primary` → 同色。修复为零特异性 `.oma-root :where(button, input, textarea, select) { ... }`，组件类重新拿到颜色/字号/字重。
2. **`bg-base` 在当前 profile 是 transparent**：已启用的 Wallpaper Engine 注入 `body[data-we-wallpaper] { --dsw-alias-bg-base: transparent !important; }`（深色另有 `body[data-ds-dark-theme][data-we-wallpaper]`）。旧 `--oma-solid-fg: var(--dsw-alias-bg-base)` 实际计算为 `rgba(0, 0, 0, 0)`。改用 DSH 原生 primary fill 配套的不透明前景 `--dsw-alias-label-primary-foreground`，`--oma-solid-bg` 仍为 `--dsw-alias-label-primary`。

**实机证据**

- 通过已连接的 DSH 页面（Accessibility tree invoke「OpenMAIC 学堂」）打开课程库；在 client 内临时 `useEffect` 读 `getComputedStyle` 后用 `document.title` 回传（仅诊断用，验证后已删除并重新加载）：`.oma-btn-primary` → `color: rgb(15, 17, 21)`、`background-color: rgb(249, 250, 251)`、`font-weight: 600`、label 同色；变量 `--oma-solid-fg: #0f1115`、`--dsw-alias-label-primary: #f9fafb`、`--dsw-alias-label-primary-foreground: #0f1115`、`--dsw-alias-bg-base: transparent`；命中 color 的规则只有 `.oma-root :where(...)`、`.oma-btn`、`.oma-btn-primary` 三条。
- 删除诊断后再次关闭→启用 `include:openmaic` 重新加载并重开面板；真实 DSH 窗口位图（2256×1444，裁剪主页区 1786×1386 存 [docs/verification/2026-12-23-dark-buttons.png](verification/2026-12-23-dark-buttons.png)）可见「生成我的第一门课」「开始学习」文字、图标和字重。CUA `getScreenshot()` 仍报 `WINDOW_CHANGED`，位图用 Win32 `Graphics.CopyFromScreen` 截取已授权 DSH 窗口区域（非 mock 页）。
- 浅色仅做 token/计算样式复算：同一 CSS + DSH 0.3.0-rc.4 `design-platform.css` 在 Edge 159 Headless 下 `.oma-btn-primary` 为 `rgb(255, 255, 255)` on `rgb(15, 17, 21)`；**未在真实界面切换浅色主题截图**。尝试在 DSH「设置 → 通用设置」查看时，界面显示「主题已被 DSH Wallpaper Engine 接管，请勿在此处修改」，因此没有为了验收去改用户的壁纸主题设置。
- `npm test` → 24 tests / 24 pass / 0 fail（更新最后一项断言：`label-primary-foreground`、`:where()` 重置、旧高特异性重置不存在、`.oma-btn-primary` 位于重置之后）；`npm run check` → OK，0 warnings。

**残余风险 / 未做**：未做真实浅色主题切换位图、窄屏、真实读屏；若其他皮肤把 `label-primary-foreground` 也重定义成不透明低对比色，插件无法控制（本环境 glass 仅在设置窗内重映射该 token，不影响主面板）。CUA `getScreenshot()` 的 `WINDOW_CHANGED` 是工具捕获问题，不影响真实界面文字。
