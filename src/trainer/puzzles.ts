import { Chess } from 'chess.js'
import { epd, type Book, type Opening } from '../openings/book'

/** "Find the move": play the next move of the line. */
export interface MovePuzzle {
  kind: 'move'
  key: string
  /** The line the answer belongs to. */
  line: string
  /** Moves leading to the position. */
  before: string[]
  answer: string
  /** Moves that other lines in the set play from the same position. */
  others: string[]
}

/** "Name the opening" and "Name the counter": choose the right name. */
export interface NamePuzzle {
  kind: 'name' | 'counter'
  key: string
  /** For a counter: the opening being countered. */
  line: string
  /** Moves leading to the position shown. For a counter, the last one is the counter. */
  before: string[]
  answer: string
  options: string[]
}

export type AnyPuzzle = MovePuzzle | NamePuzzle
type Random = () => number

export const ROUND = 10
const MAX_LINES = 25

/** The opening itself and its named variations, shortest first. */
export function linesFor(opening: Opening, all: Opening[]): Opening[] {
  const variations = all
    .filter((o) => o.name.startsWith(`${opening.name}:`) || o.name.startsWith(`${opening.name},`))
    .sort((a, b) => a.moves.length - b.moves.length || a.name.localeCompare(b.name))
  return [opening, ...variations].slice(0, MAX_LINES)
}

/** One "find the move" puzzle for each different position where your side is to move. */
export function buildPuzzles(lines: Opening[], side: 'w' | 'b'): MovePuzzle[] {
  const puzzles = new Map<string, MovePuzzle>()
  const replies = new Map<string, Set<string>>()
  for (const line of lines) {
    const game = new Chess()
    line.moves.forEach((san, i) => {
      if (game.turn() === side) {
        const position = epd(game.fen())
        const key = `${position} ${san}`
        if (!replies.has(position)) replies.set(position, new Set())
        replies.get(position)!.add(san)
        if (!puzzles.has(key)) puzzles.set(key, { kind: 'move', key, line: line.name, before: line.moves.slice(0, i), answer: san, others: [] })
      }
      game.move(san)
    })
  }
  return [...puzzles.values()].map((p) => ({
    ...p,
    others: [...replies.get(p.key.slice(0, p.key.lastIndexOf(' ')))!].filter((san) => san !== p.answer),
  }))
}

function shuffle<T>(items: T[], random: Random): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const family = (name: string) => name.split(':')[0]

/** Up to `count` random items, without shuffling the whole list. */
function sample<T>(items: T[], count: number, random: Random): T[] {
  if (items.length <= count) return shuffle(items, random)
  const picked = new Set<number>()
  while (picked.size < count) picked.add(Math.floor(random() * items.length))
  return [...picked].map((i) => items[i])
}

interface Groups {
  names: string[]
  byFamily: Map<string, string[]>
  byFirstMove: Map<string | undefined, string[]>
}
const groupsCache = new WeakMap<Book, Groups>()

function groups(book: Book): Groups {
  let found = groupsCache.get(book)
  if (!found) {
    found = { names: [], byFamily: new Map(), byFirstMove: new Map() }
    for (const o of book.openings) {
      found.names.push(o.name)
      const f = found.byFamily.get(family(o.name)) ?? []
      f.push(o.name)
      found.byFamily.set(family(o.name), f)
      const m = found.byFirstMove.get(o.moves[0]) ?? []
      m.push(o.name)
      found.byFirstMove.set(o.moves[0], m)
    }
    groupsCache.set(book, found)
  }
  return found
}

/** The right name and three wrong ones: close relatives first, so it is a real test. */
function optionsFor(answer: string, preferred: string[], book: Book, firstMove: string | undefined, random: Random): string[] {
  const { names, byFamily, byFirstMove } = groups(book)
  const sameStart = (byFirstMove.get(firstMove) ?? []).filter((name) => family(name) !== family(answer))
  const pool = [
    ...shuffle(preferred, random),
    ...sample(byFamily.get(family(answer)) ?? [], 1, random),
    ...sample(sameStart, 10, random),
    ...sample(names, 10, random),
  ]
  const wrong = [...new Set(pool)].filter((name) => name !== answer).slice(0, 3)
  return shuffle([answer, ...wrong], random)
}

/** "What is this opening called?" for the end of each line. */
export function buildNamePuzzles(lines: Opening[], book: Book, extraNames: string[] = [], random: Random = Math.random): NamePuzzle[] {
  const puzzles = new Map<string, NamePuzzle>()
  for (const line of lines) {
    const game = new Chess()
    for (const san of line.moves) game.move(san)
    // Use the name the site itself gives this position.
    const answer = extraNames.includes(line.name) ? line.name : (book.openingAt(game.fen())?.name ?? line.name)
    const key = `name:${answer}`
    if (puzzles.has(key)) continue
    const preferred = [...extraNames, ...lines.map((l) => l.name)].filter((n) => n !== answer).slice(0, 12)
    puzzles.set(key, { kind: 'name', key, line: answer, before: line.moves, answer, options: optionsFor(answer, shuffle(preferred, random).slice(0, 2), book, line.moves[0], random) })
  }
  return [...puzzles.values()]
}

/**
 * "What is this counter called?": wherever the opponent is to move in your
 * lines (from move `start` on), each reply that has its own name.
 */
export function buildCounterPuzzles(lines: Opening[], side: 'w' | 'b', book: Book, start: number, random: Random = Math.random): NamePuzzle[] {
  const puzzles = new Map<string, NamePuzzle>()
  for (const line of lines) {
    const game = new Chess()
    for (let ply = 0; ply <= line.moves.length; ply++) {
      if (ply >= start && game.turn() !== side) {
        const before = line.moves.slice(0, ply)
        const here = book.identify(before).opening?.name
        const counters = new Map<string, string>()
        // Most-studied replies first, so a round starts with the common counters.
        for (const { san } of book.continuations(game.fen())) {
          game.move(san)
          const named = book.openingAt(game.fen())
          game.undo()
          if (named && named.name !== here && ![...counters.values()].includes(named.name)) counters.set(san, named.name)
        }
        for (const [san, name] of counters) {
          const key = `counter:${epd(game.fen())} ${san}`
          if (puzzles.has(key)) continue
          const rivals = [...counters.values()].filter((n) => n !== name)
          puzzles.set(key, { kind: 'counter', key, line: here ?? line.name, before: [...before, san], answer: name, options: optionsFor(name, rivals, book, line.moves[0], random) })
        }
      }
      if (ply < line.moves.length) game.move(line.moves[ply])
    }
  }
  return [...puzzles.values()]
}

/** A round: the puzzles you know least come first, then the earliest moves. */
export function pickRound<T extends { key: string; before: string[] }>(puzzles: T[], known: Record<string, number>, size = ROUND): T[] {
  return [...puzzles]
    .sort((a, b) => (known[a.key] ?? 0) - (known[b.key] ?? 0) || a.before.length - b.before.length)
    .slice(0, size)
}
