import { describe, expect, it } from 'vitest'
import { dayOf, finish, firstTry, hash, previousDay, ptPuzzle, stateFor, universalPuzzle, weakTheme } from '../src/coach/daily'
import type { Tactic } from '../src/coach/tactics'

const tactic = (id: string, rating: number, themes = ['fork']): Tactic => ({ id, fen: '', moves: [], rating, themes })
const all = Array.from({ length: 200 }, (_, i) => tactic(`t${i}`, 800 + i * 7, [i % 2 ? 'fork' : 'pin']))

describe('daily puzzles', () => {
  it('names days and steps back over month and year ends', () => {
    expect(dayOf(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(previousDay('2026-03-01')).toBe('2026-02-28')
    expect(previousDay('2027-01-01')).toBe('2026-12-31')
    expect(hash('abc')).toBe(hash('abc'))
  })

  it('gives everyone the same puzzle of the day, and a new one tomorrow', () => {
    const today = universalPuzzle(all, '2026-12-20')!
    expect(universalPuzzle([...all].reverse(), '2026-12-20')!.id).toBe(today.id)
    expect(today.rating).toBeGreaterThanOrEqual(1100)
    expect(today.rating).toBeLessThanOrEqual(1900)
    const week = new Set(['21', '22', '23', '24', '25', '26'].map((d) => universalPuzzle(all, `2026-12-${d}`)!.id))
    expect(week.size).toBeGreaterThan(3)
  })

  it('picks PT’s puzzle on your theme near your rating, and keeps it for the day', () => {
    const t = ptPuzzle(all, '2026-12-20', 'pin', 1200, [])!
    expect(t.themes).toContain('pin')
    expect(Math.abs(t.rating - 1200)).toBeLessThanOrEqual(150)
    expect(ptPuzzle(all, '2026-12-20', 'pin', 1200, [])!.id).toBe(t.id)
    expect(t.id).not.toBe(universalPuzzle(all, '2026-12-20')!.id)
    // With no puzzle on the theme, the nearest to your rating.
    expect(ptPuzzle(all, '2026-12-20', 'skewer', 1000, [])!.rating).toBe(1003)
  })

  it('chooses the theme from advice, then your weakest, then by day', () => {
    expect(weakTheme('fork', {}, '2026-12-20')).toBe('fork')
    expect(weakTheme(undefined, { pin: { tried: 4, solved: 1 }, fork: { tried: 5, solved: 4 } }, '2026-12-20')).toBe('pin')
    expect(weakTheme(undefined, {}, '2026-12-20')).toBe(weakTheme(undefined, {}, '2026-12-20'))
  })

  it('counts a streak of days, and breaks it after a missed day', () => {
    let s = stateFor(undefined, '2026-12-18')
    expect(firstTry(s, 'universal', false)).toBe(true)
    expect(firstTry(s, 'universal', true)).toBe(false)
    expect(s.universal).toBe('missed')
    finish(s, 'universal')
    finish(s, 'pt')
    expect(s.streak).toBe(1)
    s = stateFor(s, '2026-12-19')
    expect(s.universal).toBeUndefined()
    finish(s, 'pt')
    expect([s.streak, s.best]).toEqual([2, 2])
    // Nothing on the 20th: on the 21st the streak has gone, but the best stays.
    s = stateFor(s, '2026-12-21')
    expect([s.streak, s.best]).toEqual([0, 2])
    finish(s, 'universal')
    expect(s.streak).toBe(1)
  })
})
