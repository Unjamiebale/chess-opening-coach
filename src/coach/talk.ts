// What PT says during a game: short, friendly comments on the opening, your moves and its own.
import { Chess } from 'chess.js'
import type { Book } from '../openings/book'
import { explain, noteFor, theoryFor } from '../theory'
import { explainCause, winChance, type MoveReview, type PositionEval } from './review'

export interface TalkState {
  /** The last opening PT named, so it only names each one once. */
  opening?: string
  leftBook: boolean
  castled: boolean
  /** Who is clearly better, as PT last said. */
  mood: 'even' | 'you' | 'pt'
  /** Your move number when PT last praised a move, so praise doesn't come every move. */
  praisedAt: number
}

export const newTalk = (): TalkState => ({ leftBook: false, castled: false, mood: 'even', praisedAt: -10 })

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const
const PRAISE = ['Good move.', 'Nice, that is the move I would have played.', 'Strong move.', 'Well played.']

function replay(moves: string[]): Chess {
  const game = new Chess()
  for (const san of moves) game.move(san)
  return game
}

/** The opening and leaving the book: said after either side’s move. */
function openingTalk(moves: string[], book: Book, state: TalkState): string[] {
  const { opening, knownTo } = book.identify(moves)
  const lines: string[] = []
  if (knownTo === moves.length && opening && opening.name !== state.opening) {
    state.opening = opening.name
    lines.push(`This is the ${opening.name}.`)
  } else if (knownTo < moves.length && !state.leftBook && moves.length > 2) {
    state.leftBook = true
    lines.push('We have left the known opening moves. From here it is about plans: finish developing, castle, and watch for tactics.')
  }
  return lines
}

/** Who is better now, said only when it changes. */
function moodTalk(score: PositionEval['score'] | undefined, color: 'w' | 'b', state: TalkState): string[] {
  if (!score) return []
  const yours = color === 'w' ? winChance(score) : 100 - winChance(score)
  if (yours >= 80 && state.mood !== 'you') {
    state.mood = 'you'
    return ['You are clearly better now. Swap pieces and keep things simple.']
  }
  if (yours <= 20 && state.mood !== 'pt') {
    state.mood = 'pt'
    return ['I am clearly better now. Look for active moves and tricks, and don’t give up.']
  }
  if (yours > 35 && yours < 65 && state.mood !== 'even') {
    state.mood = 'even'
    return ['The game is balanced again.']
  }
  return []
}

/**
 * Comments on your move. `review` is the engine’s verdict on it, when known; `warned` is true
 * when PT has already warned you about a blunder, so it doesn’t say it twice.
 */
export function talkAboutYourMove(args: {
  moves: string[]
  color: 'w' | 'b'
  book: Book
  state: TalkState
  review?: MoveReview
  after?: PositionEval
  warned?: boolean
}): string[] {
  const { moves, color, book, state, review, after, warned } = args
  const game = replay(moves)
  const move = game.history({ verbose: true }).at(-1)!
  const lines = openingTalk(moves, book, state)
  const yourMove = Math.floor(moves.length / 2)

  if (review?.kind === 'blunder' && !warned) {
    lines.push(`Ouch, ${review.san} is a blunder.${review.best ? ` ${review.best} was much better.` : ''}${review.cause ? ` ${explainCause(review.cause)}` : ''}`)
  } else if (review?.kind === 'mistake') {
    lines.push(`${review.san} is a mistake.${review.best ? ` ${review.best} was stronger.` : ''}${review.cause ? ` ${explainCause(review.cause)}` : ''}`)
  } else if (review?.kind === 'inaccuracy') {
    lines.push(`${review.san} is a little inaccurate${review.best ? `; ${review.best} was a bit better` : ''}.`)
  } else if (review && review.loss < 1 && state.leftBook && yourMove - state.praisedAt >= 3) {
    state.praisedAt = yourMove
    lines.push(PRAISE[yourMove % PRAISE.length])
  }

  if ((move.isKingsideCastle() || move.isQueensideCastle()) && !state.castled) {
    state.castled = true
    lines.push('Castling: your king is safer, and a rook joins the game.')
  } else if (move.captured && move.captured !== 'p' && !review?.kind) {
    lines.push(`You took my ${NAMES[move.captured]}.`)
  }
  if (!review?.kind) lines.push(...moodTalk(after?.score, color, state))
  return lines
}

/** PT explains its own move: the hand-written note when the move is in a known line. */
export function talkAboutMyMove(args: { moves: string[]; color: 'w' | 'b'; book: Book; state: TalkState; after?: PositionEval }): string[] {
  const { moves, color, book, state, after } = args
  const index = moves.length - 1
  const san = moves[index]
  const named = book.identify(moves).opening
  const note = noteFor(moves, index, named ? theoryFor(named.name) : undefined)
  const why = note.auto ? explain(moves.slice(0, index), san) : note.text
  const lines = [...openingTalk(moves, book, state)]
  lines.push(`I play ${san}. ${why}`)
  if (replay(moves).isCheck() && !/check/i.test(why)) lines.push('You are in check.')
  lines.push(...moodTalk(after?.score, color, state))
  return lines
}
