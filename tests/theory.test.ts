import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { Book } from '../src/openings/book'
import { FUN_LINES } from '../src/openings/fun'
import { chunkFor, explain, lessonLine, loadTheory, noteFor, plain, theoryFor, type Theory } from '../src/theory'
import { SHELF } from '../src/theory/library/shelf'
import { THEORY } from '../src/theory/entries'
import { FUN_THEORY } from '../src/theory/fun'

const book = new Book(JSON.parse(readFileSync('public/openings.json', 'utf8')))
const names = new Set(book.openings.map((o) => plain(o.name)))
const chunks = import.meta.glob<{ PAGES: Theory[] }>('../src/theory/library/pages-*.ts', { eager: true })
const LIBRARY = Object.entries(chunks).sort(([a], [b]) => a.localeCompare(b))
  .flatMap(([file, { PAGES }]) => PAGES.map((page) => ({ ...page, chunk: file.match(/(pages-\d+)\.ts$/)![1] })))
/** A page name is real if the book has it, alone or with more after a comma. */
const isName = (m: string) => names.has(plain(m)) || [...names].some((n) => n.startsWith(`${plain(m)},`))
const opening = (name: string) => book.openings.find((o) => plain(o.name) === plain(name))!

describe('theory pages', () => {
  it('cover about 60 families', () => {
    expect(THEORY.length).toBeGreaterThanOrEqual(116)
    expect(new Set(THEORY.map((t) => t.title)).size).toBe(THEORY.length)
  })

  it.each([...THEORY, ...FUN_THEORY, ...LIBRARY])('$title: legal line, a note for every move, complete page', (theory) => {
    const moves = theory.line.split(' ')
    const game = new Chess()
    for (const san of moves) expect(game.move(san).san).toBe(san)
    expect(theory.why).toHaveLength(moves.length)
    moves.forEach((_, i) => expect(noteFor(moves, i, theory).auto, `${theory.title} move ${i + 1}`).toBe(false))
    for (const field of [theory.summary, theory.when]) expect(field.length).toBeGreaterThan(20)
    expect(theory.white.length + theory.black.length).toBeGreaterThan(0)
    expect(theory.against.length).toBeGreaterThan(0)
    expect(theory.watch.length).toBeGreaterThan(0)
  })

  it.each([...THEORY, ...LIBRARY])('$title: names real openings', (theory) => {
    expect(theory.match.some(isName)).toBe(true)
    for (const a of theory.against) expect(isName(a.name), a.name).toBe(true)
  })

  it.each(LIBRARY)('$title: starts from its own opening', (page) => {
    const line = page.line.split(' ')
    for (const m of page.match) expect(isName(m), m).toBe(true)
    const starts = book.openings.filter((o) => page.match.some((m) => plain(o.name) === plain(m) || plain(o.name).startsWith(`${plain(m)},`)))
    expect(starts.some((o) => o.moves.every((san, i) => line[i] === san)), 'a book move order of the page lies on its line').toBe(true)
  })

  it('library pages have their own titles and names, and the shelf lists them all', () => {
    const titles = [...THEORY, ...LIBRARY].map((t) => plain(t.title))
    expect(new Set(titles).size).toBe(titles.length)
    const matches = [...THEORY, ...LIBRARY].flatMap((t) => [...new Set(t.match.map(plain))])
    expect(matches.filter((m, i) => matches.indexOf(m) !== i)).toEqual([])
    expect(SHELF).toEqual(LIBRARY.map(({ title, match, side, style, line, chunk }) => ({ title, match, side, style, line, chunk })))
  })

  it('loads a library page when it is needed', async () => {
    const page = LIBRARY[0]
    if (!page) return
    expect(chunkFor(page.match[0])).toBe(page.chunk)
    await loadTheory(page.match[0])
    expect(theoryFor(page.match[0])?.title).toBe(page.title)
    expect(chunkFor(page.match[0])).toBeUndefined()
  })

  it('every fun line has a page', () => {
    for (const fun of FUN_LINES) expect(theoryFor(fun.name)?.line).toBe(fun.moves.join(' '))
  })

  it('finds the most specific page', () => {
    expect(theoryFor('Sicilian Defense: Najdorf Variation, English Attack')?.title).toBe('Najdorf Sicilian')
    expect(theoryFor('Sicilian Defense: Kan Variation, Wing Attack')?.title).toBe('Kan Sicilian')
    expect(theoryFor('Sicilian Defense: Hyperaccelerated Dragon')?.title).toBe('Sicilian Defence')
    expect(theoryFor('Ruy Lopez: Marshall Attack, Main Line')?.title).toBe('Marshall Attack')
    expect(theoryFor('Ruy Lopez')?.title).toBe('Spanish Opening (Ruy Lopez)')
    expect(theoryFor("Queen's Gambit Declined: Exchange Variation")?.title).toBe('Queen’s Gambit Declined')
    expect(theoryFor("Queen's Gambit")?.title).toBe('Queen’s Gambit')
    expect(theoryFor("King's Gambit Accepted")?.title).toBe('King’s Gambit')
    expect(theoryFor('London System')?.title).toBe('London System')
    expect(theoryFor('Ruy Lopez: Berlin Defense, Rio Gambit Accepted')?.title).toBe('Berlin Defence')
    expect(theoryFor("Queen's Gambit Declined: Albin Countergambit, Lasker Trap")?.title).toBe('Albin Countergambit')
    expect(theoryFor('Scotch Game: Scotch Gambit')?.title).toBe('Italian Game: Scotch Gambit')
    expect(theoryFor("Queen's Pawn Game: Colle System")?.title).toBe('Colle System')
    expect(theoryFor('Amar Opening')).toBeUndefined()
  })

  it('extends a short opening along the main line', () => {
    const italian = opening('Italian Game')
    expect(lessonLine(italian, theoryFor(italian.name)).length).toBeGreaterThan(italian.moves.length)
  })

  it('the 5 starters have extra depth', () => {
    for (const name of ['Italian Game', "Queen's Gambit", 'Sicilian Defense', 'French Defense', 'Caro-Kann Defense']) {
      expect(theoryFor(name)?.depth?.length, name).toBeGreaterThanOrEqual(3)
    }
  })
})

describe('automatic notes', () => {
  it('explains common kinds of move', () => {
    expect(explain([], 'Nh3')).toBe('Develops the knight towards the centre.')
    expect(explain(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'], 'Bxc6')).toBe('Takes the knight on c6.')
    expect(explain(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6'], 'dxc6')).toContain('Takes back on c6')
    expect(explain(['e4', 'e5'], 'Qh5')).toContain('queen')
    expect(explain(['e4', 'f6', 'd4', 'g5'], 'Qh5')).toContain('giving check')
    expect(explain(['e4'], 'h6')).toBe('Stops enemy pieces from using g5.')
  })
})
