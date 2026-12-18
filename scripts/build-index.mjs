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

// Game-over badges, added to the markers sprite: a green crown for the winner, a red # for the loser, a grey ½ for a draw.
const badges = `
    <g id="mateWon">
        <circle cx="32" cy="8" r="7.5" fill="#5d9948" stroke="#fff" stroke-width="1"/>
        <path d="M27.8,11.2 L27.2,5.2 L30,7.6 L32,4.2 L34,7.6 L36.8,5.2 L36.2,11.2 Z" fill="#fff"/>
    </g>
    <g id="mateLost">
        <circle cx="32" cy="8" r="7.5" fill="#d93b3b" stroke="#fff" stroke-width="1"/>
        <path d="M30.6,3.8 L29.8,12.2 M34.2,3.8 L33.4,12.2 M27.8,6.6 L36.6,6.6 M27.4,9.6 L36.2,9.6" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>
    </g>
    <g id="drawBadge">
        <circle cx="32" cy="8" r="7.5" fill="#8a8a8a" stroke="#fff" stroke-width="1"/>
        <path d="M29.2,5.2 L30.6,4.2 L30.6,8.4 M34.6,4.2 L29.6,12 M33.2,9.2 C33.4,8 36.4,8 36.2,9.4 C36,10.4 33.4,11.2 33.2,12 L36.4,12" stroke="#fff" stroke-width="1.1" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
</svg>`
const sprite = at('public/pieces/markers.svg')
writeFileSync(sprite, readFileSync(sprite, 'utf8').replace('</svg>', badges))

// Stockfish (GPL-3.0): the small single-threaded build, which needs no special server headers.
mkdirSync(at('public/engine/'), { recursive: true })
for (const file of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm', 'Copying.txt']) {
  cpSync(at(`node_modules/stockfish/${file.endsWith('.txt') ? '' : 'bin/'}${file}`), at(`public/engine/${file}`))
}

console.log(`${openings.length} openings, ${positions.length} positions`)
