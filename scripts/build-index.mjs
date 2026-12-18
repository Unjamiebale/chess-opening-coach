// Builds public/openings.json from the Lichess opening dataset (data/*.tsv, CC0)
// and copies the board assets into public/.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'

const root = new URL('..', import.meta.url)
const at = (path) => new URL(path, root)
const epd = (fen) => fen.split(' ').slice(0, 4).join(' ')

const ids = new Map()
const positions = [] // [epd, openingIndex or -1, [[san, childId], ...]]
const openings = [] // [eco, name, "e4 c5 ..."]
const byName = new Map()

function idOf(key) {
  let id = ids.get(key)
  if (id === undefined) {
    id = positions.length
    ids.set(key, id)
    positions.push([key, -1, []])
  }
  return id
}

idOf(epd(new Chess().fen()))

for (const volume of 'abcde') {
  const rows = readFileSync(at(`data/${volume}.tsv`), 'utf8').split('\n').slice(1)
  for (const row of rows) {
    if (!row.trim()) continue
    const [eco, name, pgn] = row.replace('\r', '').split('\t')
    const game = new Chess()
    game.loadPgn(pgn)
    const history = game.history({ verbose: true })

    let from = 0
    for (const move of history) {
      const to = idOf(epd(move.after))
      const edges = positions[from][2]
      if (!edges.some(([san]) => san === move.san)) edges.push([move.san, to])
      from = to
    }

    const line = history.map((m) => m.san).join(' ')
    let index = byName.get(name)
    if (index === undefined) {
      index = openings.push([eco, name, line]) - 1
      byName.set(name, index)
    } else if (line.split(' ').length < openings[index][2].split(' ').length) {
      openings[index] = [eco, name, line]
    }
    if (positions[from][1] === -1) positions[from][1] = index
  }
}

mkdirSync(at('public/'), { recursive: true })
writeFileSync(at('public/openings.json'), JSON.stringify({ openings, positions }))

const assets = 'node_modules/cm-chessboard/assets/'
for (const path of [
  'chessboard.css',
  'pieces/standard.svg',
  'extensions/markers/markers.css',
  'extensions/markers/markers.svg',
  'extensions/promotion-dialog/promotion-dialog.css',
]) {
  cpSync(at(assets + path), at(`public/${path.endsWith('.css') ? 'css/' + path.split('/').pop() : 'pieces/' + path.split('/').pop()}`), { recursive: true })
}

// Stockfish (GPL-3.0): the small single-threaded build, which needs no special server headers.
mkdirSync(at('public/engine/'), { recursive: true })
for (const file of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm', 'Copying.txt']) {
  cpSync(at(`node_modules/stockfish/${file.endsWith('.txt') ? '' : 'bin/'}${file}`), at(`public/engine/${file}`))
}

console.log(`${openings.length} openings, ${positions.length} positions`)
