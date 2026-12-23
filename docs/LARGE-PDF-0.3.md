# 0.3.0：超大 PDF 与按页精准读取

日期：2026-12-23

## 问题与根因

目标教材是 163 页扫描 PDF，文件大小 **93,683,885 字节（89.34 MiB）**。原始 HTTP/JSON 上传链路上有三层互相独立的硬限制：

1. `client.js` 在打开文件选择后立即检查 `REFERENCE_MAX_BYTES = 8 MiB` 与总量 `16 MiB`，因此 91 MB 文件在浏览器端就被拒绝，根本不会发起上传。
2. `src/documents.js` 的 `REFERENCE_LIMITS` 对 `referenceFiles` 与 `referencePaths` 同样按 8 MiB / 16 MiB 拒绝。
3. `src/host.js` 的 `/api/openmaic/rpc` 只允许 32 MiB JSON 请求体；而 91 MB 文件转成 base64 后请求体约 **124.9 MB**，即使前两处放宽仍会在进入服务前收到 413。

另外，原先的生成预算（约 2.4 万字）会对整本抽取文本做均匀节选；对 91 MB 扫描书来说，这既把大量无关页面送入解析，也不能体现“只读关键章节”的学习意图。

## 改动

### 1. 大文件限制与传输上限同步

- 参考资料单文件和总量均提高到 **128 MiB**，最多文件数仍为 6。
- 新增 `referenceRpcBodyLimit()`：按总量的 base64 最坏膨胀（4/3）再加 4 MiB JSON 字段余量计算；当前为 **183,151,276 字节**，`/api/openmaic/rpc` 使用它作为 `readJsonBody` 上限。
- 客户端、Host 校验、工具 schema、README 与 CONTRACT 中的限额文案同步更新。

### 2. `pdfPageRanges`：只提取所选物理页

- `generate_course` 新增可选参数 `pdfPageRanges: string`，例如 `24-26,75-89`；UI 选择 PDF 后出现“PDF 精读页码（可选）”输入框，提交时作为 `params.pdfPageRanges` 发送。
- `parsePdfPageRanges(value, pageCount?)` 支持逗号、中文逗号、顿号、分号、空白，支持连续区间并自动合并/排序；校验倒序、非法 token、单页越界和最多 400 页的选择上限。
- `extractPdf` 只对所选页调用 `getPage/getTextContent`，并在每页文本前加 `[PDF 第 N 页]`；`pageSelection` 元数据记录 `{ ranges, requestedPages, readPages, totalPages }`，不写入原文。
- `buildReferenceContext` 保留 `pageSelection`、把精读页写进资料块标题和 references 元数据；`curriculum.js` 在检测到 `pageSelection` 时添加页码引用规则，要求模型引用所选页的具体规则/事实时标注 `（PDF 第 N 页）`，并提示扫描 OCR 可能有误。
- 未指定范围的行为保持向后兼容：最多读取 400 页/240,000 字，超出 24,000 字生成预算时均匀节选。没有新增图片识别或外部 OCR。

## 验证证据（2026-12-23）

### 自动化

- `node --test tests/` → **28/28 通过**（新增 4 个测试：128 MB 限额与 RPC 信封、页码范围解析/实际 PDF 选页、参数贯穿规划/扩写提示词与持久化元数据、客户端静态发送路径）。
- `node scripts/check-package.mjs` → 通过（0 warnings）。
- `node --check` 覆盖 `client.js` 与全部修改的后端模块。

### 真实 91 MB 教材的 base64 上传路径

对目标文件做 `Buffer.toString('base64')` 后直接走 `prepareReferenceInputs({ files: [{ name, dataBase64 }], pdfPageRanges: '24-26,29-32' })`：

- 原始大小：93,683,885 字节；base64 字符数：124,911,848。
- 模拟完整 RPC JSON body：**124,911,954 字节 < 183,151,276 字节**上限。
- 实际解码 + PDF.js 仅提取 7 个所选页：**3.0 秒**，得到 4,991 字，`pageSelection: {ranges:'24-26,29-32', requestedPages:7, readPages:7, totalPages:163}`。
- 该独立 Node 子进程的峰值 RSS 约 456 MiB（base64 字符串与 PDF 解析同时存在时的粗测）；真实浏览器文件选择点击未由自动化重新操作，客户端路径由静态测试与上面的真实 base64 调用覆盖。

### 真实教材的两门生成课程

用已热加载的 Host（`bootstrap` 报告 `0.3.0`）调用原生工具两次，均成功走 `plan-expand / ai / deepseek-account · deepseek-flash`，无截断：

| 课程 | 选页 | 读取页数 | 读取字数 / 预算 | 结构 | 元数据 |
|---|---|---:|---:|---|---|
| `course_9303edebcca4` 精读 1：战略设计 | `24-26,29-32,43-45,53-56,65-71,75-89` | 36 / 163 | 23,553 / 24,000 字 | 7 课时、33 幕、9 测验 | `truncated:false`，各课 4–5 幕；可见字数 1,612–2,968，均在目标区间 |
| `course_218b8d1593d2` 战术设计与事件风暴 | `100-112,122-123,126-135,137-147,160` | 37 / 163 | 23,854 / 24,000 字 | 7 课时、35 幕、7 测验 | `truncated:false`，各课 5 幕；可见字数 1,896–3,302，均在目标区间 |

- 两门课合计 73 / 163 个唯一页面被提取并发送；其余 **90 页**未进入模型。
- 课程中合计 **157 处** `PDF 第 N 页` 引用（含同一来源多次引用）；脚本校验所有引用页码均在各自 `pageRange` 内，越界 0。
- 已确认 `data.json` 中两门课 `generation.references` 不含 `text` 字段，课程 JSON 不含 `[PDF 第 N 页]` 原始标记；仅保存名称、类型、字节数、页数、`pageSelection`、提取/使用字数与 warning。

### 已知边界

- 只读取 PDF 内嵌文本层；无文本层的纯图片 PDF 仍返回 `REFERENCE_UNREADABLE`，不调用 OCR/视觉模型。
- 本教材的文本层来自扫描书制作方的 OCR，存在“限界上下文”被识别成“眼界/fR界”等错字；保留提示词中的防编造和 OCR 提醒，但不等同于逐字校对。
- 当前上限为 128 MiB/文件、128 MiB/总量；超过仍需先拆分或导出精选页。大文件上传通过 JSON base64 发送，内存占用明显高于小文件；若后续要支持数百 MB，应改用二进制/流式上传。
