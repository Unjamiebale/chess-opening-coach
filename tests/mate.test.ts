import { describe, expect, it } from 'vitest'
import { mateSquares } from '../src/ui/board'

describe('checkmate colours', () => {
  it('marks the mated king and the winner', () => {
    expect(mateSquares('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')).toEqual({ lost: 'e1', won: 'e8' })
    expect(mateSquares('r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4')).toEqual({ lost: 'e8', won: 'e1' })
  })

  it('leaves other positions alone', () => {
    expect(mateSquares('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBeUndefined()
    expect(mateSquares('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toBeUndefined() // stalemate
  })
})
