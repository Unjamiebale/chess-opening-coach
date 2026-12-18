import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { completedFunLine, FUN_LINES } from '../src/openings/fun'

describe('fun lines', () => {
  it.each(FUN_LINES)('$name is legal and written in standard notation', (line) => {
    const game = new Chess()
    for (const san of line.moves) expect(game.move(san).san).toBe(san)
    if (line.group === 'Quick mates') {
      expect(game.isCheckmate()).toBe(true)
      expect(game.turn()).not.toBe(line.side)
    }
  })

  it('every ICBM wins the queen', () => {
    for (const line of FUN_LINES.filter((l) => l.name.includes('ICBM'))) {
      const game = new Chess()
      for (const san of line.moves) game.move(san)
      expect(game.history({ verbose: true }).at(-1)?.captured).toBe('q')
    }
  })

  it('includes the knight-first ICBM', () => {
    expect(FUN_LINES.filter((l) => l.name.includes('ICBM')).length).toBe(3)
    expect(FUN_LINES.find((l) => l.name === 'ICBM Gambit (White): knight first')?.moves[0]).toBe('Nf3')
  })

  it('has unique names and spots a finished trick', () => {
    expect(new Set(FUN_LINES.map((l) => l.name)).size).toBe(FUN_LINES.length)
    expect(completedFunLine('e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#'.split(' '))?.name).toBe("Scholar's Mate")
    expect(completedFunLine(['e4', 'e5'])).toBeUndefined()
  })
})
