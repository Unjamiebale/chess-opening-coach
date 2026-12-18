import { describe, expect, it } from 'vitest'
import { drawSquares, mateSquares } from '../src/ui/board'

describe('checkmate colours', () => {
  it('marks the mated king and the winner', () => {
    expect(mateSquares('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')).toEqual({ lost: 'e1', won: 'e8' })
    expect(mateSquares('r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4')).toEqual({ lost: 'e8', won: 'e1' })
  })

  it('leaves other positions alone', () => {
    expect(mateSquares('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBeUndefined()
    expect(mateSquares('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toBeUndefined() // stalemate
  })

  it('marks both kings in a draw', () => {
    expect(drawSquares('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toEqual(['g6', 'h8']) // stalemate
    expect(drawSquares('8/8/4k3/8/8/2K5/8/8 w - - 0 1')).toEqual(['c3', 'e6']) // kings only
    expect(drawSquares('8/8/4k3/8/8/2K5/8/7R w - - 100 80')).toEqual(['c3', 'e6']) // 50-move rule
    expect(drawSquares('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 8 5', true)).toEqual(['e1', 'e8'])
    expect(drawSquares('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBeUndefined()
    expect(drawSquares('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', true)).toBeUndefined() // mate wins
  })
})
