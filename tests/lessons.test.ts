import { describe, expect, it } from 'vitest'
import { exampleStart, LESSONS } from '../src/coach/lessons'
import { isFork } from '../src/coach/review'
import { THEME_NAMES } from '../src/coach/tactics'

describe('tactics lessons', () => {
  it('cover every theme', () => {
    for (const theme of Object.keys(THEME_NAMES)) expect(LESSONS[theme], theme).toBeDefined()
  })

  it.each(Object.entries(LESSONS))('%s: explained, with legal examples that work', (theme, lesson) => {
    expect(lesson.idea.length).toBeGreaterThan(0)
    expect(lesson.spot.length).toBeGreaterThan(0)
    expect(lesson.examples.length).toBeGreaterThanOrEqual(2)
    for (const example of lesson.examples) {
      expect(example.captions).toHaveLength(example.moves.length)
      const game = exampleStart(example)
      for (const san of example.accept ?? []) expect(() => exampleStart(example).move(san), san).not.toThrow()
      const first = exampleStart(example)
      const move = first.move(example.moves[0])
      for (const san of example.moves) expect(game.move(san).san, `${theme}: ${san}`).toBe(san)
      if (theme.startsWith('mate') || theme === 'backRankMate') expect(game.isCheckmate(), theme).toBe(true)
      if (theme === 'fork') expect(isFork(first, move), example.intro).toBe(true)
      if (['hangingPiece', 'skewer', 'discoveredAttack', 'trappedPiece'].includes(theme)) {
        expect(game.history({ verbose: true }).some((m) => m.captured && m.captured !== 'p') || theme === 'trappedPiece', theme).toBe(true)
      }
      if (theme === 'endgame') expect(game.history().at(-1), example.intro).toMatch(/=Q/)
    }
  })
})
