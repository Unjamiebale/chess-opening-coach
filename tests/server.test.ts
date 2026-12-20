import { describe, expect, it } from 'vitest'
import { claim, join, move, newGame, nextDeadline, offerDraw, resign, seatOf, setConnected, tick, view } from '../server/src/game'
import { findPair, windowOf, type Seeker } from '../server/src/match'
import { AWAY_MS, CHAT_MAX, cleanChat, FIRST_MOVE_MS, isRoomCode } from '../src/online/protocol'

const player = (token: string, rating = 1000) => ({ token, rating, connected: true })
const matched = (time: '5+3' | 'unlimited' = '5+3') =>
  newGame({ id: 'g1', time, helpers: true, white: player('w'), black: player('b', 1100), now: 0 })

describe('online game rules', () => {
  it('plays legal moves in turn and refuses the rest', () => {
    const g = matched()
    expect(seatOf(g, 'w')).toBe('w')
    expect(seatOf(g, 'nobody')).toBeUndefined()
    expect(move(g, 'b', 'e7e5', 0, 1000)).toBe('It is not your turn.')
    expect(move(g, 'w', 'e2e5', 0, 1000)).toBe('That move is not legal.')
    expect(move(g, 'w', 'e2e4', 0, 1000)).toBeUndefined()
    expect(move(g, 'b', 'e7e5', 0, 2000)).toBe('That move is out of date.')
    expect(move(g, 'b', 'e7e5', 1, 2000)).toBeUndefined()
    expect(g.moves).toEqual(['e4', 'e5'])
  })

  it('runs the clocks with increment once both sides have moved', () => {
    const g = matched('5+3')
    move(g, 'w', 'e2e4', 0, 10_000)
    expect(g.clock?.running).toBeUndefined()
    move(g, 'b', 'e7e5', 1, 20_000)
    expect(g.clock?.running).toBe('w')
    move(g, 'w', 'g1f3', 2, 50_000)
    expect(g.clock!.w).toBe(300_000 - 30_000 + 3000)
    expect(g.clock!.running).toBe('b')
    expect(nextDeadline(g)).toBe(50_000 + 300_000)
    expect(tick(g, 50_000 + 300_000)).toBe(true)
    expect(g.result).toBe('1-0')
    expect(g.reason).toBe('timeout')
  })

  it('calls the game off when the first move is not made', () => {
    const g = matched()
    expect(tick(g, FIRST_MOVE_MS - 1)).toBe(false)
    expect(tick(g, FIRST_MOVE_MS)).toBe(true)
    expect(g.result).toBe('aborted')
  })

  it('ends on checkmate, resignation and agreed draws', () => {
    const mate = matched()
    ;['f2f3', 'e7e5', 'g2g4', 'd8h4'].forEach((uci, ply) => move(mate, ply % 2 ? 'b' : 'w', uci, ply, 1000 * ply))
    expect(mate.result).toBe('0-1')
    expect(mate.reason).toBe('checkmate')

    const resigned = matched()
    move(resigned, 'w', 'e2e4', 0, 0)
    move(resigned, 'b', 'e7e5', 1, 0)
    resign(resigned, 'w', 0)
    expect(resigned.result).toBe('0-1')

    const draw = matched()
    move(draw, 'w', 'e2e4', 0, 0)
    move(draw, 'b', 'e7e5', 1, 0)
    offerDraw(draw, 'w', 0)
    expect(draw.drawOffer).toBe('w')
    offerDraw(draw, 'b', 0)
    expect(draw.result).toBe('1/2-1/2')
    expect(draw.reason).toBe('agreement')
  })

  it('lets you claim the win after the opponent has been gone for a minute', () => {
    const g = matched('unlimited')
    expect(g.clock).toBeUndefined()
    move(g, 'w', 'e2e4', 0, 0)
    move(g, 'b', 'e7e5', 1, 0)
    setConnected(g, 'b', false, 1000)
    expect(claim(g, 'w', 1000 + AWAY_MS - 1)).toContain('not been away long enough')
    expect(claim(g, 'w', 1000 + AWAY_MS)).toBeUndefined()
    expect(g.result).toBe('1-0')
    expect(g.reason).toBe('abandoned')
  })

  it('makes private rooms that a friend joins', () => {
    const room = newGame({ id: 'ABC234', time: '10+5', helpers: false, black: player('host', 1300), now: 0, private: true })
    expect(view(room, 'b', 0).waiting).toBe(true)
    expect(move(room, 'b', 'e7e5', 0, 0)).toBe('Waiting for your opponent to join.')
    const seat = join(room, 1250, 5000)
    expect(typeof seat).toBe('object')
    expect(seat).toMatchObject({ color: 'w' })
    expect(join(room, 1200, 6000)).toBe('This room is full.')
    const state = view(room, 'w', 6000)
    expect(state.waiting).toBeUndefined()
    expect(state.black.rating).toBe(1300)
    expect(state.helpers).toBe(false)
    expect(isRoomCode('ABC234')).toBe(true)
    expect(isRoomCode('ABC10O')).toBe(false)
  })
})

