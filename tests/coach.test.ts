import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { chooseWeaker } from '../src/coach/engine'
import { addGame, advise, marginOf, marginWords, newProfile, ratingAfter, summarise } from '../src/coach/profile'
import { finalScore, forWhite, isFork, reviewGame, winChance, type PositionEval } from '../src/coach/review'
import { pickTactic, solves, toTactics, type TacticsData } from '../src/coach/tactics'
import { Book } from '../src/openings/book'

const book = new Book(JSON.parse(readFileSync('public/openings.json', 'utf8')))
const tactics = toTactics(JSON.parse(readFileSync('public/tactics.json', 'utf8')) as TacticsData)

const cp = (n: number, best?: string): PositionEval => ({ score: { cp: n }, best })

describe('scores', () => {
  it('turns engine scores into winning chances', () => {
    expect(winChance({ cp: 0 })).toBe(50)
    expect(winChance({ cp: 300 })).toBeGreaterThan(70)
    expect(winChance({ mate: 2 })).toBe(100)
    expect(winChance({ mate: -1 })).toBe(0)
    expect(forWhite({ cp: 50 }, 'b')).toEqual({ cp: -50, mate: undefined })
  })

  it('scores finished games', () => {
    const mated = new Chess()
    for (const san of 'f3 e5 g4 Qh4#'.split(' ')) mated.move(san)
    expect(winChance(finalScore(mated))).toBe(0)
  })
})

describe('game review', () => {
  it('finds a move that allowed checkmate', () => {
    const moves = 'e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#'.split(' ')
    const evals = [cp(30), cp(30), cp(30), cp(50), cp(50), cp(60, 'd8e7'), { score: { mate: 1 }, best: 'h5f7' }, { score: { mate: 1 } }]
    const review = reviewGame(moves, evals, 'b', book)
    const nf6 = review.moves.find((m) => m.san === 'Nf6')!
    expect(nf6.kind).toBe('blunder')
    expect(nf6.cause).toBe('allowed-mate')
    expect(nf6.best).toBe('Qe7')
    expect(nf6.phase).toBe('opening')
    expect(review.themes.mateIn2).toBe(1)
    expect(review.moves.every((m) => m.ply % 2 === 1)).toBe(true)
    expect(review.accuracy).toBeLessThan(80)
  })

  it('finds a piece left hanging', () => {
    const review = reviewGame(['e4', 'd5', 'Qg4'], [cp(30), cp(0), cp(0, 'e4d5'), cp(-900, 'c8g4')], 'w')
    const qg4 = review.moves.at(-1)!
    expect(qg4.cause).toBe('hung-piece')
    expect(qg4.best).toBe('exd5')
    expect(review.themes.hangingPiece).toBe(1)
  })

  it('does not flag good moves', () => {
    const review = reviewGame(['e4', 'e5', 'Nf3'], [cp(30), cp(30), cp(30), cp(35)], 'w')
    expect(review.moves.every((m) => !m.kind)).toBe(true)
    expect(review.accuracy).toBe(100)
  })

  it('spots forks', () => {
    const game = new Chess('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1')
    const fork = game.move('Nc7+')
    expect(isFork(game, fork)).toBe(true)
    const quiet = new Chess('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1')
    expect(isFork(quiet, quiet.move('Nb4'))).toBe(false)
  })

  it('notices where you left opening theory', () => {
    const moves = 'e4 e5 Nf3 Nc6 Bc4 Bc5 Kf1 Nf6'.split(' ')
    const { knownTo } = book.identify(moves)
    const review = reviewGame(moves, moves.map(() => cp(0)).concat(cp(0)), 'w', book)
    expect(review.opening).toBeTruthy()
    expect(review.leftBook?.ply).toBe(knownTo)
    expect(review.leftBook?.played).toBe('Kf1')
    expect(review.leftBook?.book.length).toBeGreaterThan(0)
  })
})

