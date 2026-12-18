// Builds public/tactics.json, the offline tactics set, from the Lichess puzzle
// database (CC0, https://database.lichess.org/#puzzles). The output is committed,
// so this only needs running again to refresh the set:
//
//   curl -s https://database.lichess.org/lichess_db_puzzle.csv.zst | node scripts/build-tactics.mjs
//
// It reads the compressed CSV from stdin and stops as soon as every theme and
// rating band is full, so only the start of the file is downloaded.
import { writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { createZstdDecompress } from 'node:zlib'

export const THEMES = ['mateIn1', 'mateIn2', 'backRankMate', 'fork', 'pin', 'skewer', 'discoveredAttack',
  'hangingPiece', 'trappedPiece', 'deflection', 'defensiveMove', 'endgame', 'opening']
const BANDS = 12 // 400–2799 in steps of 200
const PER_BAND = 24
const MAX_LINES = 3_000_000

const counts = new Map(THEMES.map((t) => [t, new Array(BANDS).fill(0)]))
const chosen = []
let read = 0

const full = () => [...counts.values()].every((bands) => bands.every((n) => n >= PER_BAND))

function finish() {
  const out = {
    source: 'Lichess puzzle database (CC0), https://database.lichess.org/#puzzles',
    themes: THEMES,
    // [id, fen, moves (UCI, the first is the opponent's), rating, theme indexes]
    puzzles: chosen,
  }
  writeFileSync(new URL('../public/tactics.json', import.meta.url), JSON.stringify(out))
  const short = [...counts].map(([t, b]) => `${t}:${b.filter((n) => n < PER_BAND).length}`).join(' ')
  console.log(`${chosen.length} puzzles from ${read} lines. Bands not full: ${short}`)
  process.exit(0)
}

const lines = createInterface({ input: process.stdin.pipe(createZstdDecompress()) })
lines.on('line', (line) => {
  if (read++ === 0) return // header
  const [id, fen, moves, rating, deviation, popularity, plays, themes] = line.split(',')
  if (+deviation > 80 || +popularity < 85 || +plays < 300) return
  const band = Math.floor((+rating - 400) / 200)
  if (band < 0 || band >= BANDS) return
  const tags = themes.split(' ')
  const wanted = THEMES.filter((t) => tags.includes(t) && counts.get(t)[band] < PER_BAND)
  if (!wanted.length) return
  for (const t of wanted) counts.get(t)[band]++
  chosen.push([id, fen, moves, +rating, THEMES.flatMap((t, i) => (tags.includes(t) ? [i] : []))])
  if (full() || read > MAX_LINES) finish()
})
lines.on('close', finish)