describe('matchmaking', () => {
  const seeker = (id: string, rating: number, extra: Partial<Seeker> = {}): Seeker => ({ id, rating, time: '10+5', helpers: true, since: 0, ...extra })

  it('pairs players close in rating with the same time control and helper setting', () => {
    expect(findPair([seeker('a', 1000), seeker('b', 1080)], 0)?.map((s) => s.id)).toEqual(['a', 'b'])
    expect(findPair([seeker('a', 1000), seeker('b', 1300)], 0)).toBeUndefined()
    expect(findPair([seeker('a', 1000), seeker('b', 1050, { time: '3+2' })], 0)).toBeUndefined()
    expect(findPair([seeker('a', 1000), seeker('b', 1050, { helpers: false })], 0)).toBeUndefined()
    // The closest fitting player is chosen.
    expect(findPair([seeker('a', 1000), seeker('b', 1090), seeker('c', 1010)], 0)?.[1].id).toBe('c')
  })

  it('widens the search the longer people wait', () => {
    expect(windowOf(seeker('a', 1000), 0)).toBe(100)
    expect(windowOf(seeker('a', 1000), 20_000)).toBe(200)
    expect(windowOf(seeker('a', 1000), 600_000)).toBe(400)
    expect(findPair([seeker('a', 1000), seeker('b', 1300)], 40_000)).toBeDefined()
  })
})

describe('online chat', () => {
  it('allows only quick messages in random matches', () => {
    expect(cleanChat('Good game!', false)).toBe('Good game!')
    expect(cleanChat('hello there', false)).toBeUndefined()
    expect(cleanChat(42, true)).toBeUndefined()
  })

  it('cleans typed messages in private rooms', () => {
    expect(cleanChat('  nice   move\n\tthere ', true)).toBe('nice move there')
    expect(cleanChat('', true)).toBeUndefined()
    expect(cleanChat('x'.repeat(CHAT_MAX + 1), true)).toBeUndefined()
    expect(cleanChat('what the fuck', true)).toBe('what the f***')
    expect(cleanChat('Shitty move, bastard', true)).toBe('S***** move, b******')
    expect(cleanChat('see https://example.com/x and www.example.org', true)).toBe('see [link removed] and [link removed]')
    expect(cleanChat('go to evil.com now', true)).toBe('go to [link removed] now')
    expect(cleanChat('kill yourself', true)).toBe('*************')
    // Chess words are left alone.
    expect(cleanChat('Bishop takes on f7, check! Classic assault on the king.', true)).toBe('Bishop takes on f7, check! Classic assault on the king.')
  })

  it('tells each player whether typing is allowed', () => {
    expect(view(matched(), 'w', 0).chat).toBe('quick')
    const room = newGame({ id: 'ABCDEF', time: '5+3', helpers: true, white: player('w'), now: 0, private: true })
    expect(view(room, 'w', 0).chat).toBe('free')
  })
})