describe('profile and advice', () => {
  it('adjusts the rating', () => {
    expect(ratingAfter(1000, 1000, 1, 0)).toBe(1020)
    expect(ratingAfter(1000, 1000, 0, 0)).toBe(980)
    expect(ratingAfter(1000, 1000, 0.5, 20)).toBe(1000)
  })

  it('moves the rating more after a crushing result and less after a close one', () => {
    const crushing = marginOf({ winnerAccuracy: 95, loserBlunders: 3, materialLead: 12, moves: 18 })
    const close = marginOf({ winnerAccuracy: 55, loserBlunders: 0, materialLead: 0, moves: 70 })
    expect(crushing).toBe(1.5)
    expect(close).toBe(0.75)
    expect(marginOf({ winnerAccuracy: 78, loserBlunders: 1, materialLead: 4, moves: 40 })).toBeGreaterThan(0.9)
    expect(ratingAfter(1000, 1000, 1, 0, crushing)).toBe(1030)
    expect(ratingAfter(1000, 1000, 0, 0, crushing)).toBe(970)
    expect(ratingAfter(1000, 1000, 1, 0, close)).toBe(1015)
    expect(marginWords(crushing, true)).toContain('crushing win')
    expect(marginWords(crushing, false)).toContain('heavy loss')
    expect(marginWords(close, true)).toContain('close win')
    expect(marginWords(1.1, true)).toBe('')
  })

  it('recommends puzzles for repeated mistakes and help with a losing opening', () => {
    const profile = newProfile(1000)
    const hung = reviewGame(['e4', 'd5', 'Qg4'], [cp(30), cp(0), cp(0, 'e4d5'), cp(-900, 'c8g4')], 'w')
    hung.opening = 'Scandinavian Defense'
    addGame(profile, summarise(hung, 'a', 'pt', 0))
    addGame(profile, summarise(hung, 'b', 'lichess', 0))
    addGame(profile, summarise(hung, 'b', 'lichess', 0))
    expect(profile.games).toHaveLength(2)
    const advice = advise(profile)
    expect(advice[0].theme).toBe('hangingPiece')
    expect(advice[0].text).toContain('2 times')
    expect(advice.find((a) => a.opening)?.opening).toEqual({ name: 'Scandinavian Defense', side: 'w' })
  })

  it('has nothing to say before any games', () => {
    expect(advise(newProfile())).toEqual([])
  })
})

describe('tactics', () => {
  it('has a legal, well-spread offline set', () => {
    expect(tactics.length).toBeGreaterThan(2000)
    for (const t of tactics) {
      const game = new Chess(t.fen)
      for (const uci of t.moves) game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    }
    for (const theme of ['fork', 'pin', 'mateIn1', 'hangingPiece', 'endgame']) {
      expect(tactics.filter((t) => t.themes.includes(theme) && t.rating < 1000).length, theme).toBeGreaterThan(20)
    }
  })

  it('picks a puzzle on the theme near your rating, avoiding ones you have seen', () => {
    const first = pickTactic(tactics, 'fork', 1200, [], () => 0)!
    expect(first.themes).toContain('fork')
    expect(Math.abs(first.rating - 1200)).toBeLessThanOrEqual(150)
    expect(pickTactic(tactics, 'fork', 1200, [first.id], () => 0)!.id).not.toBe(first.id)
  })

  it('accepts any checkmate as a solution', () => {
    // A back-rank mate: Rd8# is the answer; another move only counts if it also mates.
    const fen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'
    expect(solves(fen, 'd1d8', 'd1d8')).toBe(true)
    expect(solves(fen, 'd1d7', 'd1d8')).toBe(true)
    expect(solves(fen, 'd1d8', 'd1d7')).toBe(false)
  })
})

describe('PT strength', () => {
  const result = { best: 'e2e4', lines: [{ move: 'e2e4', cp: 30 }, { move: 'd2d4', cp: 25 }, { move: 'a2a3', cp: -20 }] }
  const start = new Chess().fen()

  it('plays the best move when it does not slip', () => {
    expect(chooseWeaker(start, result, 800, () => 0.99)).toBe('e2e4')
  })

  it('sometimes plays a weaker candidate at low levels', () => {
    const rolls = [0.9, 0.1, 0.99]
    expect(chooseWeaker(start, result, 600, () => rolls.shift()!)).toBe('a2a3')
  })
})
