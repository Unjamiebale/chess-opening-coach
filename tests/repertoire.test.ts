import { describe, expect, it } from 'vitest'
import { addLine, addMany, conflictOf, dueLines, lineKey, movesAfter, removeLine, tidy, type Repertoire } from '../src/trainer/repertoire'

const italian = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']
const empty = (): Repertoire => ({ w: [], b: [] })

describe('repertoire', () => {
  it('keeps lines legal and ending with your move', () => {
    expect(tidy([...italian, 'Bc5'], 'w')).toEqual(italian)
    expect(tidy(['e4', 'c5'], 'b')).toEqual(['e4', 'c5'])
    expect(tidy(['e4'], 'b')).toBeUndefined()
    expect(tidy(['e4', 'e4'], 'w')).toBeUndefined()
  })

  it('adds lines, letting the opponent branch but not you', () => {
    const rep = empty()
    expect(addLine(rep, 'w', italian).added).toBe(true)
    // A different reply by Black is fine.
    expect(addLine(rep, 'w', ['e4', 'c5', 'Nf3']).added).toBe(true)
    // A different move of yours at the same place is a conflict.
    const result = addLine(rep, 'w', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'])
    expect(result).toMatchObject({ added: false, conflict: { ply: 4, yours: 'Bc4', theirs: 'Bb5' } })
    expect(conflictOf(rep.w, 'w', ['d4'])).toMatchObject({ ply: 0, yours: 'e4' })
    expect(movesAfter(rep, 'w', ['e4'])).toEqual(['e5', 'c5'])
    expect(movesAfter(rep, 'w', ['e4', 'e5'])).toEqual(['Nf3'])
  })

  it('replaces your old move when asked', () => {
    const rep = empty()
    addLine(rep, 'w', italian)
    addLine(rep, 'w', [...italian, 'Bc5', 'c3'])
    addLine(rep, 'w', ['e4', 'c5', 'Nf3'])
    const result = addLine(rep, 'w', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], true)
    expect(result).toMatchObject({ added: true, removed: 1 })
    expect(rep.w).toEqual([['e4', 'c5', 'Nf3'], ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']])
  })

  it('merges a longer line with the shorter one it carries on', () => {
    const rep = empty()
    addLine(rep, 'w', italian)
    expect(addLine(rep, 'w', [...italian, 'Bc5', 'c3']).added).toBe(true)
    expect(rep.w).toEqual([[...italian, 'Bc5', 'c3']])
    expect(addLine(rep, 'w', italian).added).toBe(false)
    removeLine(rep, 'w', [...italian, 'Bc5', 'c3'])
    expect(rep.w).toEqual([])
  })

  it('adds an opening and its variations, skipping ones that disagree', () => {
    const rep = empty()
    const result = addMany(rep, 'b', [['e4', 'c6', 'd4', 'd5'], ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5'], ['e4', 'c6', 'd4', 'd5', 'e5', 'c5'], ['e4', 'c6', 'Nc3', 'd5']])
    expect(result).toEqual({ added: 3, skipped: 1 })
    expect(rep.b).toHaveLength(2)
  })

  it('brings up new and overdue lines first', () => {
    const rep: Repertoire = { w: [['e4'], ['d4'], ['c4']], b: [] }
    const progress = [
      { name: lineKey('w', ['e4']), side: 'w' as const, box: 1, due: 500 },
      { name: lineKey('w', ['d4']), side: 'w' as const, box: 2, due: 5000 },
    ]
    expect(dueLines(rep, 'w', progress, 1000)).toEqual([['c4'], ['e4']])
  })
})
