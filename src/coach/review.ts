import { Chess, type Move, type Square } from 'chess.js'
import type { Book } from '../openings/book'
import type { Score } from './engine'

/** What the engine thought of one position, from White's point of view. */
export interface PositionEval {
  score: Score
  /** The best move here, in UCI notation. */
  best?: string
}

export type Kind = 'blunder' | 'mistake' | 'inaccuracy'
export type Cause = 'allowed-mate' | 'missed-mate' | 'hung-piece' | 'missed-fork' | 'missed-material' | 'other'
export type Phase = 'opening' | 'middlegame' | 'endgame'

export interface MoveReview {
  /** Index of the move in the game (0 is White's first move). */
  ply: number
  san: string
  /** How much the move lowered your winning chances, in percentage points. */
  loss: number
  kind?: Kind
  cause?: Cause
  /** The engine's move, in SAN, when it was better. */
  best?: string
  phase: Phase
}

export interface GameReview {
  color: 'w' | 'b'
  moves: MoveReview[]
  accuracy: number
  opening?: string
  /** Where you first left known opening theory, if you did. */
  leftBook?: { ply: number; played: string; book: string[] }
  themes: Record<string, number>
}

/** Winning chances for White, 0–100 (the curve Lichess uses). */
export function winChance(score: Score): number {
  if (score.mate !== undefined) return score.mate > 0 ? 100 : 0
  const cp = Math.max(-1000, Math.min(1000, score.cp ?? 0))
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)
}

/** Converts an engine score (side to move) into White's point of view. */
export function forWhite(score: Score, turn: 'w' | 'b'): Score {
  if (turn === 'w') return score
  return { cp: score.cp === undefined ? undefined : -score.cp, mate: score.mate === undefined ? undefined : -score.mate }
}

/** The score of a finished position, where the engine has no move to suggest. */
export function finalScore(game: Chess): Score {
  if (game.isCheckmate()) return { mate: game.turn() === 'w' ? -1 : 1 }
  return { cp: 0 }
}

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 } as const

export function phaseOf(game: Chess, ply: number): Phase {
  if (ply < 20) return 'opening'
  const material = game.board().flat().reduce((sum, p) => sum + (p ? (p.type === 'p' ? 0 : VALUE[p.type]) : 0), 0)
  return material <= 26 ? 'endgame' : 'middlegame'
}

const accuracyOf = (loss: number) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669))

/** True when `move` attacks two or more valuable enemy pieces (or gives check and attacks one). */
export function isFork(after: Chess, move: Move): boolean {
  const enemy = move.color === 'w' ? 'b' : 'w'
  let targets = after.inCheck() ? 1 : 0
  for (const p of after.board().flat()) {
    if (!p || p.color !== enemy || p.type === 'k' || p.type === 'p') continue
    const attacked = after.attackers(p.square as Square, move.color).includes(move.to)
    const worthIt = VALUE[p.type] > VALUE[move.piece] || !after.isAttacked(p.square as Square, enemy)
    if (attacked && worthIt) targets++
  }
  return targets >= 2
}

function causeOf(before: Chess, played: Move, evalBefore: PositionEval, evalAfter: PositionEval, mover: 'w' | 'b'): Cause {
  const sign = mover === 'w' ? 1 : -1
  const mateBefore = (evalBefore.score.mate ?? 0) * sign
  const mateAfter = (evalAfter.score.mate ?? 0) * sign
  if (mateAfter < 0 && mateBefore >= 0) return 'allowed-mate'
  if (mateBefore > 0 && mateAfter <= 0) return 'missed-mate'

  const after = new Chess(before.fen())
  after.move(played.san)
  const reply = evalAfter.best ? safeMove(after, evalAfter.best) : undefined
  if (reply?.captured && VALUE[reply.captured] >= 3) return 'hung-piece'

  const best = evalBefore.best ? safeMove(before, evalBefore.best) : undefined
  if (best) {
    const game = new Chess(before.fen())
    game.move(best.san)
    if (isFork(game, best)) return 'missed-fork'
    if (best.captured && VALUE[best.captured] >= 3) return 'missed-material'
  }
  return 'other'
}

function safeMove(game: Chess, uci: string): Move | undefined {
  try {
    return new Chess(game.fen()).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  } catch {
    return undefined
  }
}

