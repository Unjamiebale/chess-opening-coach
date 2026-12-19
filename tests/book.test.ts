import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { Book } from '../src/openings/book'

const book = new Book(JSON.parse(readFileSync('public/openings.json', 'utf8')))
const fenAfter = (moves: string) => {
  const game = new Chess()
  for (const san of moves.split(' ')) game.move(san)
  return game.fen()
}

describe('opening book', () => {
  it('names an opening', () => {
    const { opening } = book.identify('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6'.split(' '))
    expect(opening?.name).toBe('Sicilian Defense: Najdorf Variation')
    expect(opening?.eco).toBe('B90')
  })

  it('matches transpositions by position', () => {
    expect(book.identify(['c4', 'e6', 'd4', 'd5']).opening?.name).toBe(book.identify(['d4', 'd5', 'c4', 'e6']).opening?.name)
  })

  it('keeps the last name after the game leaves the book', () => {
    const result = book.identify('e4 c5 a3 h6 Ra2 h5 Ra1'.split(' '))
    expect(result.opening?.name).toContain('Sicilian')
    expect(result.knownTo).toBeLessThan(7)
  })

  it('lists replies and their names', () => {
    const replies = book.continuations(fenAfter('e4'))
    expect(replies.find((r) => r.san === 'c5')?.opening.name).toBe('Sicilian Defense')
    expect(replies.length).toBeGreaterThan(10)
  })

  it('lists every named variation of an opening', () => {
    const find = (name: string) => book.openings.find((o) => o.name === name)!
    const names = (name: string) => book.variations(find(name)).map((o) => o.name)
    const sicilian = names('Sicilian Defense')
    expect(sicilian.length).toBeGreaterThan(100)
    expect(sicilian).toContain('Sicilian Defense: Najdorf Variation')
    expect(sicilian).not.toContain('Sicilian Defense')
    expect(new Set(sicilian).size).toBe(sicilian.length)
    const kings = names("King's Gambit")
    expect(kings).toContain("King's Gambit Accepted: Kieseritzky Gambit")
    expect(kings).toContain("King's Gambit Declined: Falkbeer Countergambit")
    const queens = names("Queen's Gambit")
    expect(queens).toContain('Slav Defense')
    expect(queens).toContain("Queen's Gambit Accepted")
    expect(queens).toContain("Queen's Gambit Declined: Albin Countergambit")
    expect(names('Sicilian Defense: Najdorf Variation')).toContain('Sicilian Defense: Najdorf Variation, English Attack')
  })

  it('searches all openings', () => {
    expect(book.openings.length).toBeGreaterThan(3000)
    expect(book.search('kings gambit')[0].name).toBe("King's Gambit")
    expect(book.search('spanish')[0].name).toBe('Ruy Lopez')
    expect(book.search('russian game')[0].name).toBe("Petrov's Defense")
  })

  it('every stored line is legal and ends in a named position', () => {
    for (const opening of book.openings) {
      expect(book.openingAt(fenAfter(opening.moves.join(' '))), opening.name).toBeDefined()
    }
  }, 60_000)
})
