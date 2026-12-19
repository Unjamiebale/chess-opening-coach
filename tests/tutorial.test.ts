import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { TOUR } from '../src/ui/tutorial'

const fenAfter = (moves: string) => {
  const game = new Chess()
  for (const san of moves.split(' ')) game.move(san)
  return game.fen()
}

describe('tutorial', () => {
  it('has a site tour and a chess course with valid diagrams', () => {
    expect(TOUR.SITE.length).toBeGreaterThanOrEqual(5)
    expect(TOUR.CHESS.length).toBeGreaterThanOrEqual(9)
    for (const step of [...TOUR.SITE, ...TOUR.CHESS]) {
      expect(step.text.length).toBeGreaterThan(0)
      if (!step.diagram) continue
      const game = new Chess(step.diagram.fen)
      if (step.diagram.movesOf) expect(game.moves({ square: step.diagram.movesOf }).length, step.title).toBeGreaterThan(0)
    }
  })

  it('shows the right positions', () => {
    const fen = (title: string) => TOUR.CHESS.find((s) => s.title === title)!.diagram!.fen
    expect(fen('The king, check and checkmate')).toBe(fenAfter('f3 e5 g4 Qh4#'))
    expect(new Chess(fen('The king, check and checkmate')).isCheckmate()).toBe(true)
    expect(fen('Reading moves and counting material')).toBe(fenAfter('e4 e5 Nf3'))
    expect(fen('How to start a game')).toBe(fenAfter('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O'))
    const castling = new Chess(fen('Special moves')).moves({ square: 'e1' })
    expect(castling).toContain('O-O')
    expect(castling).toContain('O-O-O')
  })
})
