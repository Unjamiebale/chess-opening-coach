import { Chess, type Square } from 'chess.js'
import type { Opening } from '../openings/book'
import { COMMON, THEORY, type Theory } from './entries'
import { FUN_THEORY } from './fun'
import { SHELF } from './library/shelf'
import type { Shelf } from './library/types'

export type { Theory }

/** Treats ’ and ' alike, so names written either way match. */
export const plain = (name: string) => name.replace(/’/g, "'").normalize('NFC')

const NOTES = new Map<string, string>(Object.entries(COMMON))
for (const theory of THEORY) {
  const moves = theory.line.split(' ')
  theory.why.forEach((note, i) => {
    const key = moves.slice(0, i + 1).join(' ')
    if (note && !NOTES.has(key)) NOTES.set(key, note)
  })
}

/** Pages from the library that have been loaded so far. */
const loaded: Theory[] = []
const loadedChunks = new Set<string>()
const CHUNKS = import.meta.glob<{ PAGES: Theory[] }>('./library/pages-*.ts')

/** The entry whose `match` names fit `name` most closely: the longest name it starts with. */
function closest<T extends { match: string[] }>(name: string, entries: T[]): T | undefined {
  const wanted = plain(name)
  let best: T | undefined
  let bestLength = 0
  for (const entry of entries) {
    for (const match of entry.match.map(plain)) {
      const fits = wanted === match || (wanted.startsWith(match) && /^[:, ]/.test(wanted.slice(match.length)))
      if (fits && match.length > bestLength) {
        best = entry
        bestLength = match.length
      }
    }
  }
  return best
}

/** The page for an opening: a fun line by its name, otherwise the closest family or variation page. */
export function theoryFor(name: string): Theory | undefined {
  const wanted = plain(name)
  const fun = FUN_THEORY.find((t) => plain(t.title) === wanted)
  if (fun) return fun
  return closest(name, [...THEORY, ...loaded])
}

/** The library file that holds a closer page for this opening than any loaded so far. */
export function chunkFor(name: string): string | undefined {
  if (FUN_THEORY.some((t) => plain(t.title) === plain(name))) return undefined
  const entry = closest<Shelf | Theory>(name, [...THEORY, ...loaded, ...SHELF])
  return entry && 'chunk' in entry && !loadedChunks.has(entry.chunk) ? entry.chunk : undefined
}

/** Loads the library page for an opening, if it has one that isn't loaded yet. */
export async function loadTheory(name: string): Promise<void> {
  const chunk = chunkFor(name)
  if (!chunk) return
  const { PAGES } = await CHUNKS[`./library/${chunk}.ts`]()
  if (loadedChunks.has(chunk)) return
  loadedChunks.add(chunk)
  loaded.push(...PAGES)
}

/** The moves to explain: the opening, carried on along the page's main line when it fits. */
export function lessonLine(opening: Opening, theory?: Theory): string[] {
  const line = theory?.line.split(' ') ?? []
  return line.length > opening.moves.length && opening.moves.every((san, i) => line[i] === san) ? line : opening.moves
}

export interface Note {
  text: string
  auto: boolean
}

/** Why move `index` of `moves` is played: written by hand when possible, otherwise worked out. */
export function noteFor(moves: string[], index: number, theory?: Theory): Note {
  const own = theory?.line.split(' ')
  if (theory && own && theory.why[index] && moves.slice(0, index + 1).every((san, i) => own[i] === san)) {
    return { text: theory.why[index], auto: false }
  }
  const shared = NOTES.get(moves.slice(0, index + 1).join(' '))
  return shared ? { text: shared, auto: false } : { text: explain(moves.slice(0, index), moves[index]), auto: true }
}

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 } as const
const HOME: Record<string, string[]> = { n: ['b1', 'g1', 'b8', 'g8'], b: ['c1', 'f1', 'c8', 'f8'], r: ['a1', 'h1', 'a8', 'h8'] }

/** A plain-language guess at the purpose of a move, from the position alone. */
export function explain(before: string[], san: string): string {
  const game = new Chess()
  for (const move of before) game.move(move)
  const previous = game.history({ verbose: true }).at(-1)
  const move = game.move(san)
  let text: string

  if (move.isKingsideCastle() || move.isQueensideCastle()) text = 'Castles to keep the king safe and bring a rook into play'
  else if (move.captured) {
    text = previous?.to === move.to && previous.captured
      ? `Takes back on ${move.to}, so material stays level`
      : `Takes the ${NAMES[move.captured]} on ${move.to}`
  } else if (move.piece === 'p') {
    if (['d4', 'e4', 'd5', 'e5'].includes(move.to)) text = 'Claims space in the centre'
    else if (['c4', 'c5', 'f4', 'f5'].includes(move.to)) text = 'Fights for the centre from the side'
    else if (['g3', 'b3', 'g6', 'b6'].includes(move.to)) text = 'Prepares to put a bishop on the long diagonal (a fianchetto)'
    else if (/^[ah][36]$/.test(move.to)) {
      text = `Stops enemy pieces from using ${move.to[0] === 'h' ? 'g' : 'b'}${move.color === 'w' ? 4 : 5}`
    } else text = 'Supports the centre or opens a line for a piece'
  } else if (move.piece === 'k') text = 'Moves the king, which gives up castling'
  else if (move.piece === 'q') text = 'Brings the queen out. An early queen can lose time if it gets chased'
  else if (HOME[move.piece]?.includes(move.from)) {
    text = move.piece === 'n'
      ? 'Develops the knight towards the centre'
      : move.piece === 'b'
        ? ['g2', 'b2', 'g7', 'b7'].includes(move.to) ? 'Develops the bishop onto the long diagonal' : 'Develops the bishop to an active diagonal'
        : 'Brings the rook to a more useful file'
  } else text = `Moves the ${NAMES[move.piece]} to a better square`

  if (game.inCheck()) text += ', giving check'
  else {
    const enemy = move.color === 'w' ? 'b' : 'w'
    const targets = game.board().flat().filter((p): p is NonNullable<typeof p> =>
      !!p && p.color === enemy && p.type !== 'k' && game.attackers(p.square as Square, move.color).includes(move.to)
      && (VALUE[p.type] > VALUE[move.piece] || (VALUE[p.type] >= 3 && !game.isAttacked(p.square as Square, enemy))))
    if (targets.length) text += `, and attacks the ${NAMES[targets[0].type]} on ${targets[0].square}`
  }
  return `${text}.`
}
