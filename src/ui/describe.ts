import type { Move } from 'chess.js'

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const

/** A move in plain words, for people who do not read chess notation. */
export function describe(move: Move): string {
  const side = move.color === 'w' ? 'White' : 'Black'
  let text: string
  if (move.san.startsWith('O-O')) {
    text = `${side} castles ${move.san.startsWith('O-O-O') ? 'queenside' : 'kingside'}`
  } else {
    text = `${side} moves the ${NAMES[move.piece]} from ${move.from} to ${move.to}`
    if (move.captured) text += `, taking a ${NAMES[move.captured]}`
    if (move.promotion) text += `, and it becomes a ${NAMES[move.promotion]}`
  }
  if (move.san.endsWith('#')) text += ', checkmate'
  else if (move.san.endsWith('+')) text += ', giving check'
  return `${text}.`
}

/** "1. e4 c5 2. Nf3" */
export const numbered = (moves: string[]): string =>
  moves.map((san, i) => (i % 2 ? san : `${i / 2 + 1}. ${san}`)).join(' ')
