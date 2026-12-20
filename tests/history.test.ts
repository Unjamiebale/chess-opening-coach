import { Chess } from 'chess.js'
import { beforeEach, describe, expect, it } from 'vitest'
import { loadHistory, MAX_HISTORY, removeFromHistory, resultFor, saveToHistory, scoreOf, toPgn, type PlayedGame } from '../src/coach/history'

const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  Object.assign(globalThis, {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
    dispatchEvent: () => true,
  })
})

const game = (id: string, extra: Partial<PlayedGame> = {}): PlayedGame => ({
  id, date: new Date(2026, 11, 20).getTime(), kind: 'pt', color: 'b', result: '0-1', how: 'by checkmate', you: 950, opponent: 900,
  moves: ['f3', 'e5', 'g4', 'Qh4#'], ...extra,
})

describe('game history', () => {
  it('keeps the newest games first, up to the limit', () => {
    for (let i = 0; i < MAX_HISTORY + 5; i++) saveToHistory(game(`g${i}`))
    const all = loadHistory()
    expect(all).toHaveLength(MAX_HISTORY)
    expect(all[0].id).toBe(`g${MAX_HISTORY + 4}`)
    removeFromHistory(all[0].id)
    expect(loadHistory()[0].id).toBe(`g${MAX_HISTORY + 3}`)
  })

  it('works out results from your side', () => {
    expect(resultFor('w', 1)).toBe('1-0')
    expect(resultFor('b', 1)).toBe('0-1')
    expect(resultFor('b', 0)).toBe('1-0')
    expect(resultFor('w', 0.5)).toBe('1/2-1/2')
    expect(scoreOf(game('a'))).toBe(1)
  })

  it('writes PGN that chess programs can read', () => {
    const pgn = toPgn(game('a', { kind: 'online', time: '5+3' }))
    expect(pgn).toContain('[White "Online opponent (900)"]')
    expect(pgn).toContain('[Black "You"]')
    expect(pgn).toContain('[Date "2026.12.20"]')
    expect(pgn).toContain('[TimeControl "300+3"]')
    expect(pgn).toContain('1. f3 e5 2. g4 Qh4# 0-1')
    const chess = new Chess()
    chess.loadPgn(pgn)
    expect(chess.isCheckmate()).toBe(true)
  })

  it('wraps long games at 80 characters', () => {
    const moves = Array.from({ length: 60 }, (_, i) => ['Nf3', 'Nf6', 'Ng1', 'Ng8'][i % 4])
    const lines = toPgn(game('a', { moves, result: '1/2-1/2' })).split('\n')
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(80)
  })
})
