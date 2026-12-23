import { existsSync, readFileSync, statSync, readdirSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..')
const failures = []
const warnings = []
const ok = (condition, message) => { if (!condition) failures.push(message) }

function readJson(rel) {
  const file = path.join(root, rel)
  ok(existsSync(file), `缺少文件 ${rel}`)
  if (!existsSync(file)) return null
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch (error) { failures.push(`${rel} 不是合法 JSON：${error.message}`); return null }
}

const pkg = readJson('package.json')
if (pkg) {
  ok(pkg.name === 'dsh-openmaic', 'package.json name 必须是 dsh-openmaic')
  ok(/^\d+\.\d+\.\d+/.test(pkg.version), 'package.json 需要语义化版本号')
  ok(pkg.type === 'module', 'package.json type 必须是 module')
  ok(pkg.dsh?.bundle?.patch === './cordis.patch.yml', 'package.json 缺少 dsh.bundle.patch')
  ok(pkg.dsh?.client?.platform === 'web', 'package.json 缺少 dsh.client.platform=web')
  ok(typeof pkg.dsh?.client?.inject?.length === 'number', 'package.json 缺少 dsh.client.inject')
  ok(String(pkg.engines?.dsh ?? '').startsWith('^0.3.0-rc.4'), 'engines.dsh 应以下界 ^0.3.0-rc.4 声明')
  ok(pkg.private === true, '本地私有 bundle 应保持 private: true')
  for (const [key, value] of Object.entries(pkg.exports ?? {})) {
    const rel = String(value).replace(/^\.\//, '')
    if (!rel.includes('*')) ok(existsSync(path.join(root, rel)), `exports.${key} 指向不存在的文件 ${value}`)
  }
  const requiredFiles = ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'LICENSE', 'locale/zh.json', 'locale/en.json']
  for (const rel of requiredFiles) ok(existsSync(path.join(root, rel)), `缺少交付文件 ${rel}`)
  for (const dir of ['src', 'docs']) ok(existsSync(path.join(root, dir)) && statSync(path.join(root, dir)).isDirectory(), `缺少目录 ${dir}`)
  for (const pattern of pkg.files ?? []) {
    if (pattern.includes('*')) continue
    ok(existsSync(path.join(root, pattern)), `package.json files 中的 ${pattern} 不存在`)
  }
}

const patch = readFileSync(path.join(root, 'cordis.patch.yml'), 'utf8')
ok(/id:\s*openmaic/.test(patch), 'cordis.patch.yml 缺少 id: openmaic')
ok(/name:\s*dsh-openmaic/.test(patch), 'cordis.patch.yml 缺少 name: dsh-openmaic')

const iconFile = path.join(root, 'icon.svg')
if (existsSync(iconFile)) {
  const svg = readFileSync(iconFile, 'utf8')
  const stat = statSync(iconFile)
  ok(stat.size <= 256 * 1024, 'icon.svg 超过 256 KiB')
  ok(/<svg[^>]+viewBox="0 0 36 36"/.test(svg), 'icon.svg 应使用 36×36 viewBox')
  ok(!/<script|<image|<foreignObject|<style|on(?:load|click)=/i.test(svg), 'icon.svg 不应包含脚本、外部图片、样式或事件处理器')
  ok(!/<text[\s>]/.test(svg), 'icon.svg 不应含依赖字体的 text 元素')
}

for (const locale of ['zh', 'en']) {
  const data = readJson(`locale/${locale}.json`)
  if (!data) continue
  ok(typeof data.meta?.title === 'string' && data.meta.title.length > 1, `locale/${locale}.json 缺少 meta.title`)
  ok(typeof data.meta?.description === 'string' && data.meta.description.length > 25, `locale/${locale}.json 缺少充分的 meta.description`)
  if (data.meta?.detail) {
    const detail = String(data.meta.detail)
    ok(detail.endsWith('.md'), `locale/${locale}.json meta.detail 必须是 Markdown 文件`)
    ok(existsSync(path.join(root, detail)), `locale/${locale}.json 声明的详情文档不存在：${detail}`)
    if (existsSync(path.join(root, detail))) {
      const lines = readFileSync(path.join(root, detail), 'utf8').trim().split(/\r?\n/).filter(Boolean)
      ok(lines.length === 1 && /^!\[[^\]]+\]\([^)]+\)$/.test(lines[0]), `${detail} 必须只包含一行配图 Markdown`)
      const imageMatch = lines[0]?.match(/^!\[[^\]]+\]\(([^)]+)\)$/)
      if (imageMatch) {
        const image = imageMatch[1]
        ok(existsSync(path.join(root, path.dirname(detail), image)), `${detail} 引用的配图不存在：${image}`)
      }
    }
  }
}

const client = readFileSync(path.join(root, 'client.js'), 'utf8')
ok(/window\.__ModuleLoader__\.load\(\{/.test(client), 'client.js 必须通过 window.__ModuleLoader__.load 注册')
ok(/id:\s*['"]dsh-openmaic['"]/.test(client), 'client.js 模块 id 必须是 dsh-openmaic')
ok(/sidebar\.panellist/.test(client) && /['"]main['"]/.test(client), 'client.js 必须注册 main 与 sidebar.panellist')
ok(!/require\(['"]@deepseek-ai\//.test(client), 'client.js 不得 require DSH Client 包作为运行时模块')
const requires = Array.from(client.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)).map((m) => m[1])
for (const name of new Set(requires)) {
  ok(name === 'react', `client.js 只应 require('react')，发现 require('${name}')`)
}
ok(!/document\.body\s*\.(?:append|appendChild|insertBefore)/.test(client), 'client.js 不得向 document.body 追加 DOM')
ok(!/document\.head\.appendChild/.test(client), 'client.js 不得向 document.head 注入 DOM；请把样式渲染在组件内')
const literalColors = Array.from(client.matchAll(/(?:#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\()/g)).map((m) => m[0])
if (literalColors.length) warnings.push(`client.js 中发现 ${literalColors.length} 处可能的硬编码颜色（需人工检查是否为图标内联 SVG 合理用法）：${Array.from(new Set(literalColors)).slice(0, 12).join(', ')}`)

const importDeps = Array.from(client.matchAll(/^\s*import\s.+$/gm))
ok(importDeps.length === 0, 'client.js 是浏览器模块，不应含静态 ESM import（factory 内请使用 require("react")）')

if (!existsSync(path.join(root, 'docs/VERIFICATION.md'))) warnings.push('缺少 docs/VERIFICATION.md（验收记录）')
if (!existsSync(path.join(root, 'docs/UX-REVIEW.md'))) warnings.push('缺少 docs/UX-REVIEW.md（UX 评审记录）')

for (const warning of warnings) process.stderr.write(`WARN  ${warning}\n`)
if (failures.length) {
  for (const failure of failures) process.stderr.write(`FAIL  ${failure}\n`)
  process.exit(1)
}
process.stdout.write(`OK  package manifest, patch, icon, locales, client registration and static checks passed (${warnings.length} warning${warnings.length === 1 ? '' : 's'}).\n`)
