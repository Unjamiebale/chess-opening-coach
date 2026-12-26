// Writes src/theory/library/shelf.ts: the short entry for every page in src/theory/library/pages-*.ts,
// so the Learn page can list and find them without loading the pages themselves.
// Run with: node scripts/build-shelf.ts
import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const folder = join(import.meta.dirname, '..', 'src', 'theory', 'library')
const chunks = readdirSync(folder).filter((f) => /^pages-\d+\.ts$/.test(f)).sort()
const shelf: unknown[] = []
for (const file of chunks) {
  const { PAGES } = await import(join(folder, file))
  for (const { title, match, side, style, line } of PAGES) shelf.push({ title, match, side, style, line, chunk: file.replace(/\.ts$/, '') })
}
const body = shelf.map((entry) => `  ${JSON.stringify(entry)},`).join('\n')
writeFileSync(join(folder, 'shelf.ts'), `// Made by scripts/build-shelf.ts from the pages in this folder. Do not edit by hand.
import type { Shelf } from './types'

export const SHELF: Shelf[] = [
${body}
]
`)
console.log(`${shelf.length} pages in ${chunks.length} files`)
