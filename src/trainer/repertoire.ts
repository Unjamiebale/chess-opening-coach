// Your repertoire: the lines you play as White and as Black, one move of yours for each position,
// drilled with spaced repetition (a clean run moves a line up a box, a mistake sends it back).
import { Chess } from 'chess.js'
import { grade, type Progress } from './schedule'

const KEY = 'coach.repertoire'
const PROGRESS_KEY = 'coach.repertoire.progress'
export type Side = 'w' | 'b'

export interface Repertoire { w: string[][]; b: string[][] }

/** Where a new line disagrees with a move you already play. */
export interface Conflict { ply: number; yours: string; theirs: string }

export const isYourMove = (ply: number, side: Side) => ply % 2 === (side === 'w' ? 0 : 1)
export const lineKey = (side: Side, line: string[]) => `${side}:${line.join(' ')}`

/** A legal line, cut so that it ends with your move; undefined if nothing of yours is left. */
export function tidy(line: string[], side: Side): string[] | undefined {
  const game = new Chess()
  const moves: string[] = []
  for (const san of line) {
    try {
      moves.push(game.move(san).san)
    } catch {
      return undefined
    }
  }
  while (moves.length && !isYourMove(moves.length - 1, side)) moves.pop()
  return moves.length ? moves : undefined
}

const samePrefix = (a: string[], b: string[], length: number) => a.length >= length && b.length >= length && a.slice(0, length).every((m, i) => m === b[i])

/** The first place `line` plays a different move of yours from a line already in the repertoire. */
export function conflictOf(lines: string[][], side: Side, line: string[]): Conflict | undefined {
  for (let ply = 0; ply < line.length; ply++) {
    if (!isYourMove(ply, side)) continue
    for (const other of lines) {
      if (other.length > ply && samePrefix(other, line, ply) && other[ply] !== line[ply]) return { ply, yours: other[ply], theirs: line[ply] }
    }
  }
  return undefined
}

/**
 * Adds a line. If it disagrees with a move you already play, nothing changes and the conflict is
 * returned, unless `replace` is set: then the lines with the old move are removed first.
 */
export function addLine(rep: Repertoire, side: Side, raw: string[], replace = false): { added: boolean; conflict?: Conflict; removed: number } {
  const line = tidy(raw, side)
  if (!line) return { added: false, removed: 0 }
  let lines = rep[side]
  const conflict = conflictOf(lines, side, line)
  let removed = 0
  if (conflict) {
    if (!replace) return { added: false, conflict, removed: 0 }
    const before = lines.length
    lines = lines.filter((other) => !(other.length > conflict.ply && samePrefix(other, line, conflict.ply) && other[conflict.ply] !== line[conflict.ply]))
    removed = before - lines.length
    // Further disagreements deeper in the line are replaced too.
    for (let c = conflictOf(lines, side, line); c; c = conflictOf(lines, side, line)) {
      const n = lines.length
      lines = lines.filter((other) => !(other.length > c!.ply && samePrefix(other, line, c!.ply) && other[c!.ply] !== line[c!.ply]))
      removed += n - lines.length
    }
  }
  // A line already covered by a longer one adds nothing; shorter lines it carries on are replaced by it.
  if (lines.some((other) => samePrefix(other, line, line.length))) {
    rep[side] = lines
    return { added: false, conflict, removed }
  }
  rep[side] = [...lines.filter((other) => !samePrefix(line, other, other.length)), line]
  return { added: true, conflict, removed }
}

export function removeLine(rep: Repertoire, side: Side, line: string[]): void {
  rep[side] = rep[side].filter((other) => lineKey(side, other) !== lineKey(side, line))
}

/** Adds many lines (an opening and its variations); lines that disagree with yours are skipped. */
export function addMany(rep: Repertoire, side: Side, lines: string[][]): { added: number; skipped: number } {
  let added = 0
  let skipped = 0
  for (const line of lines) {
    const result = addLine(rep, side, line)
    if (result.added) added++
    else if (result.conflict) skipped++
  }
  return { added, skipped }
}

/** Your move after `moves`, if the repertoire has one, and the opponent replies it prepares for. */
export function movesAfter(rep: Repertoire, side: Side, moves: string[]): string[] {
  const next = new Set<string>()
  for (const line of rep[side]) if (line.length > moves.length && samePrefix(line, moves, moves.length)) next.add(line[moves.length])
  return [...next]
}

/** Lines sorted as a tree reads: by their moves. */
export const sorted = (lines: string[][]) => [...lines].sort((a, b) => a.join(' ').localeCompare(b.join(' ')))

/** The lines due for review, the most overdue first; lines never trained come first of all. */
export function dueLines(rep: Repertoire, side: Side, progress: Progress[], now: number): string[][] {
  const due = new Map(progress.map((p) => [p.name, p.due]))
  return rep[side]
    .filter((line) => (due.get(lineKey(side, line)) ?? 0) <= now)
    .sort((a, b) => (due.get(lineKey(side, a)) ?? -1) - (due.get(lineKey(side, b)) ?? -1))
}

export function loadRepertoire(): Repertoire {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (saved && Array.isArray(saved.w) && Array.isArray(saved.b)) return { w: saved.w, b: saved.b }
  } catch {
    // Start again if the saved data is damaged.
  }
  return { w: [], b: [] }
}

export const saveRepertoire = (rep: Repertoire) => localStorage.setItem(KEY, JSON.stringify(rep))

export function loadLineProgress(): Progress[] {
  try {
    const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

/** Records a drilled line and returns when it is due again. */
export function recordLine(side: Side, line: string[], clean: boolean, now = Date.now()): Progress {
  const all = loadLineProgress()
  const name = lineKey(side, line)
  const index = all.findIndex((p) => p.name === name)
  const next = grade(name, side, clean, all[index], now)
  if (index >= 0) all[index] = next
  else all.push(next)
  localStorage.setItem(PROGRESS_KEY, JSON.stringify(all))
  return next
}