/** Puzzle themes that practise the skill a mistake was missing. */
export const THEMES_FOR: Record<Cause, string[]> = {
  'allowed-mate': ['mateIn2', 'defensiveMove'],
  'missed-mate': ['mateIn1', 'mateIn2'],
  'hung-piece': ['hangingPiece', 'defensiveMove'],
  'missed-fork': ['fork'],
  'missed-material': ['hangingPiece', 'pin'],
  other: [],
}

/**
 * Reviews your moves in a game. `evals[i]` is the position before move i, so
 * there is one more eval than there are moves.
 */
export function reviewGame(moves: string[], evals: PositionEval[], color: 'w' | 'b', book?: Book): GameReview {
  const game = new Chess()
  const reviewed: MoveReview[] = []
  const themes: Record<string, number> = {}
  moves.forEach((san, ply) => {
    const before = new Chess(game.fen())
    const played = game.move(san)
    if (played.color !== color || !evals[ply] || !evals[ply + 1]) return
    const sign = color === 'w' ? 1 : -1
    const chance = (e: PositionEval) => (sign > 0 ? winChance(e.score) : 100 - winChance(e.score))
    const loss = Math.max(0, chance(evals[ply]) - chance(evals[ply + 1]))
    const kind: Kind | undefined = loss >= 15 ? 'blunder' : loss >= 10 ? 'mistake' : loss >= 5 ? 'inaccuracy' : undefined
    const phase = phaseOf(before, ply)
    const entry: MoveReview = { ply, san, loss, kind, phase }
    if (kind) {
      const best = evals[ply].best ? safeMove(before, evals[ply].best!) : undefined
      if (best && best.san !== san) entry.best = best.san
      if (kind !== 'inaccuracy') {
        entry.cause = causeOf(before, played, evals[ply], evals[ply + 1], color)
        const extra = phase === 'endgame' ? ['endgame'] : phase === 'opening' ? ['opening'] : []
        for (const theme of [...THEMES_FOR[entry.cause], ...extra]) themes[theme] = (themes[theme] ?? 0) + 1
      }
    }
    reviewed.push(entry)
  })

  const review: GameReview = {
    color,
    moves: reviewed,
    accuracy: reviewed.length ? Math.round(reviewed.reduce((s, m) => s + accuracyOf(m.loss), 0) / reviewed.length) : 100,
    themes,
  }
  if (book) {
    const { opening, knownTo } = book.identify(moves)
    review.opening = opening?.name
    if (knownTo < moves.length && knownTo < 30) {
      const position = new Chess()
      for (const san of moves.slice(0, knownTo)) position.move(san)
      const theory = book.continuations(position.fen())
      if (position.turn() === color && theory.length) {
        review.leftBook = { ply: knownTo, played: moves[knownTo], book: theory.slice(0, 3).map((c) => c.san) }
      }
    }
  }
  return review
}

const CAUSE_WORDS: Record<Cause, string> = {
  'allowed-mate': 'This allowed a checkmate. Before you move, look at every check your opponent could give.',
  'missed-mate': 'You had a checkmate here. Always look at your checks first.',
  'hung-piece': 'This left a piece where it could be taken. Check what your opponent’s pieces attack before you move.',
  'missed-fork': 'You missed a fork: one piece attacking two at once.',
  'missed-material': 'You missed a chance to win material.',
  other: 'A better plan was available.',
}

/** A short explanation of one reviewed move. */
export function describeMistake(m: MoveReview): string {
  const label = m.kind === 'blunder' ? 'Blunder' : m.kind === 'mistake' ? 'Mistake' : 'Inaccuracy'
  const better = m.best ? ` Better was ${m.best}.` : ''
  const why = m.cause ? ` ${CAUSE_WORDS[m.cause]}` : ''
  return `${label}: ${m.san}.${better}${why}`
}

/** Why a kind of mistake matters, in a sentence or two. */
export const explainCause = (cause: Cause): string => CAUSE_WORDS[cause]

const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

/** One side's material minus the other's, in pawns. */
export function materialLead(game: Chess, color: 'w' | 'b'): number {
  let lead = 0
  for (const piece of game.board().flat()) if (piece) lead += (piece.color === color ? 1 : -1) * VALUES[piece.type]
  return lead
}
