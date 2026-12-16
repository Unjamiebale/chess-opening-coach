import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { challengeFor } from '../src/explorer/auth'
import { rankMoves } from '../src/explorer/explorer'
import { chessComGames, lichessGames, parsePgn } from '../src/import/games'
import { grade, INTERVAL_DAYS } from '../src/trainer/schedule'

afterEach(() => vi.unstubAllGlobals())

describe('counters', () => {
  const moves = [
    { san: 'c5', white: 400, draws: 100, black: 500 },
    { san: 'e5', white: 500, draws: 200, black: 300 },
    { san: 'a5', white: 0, draws: 0, black: 2 },
  ]

  it('scores for the side to move and ignores rare moves for best', () => {
    const ranked = rankMoves(moves, 'b')
    expect(ranked.find((m) => m.san === 'c5')).toMatchObject({ score: 0.55, best: true })
    expect(ranked.find((m) => m.san === 'a5')?.best).toBe(false)
  })
})

describe('schedule', () => {
  it('spaces out clean runs and resets on a mistake', () => {
    const first = grade('x', 'w', true, undefined, 0)
    const second = grade('x', 'w', true, first, 0)
    expect(second.box).toBe(2)
    expect(second.due).toBe(INTERVAL_DAYS[2] * 86_400_000)
    expect(grade('x', 'w', false, second, 5)).toMatchObject({ box: 0, due: 5 })
  })
})

describe('sign-in', () => {
  it('builds the PKCE challenge (RFC 7636 example)', async () => {
    expect(await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
  })
})

// Node has no localStorage; the importer reads the sign-in token from it.
beforeEach(() => vi.stubGlobal('localStorage', { getItem: () => null }))

const pgn = (result: string) => `[Event "x"]\n[White "A"]\n[Black "B"]\n[Result "${result}"]\n\n1. e4 {[%clk 0:03:00]} c5 ${result}`

describe('import', () => {
  it('reads PGN with clock comments', () => {
    expect(parsePgn(pgn('1-0')).moves).toEqual(['e4', 'c5'])
  })

  it('rejects rubbish and custom starting positions', () => {
    expect(() => parsePgn('hello there')).toThrow()
    expect(() => parsePgn('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 *')).toThrow(/starting position/)
  })

  it('leaves out unfinished Lichess games', async () => {
    const body = [pgn('1-0'), pgn('*')].map((p) => JSON.stringify({ pgn: p })).join('\n')
    vi.stubGlobal('fetch', async () => new Response(body))
    expect(await lichessGames('someone')).toHaveLength(1)
  })

  it('reads standard Chess.com games only', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      Response.json(
        url.endsWith('archives')
          ? { archives: ['https://api.chess.com/pub/player/a/games/2026/12'] }
          : { games: [{ rules: 'chess', pgn: pgn('0-1') }, { rules: 'chess960', pgn: pgn('0-1') }] },
      ),
    )
    expect(await chessComGames('someone')).toHaveLength(1)
  })

  it('refuses usernames that could change the request', async () => {
    await expect(lichessGames('a/../b')).rejects.toThrow(/username/)
  })
})
