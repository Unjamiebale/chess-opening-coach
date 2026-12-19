import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { newTalk, talkAboutMyMove, talkAboutYourMove } from '../src/coach/talk'
import { Book } from '../src/openings/book'

const book = new Book(JSON.parse(readFileSync('public/openings.json', 'utf8')))
const line = (s: string) => s.split(' ')

describe('PT talking during a game', () => {
  it('names the opening once, and says when the book ends', () => {
    const state = newTalk()
    const first = talkAboutYourMove({ moves: line('e4 e5 Nf3 Nc6 Bc4'), color: 'w', book, state })
    expect(first.join(' ')).toContain('This is the Italian Game.')
    expect(talkAboutYourMove({ moves: line('e4 e5 Nf3 Nc6 Bc4 Bc5 c3'), color: 'w', book, state }).join(' ')).not.toContain('Italian Game.')
    const out = talkAboutYourMove({ moves: line('e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5 Qb3 Nce7 O-O O-O Rfe1 c6 a4 a5'), color: 'w', book, state })
    expect(out.join(' ')).toContain('left the known opening moves')
  })

  it('comments on mistakes, but not twice after a warning', () => {
    const review = { ply: 2, san: 'Qg4', loss: 40, kind: 'blunder' as const, cause: 'hung-piece' as const, best: 'exd5', phase: 'opening' as const }
    const moves = line('e4 d5 Qg4')
    expect(talkAboutYourMove({ moves, color: 'w', book, state: newTalk(), review }).join(' ')).toContain('Ouch, Qg4 is a blunder. exd5 was much better.')
    expect(talkAboutYourMove({ moves, color: 'w', book, state: newTalk(), review, warned: true }).join(' ')).not.toContain('Ouch')
    const mistake = { ...review, loss: 12, kind: 'mistake' as const }
    expect(talkAboutYourMove({ moves, color: 'w', book, state: newTalk(), review: mistake }).join(' ')).toContain('Qg4 is a mistake')
  })

  it('notices castling, captures and who is better', () => {
    const state = newTalk()
    const castled = talkAboutYourMove({ moves: line('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O'), color: 'w', book, state })
    expect(castled.join(' ')).toContain('Castling')
    const winning = talkAboutYourMove({ moves: line('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3'), color: 'w', book, state, after: { score: { cp: 600 } } })
    expect(winning.join(' ')).toContain('You are clearly better')
    const again = talkAboutYourMove({ moves: line('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3'), color: 'w', book, state, after: { score: { cp: 650 } } })
    expect(again.join(' ')).not.toContain('clearly better')
    const took = talkAboutYourMove({ moves: line('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 b5 Bb3 Na5 d3 Nxb3'), color: 'b', book, state: newTalk() })
    expect(took.join(' ')).toContain('You took my bishop.')
  })

  it('explains its own moves', () => {
    const state = newTalk()
    expect(talkAboutMyMove({ moves: line('e4 e5'), color: 'w', book, state }).join(' ')).toMatch(/^.*I play e5\. /)
    const check = talkAboutMyMove({ moves: line('e4 e5 f3 Qh4+'), color: 'w', book, state: newTalk() }).join(' ')
    expect(check).toContain('I play Qh4+.')
    expect(check).toMatch(/check/)
  })
})
