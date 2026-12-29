import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const site = 'target/generated-docs/site'
const read = path => readFileSync(path, 'utf8')
const summaries = JSON.parse(read('scripts/summaries.json'))
const index = {}

// 只取本站版型的文章區，避免選單上的關鍵字讓每一頁都符合。
function articleText(html) {
  const article = html.match(/<article class="doc">([\s\S]*?)<\/article>/)
  if (!article) throw new Error('找不到文章區塊，請檢查版型')
  return article[1].replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
}

for (const line of read('docs/modules/ROOT/nav.adoc').split(/\r?\n/)) {
  if (!line.startsWith('** ')) continue
  const source = line.match(/^\*\* xref:([^\[]+\.adoc)\[/)?.[1]
  if (!source) throw new Error('不支援的導覽格式 ' + line)
  const path = source.replace(/\.adoc$/, '.html')
  if (index[path]) throw new Error('重複的導覽連結 ' + source)
  const [summary, usage] = summaries[source] || []
  index[path] = { summary, usage, body: articleText(read(join(site, path))) }
}
if (!Object.keys(index).length) throw new Error('筆記清單為空')
writeFileSync(join(site, 'notes.json'), JSON.stringify(index))
console.log('已建立 %d 篇筆記的搜尋索引', Object.keys(index).length)
