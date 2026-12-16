import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Book } from '../src/openings/book'
import { buildPuzzles, linesFor, pickRound, ROUND } from '../src/trainer/puzzles'

const book = new Book(JSON.parse(readFileSync('public/openings.json', 'utf8')))
const italian = book.openings.find((o) => o.name === 'Italian Game')!

describe('puzzles', () => {
  const puzzles = buildPuzzles(linesFor(italian, book.openings), 'w')

  it('covers the variations, one puzzle per position and answer', () => {
    expect(puzzles.length).toBeGreaterThan(ROUND)
    expect(new Set(puzzles.map((p) => p.key)).size).toBe(puzzles.length)
    expect(puzzles.every((p) => p.before.length % 2 === 0)).toBe(true)
  })

  it('knows when another line plays a different move', () => {
    expect(puzzles.some((p) => p.others.length > 0 && !p.others.includes(p.answer))).toBe(true)
  })

  it('asks the least known and earliest first', () => {
    const [first] = pickRound(puzzles, {})
    expect(first.before).toHaveLength(0)
    expect(pickRound(puzzles, { [first.key]: 1 }).map((p) => p.key)).not.toContain(first.key)
  })
})
