import { Chess } from 'chess.js'
import type { Opening } from '../openings/book'

export interface Puzzle {
  key: string
  /** The line the answer belongs to. */
  line: string
  /** Moves leading to the position. */
  before: string[]
  answer: string
  /** Moves that other lines in the set play from the same position. */
  others: string[]
}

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
export function buildPuzzles(lines: Opening[], side: 'w' | 'b'): Puzzle[] {
  const puzzles = new Map<string, Puzzle>()
  const replies = new Map<string, Set<string>>()
  for (const line of lines) {
    const game = new Chess()
    line.moves.forEach((san, i) => {
      if (game.turn() === side) {
        const position = game.fen().split(' ').slice(0, 4).join(' ')
        const key = `${position} ${san}`
        if (!replies.has(position)) replies.set(position, new Set())
        replies.get(position)!.add(san)
        if (!puzzles.has(key)) puzzles.set(key, { key, line: line.name, before: line.moves.slice(0, i), answer: san, others: [] })
      }
      game.move(san)
    })
  }
  return [...puzzles.values()].map((p) => ({
    ...p,
    others: [...replies.get(p.key.slice(0, p.key.lastIndexOf(' ')))!].filter((san) => san !== p.answer),
  }))
}

/** A round: the puzzles you know least come first, then the earliest moves. */
export function pickRound(puzzles: Puzzle[], known: Record<string, number>, size = ROUND): Puzzle[] {
  return [...puzzles]
    .sort((a, b) => (known[a.key] ?? 0) - (known[b.key] ?? 0) || a.before.length - b.before.length)
    .slice(0, size)
}
