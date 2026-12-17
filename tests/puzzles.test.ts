import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Book } from '../src/openings/book'
import { buildCounterPuzzles, buildNamePuzzles, buildPuzzles, linesFor, pickRound, ROUND } from '../src/trainer/puzzles'

const book = new Book(JSON.parse(readFileSync('public/openings.json', 'utf8')))
const opening = (name: string) => book.openings.find((o) => o.name === name)!
const italian = opening('Italian Game')

describe('find the move', () => {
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

describe('name the opening', () => {
  const puzzles = buildNamePuzzles(linesFor(italian, book.openings), book)

  it('offers four different names including the right one', () => {
    for (const p of puzzles) {
      expect(p.options).toHaveLength(4)
      expect(new Set(p.options).size).toBe(4)
      expect(p.options).toContain(p.answer)
    }
  })

  it('names the line as the board does', () => {
    const p = puzzles.find((x) => x.before.join(' ') === italian.moves.join(' '))!
    expect(p.answer).toBe('Italian Game')
    expect(book.identify(p.before).opening?.name).toBe(p.answer)
  })
})

describe('name the counter', () => {
  const sicilian = opening('Sicilian Defense')
  const puzzles = buildCounterPuzzles([sicilian], 'b', book, sicilian.moves.length)

  it('asks for the names of White replies to the Sicilian', () => {
    const alapin = puzzles.find((p) => p.before.join(' ') === 'e4 c5 c3')
    expect(alapin?.answer).toContain('Alapin')
    expect(alapin?.options).toContain(alapin?.answer)
    expect(puzzles.every((p) => p.before.length === 3 && p.answer !== 'Sicilian Defense')).toBe(true)
  })

  it('puts common counters first', () => {
    const first = pickRound(puzzles, {}, 5).map((p) => p.answer)
    expect(first.some((name) => /Alapin|Smith-Morra|Closed/.test(name))).toBe(true)
  })

  it('uses other counters from the same position as wrong answers', () => {
    const counters = new Set(puzzles.map((p) => p.answer))
    expect(puzzles.every((p) => p.options.filter((o) => counters.has(o)).length >= 3)).toBe(true)
  })

  it('only counters moves by the other side', () => {
    expect(buildCounterPuzzles([italian], 'w', book, italian.moves.length).every((p) => p.before.length % 2 === 0)).toBe(true)
  })
})
