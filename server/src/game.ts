// One online game: the rules, the clocks and the result. Pure functions, so they can be tested
// without Cloudflare; the Durable Object in index.ts stores the record and passes in the time.
import { Chess } from 'chess.js'
import { AWAY_MS, clockOf, FIRST_MOVE_MS, type Color, type GameState, type Reason, type Result, type TimeControl } from '../../src/online/protocol'

export interface Player {
  token: string
  rating: number
  connected: boolean
  awaySince?: number
}

export interface GameRecord {
  id: string
  time: TimeControl
  helpers: boolean
  white?: Player
  black?: Player
  moves: string[]
  clock?: { w: number; b: number; running?: Color; since: number }
  /** The side to move must make its first move by then, or the game is called off. */
  firstMoveBy?: number
  drawOffer?: Color
  result?: Result
  reason?: Reason
  private?: boolean
}

const other = (color: Color): Color => (color === 'w' ? 'b' : 'w')
const seat = (record: GameRecord, color: Color) => (color === 'w' ? record.white : record.black)

export function randomToken(length = 24): string {
  const letters = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  return [...bytes].map((b) => letters[b % letters.length]).join('')
}

/** A new game. Pass both players for a matched game, or only the host for a private room. */
export function newGame(args: { id: string; time: TimeControl; helpers: boolean; white?: Player; black?: Player; now: number; private?: boolean }): GameRecord {
  const record: GameRecord = { id: args.id, time: args.time, helpers: args.helpers, white: args.white, black: args.black, moves: [], private: args.private }
  if (record.white && record.black) start(record, args.now)
  return record
}

function start(record: GameRecord, now: number): void {
  const clock = clockOf(record.time)
  if (clock) record.clock = { w: clock.initial, b: clock.initial, since: now }
  record.firstMoveBy = now + FIRST_MOVE_MS
}

export function seatOf(record: GameRecord, token: string): Color | undefined {
  if (record.white?.token === token) return 'w'
  if (record.black?.token === token) return 'b'
  return undefined
}

/** A friend takes the empty seat in a private room. */
export function join(record: GameRecord, rating: number, now: number): { token: string; color: Color } | string {
  if (record.result) return 'This game is over.'
  const color: Color | undefined = !record.white ? 'w' : !record.black ? 'b' : undefined
  if (!color) return 'This room is full.'
  const player: Player = { token: randomToken(), rating, connected: false }
  if (color === 'w') record.white = player
  else record.black = player
  start(record, now)
  return { token: player.token, color }
}

export function setConnected(record: GameRecord, color: Color, connected: boolean, now: number): void {
  const player = seat(record, color)
  if (!player) return
  player.connected = connected
  player.awaySince = connected ? undefined : now
}

function finish(record: GameRecord, result: Result, reason: Reason): void {
  record.result = result
  record.reason = reason
  if (record.clock) record.clock.running = undefined
  record.firstMoveBy = undefined
  record.drawOffer = undefined
}

const win = (color: Color): Result => (color === 'w' ? '1-0' : '0-1')

function replay(moves: string[]): Chess {
  const game = new Chess()
  for (const san of moves) game.move(san)
  return game
}

/** Can this side still mate? Without enough material, running out of time is only a draw. */
function canMate(game: Chess, color: Color): boolean {
  const pieces = game.board().flat().filter((p) => p && p.color === color).map((p) => p!.type)
  const others = pieces.filter((p) => p !== 'k')
  return !(others.length === 0 || (others.length === 1 && (others[0] === 'n' || others[0] === 'b')))
}

/** Settles the clocks and deadlines up to `now`. Returns true if the game ended. */
export function tick(record: GameRecord, now: number): boolean {
  if (record.result) return false
  if (record.firstMoveBy !== undefined && now >= record.firstMoveBy) {
    finish(record, 'aborted', 'no-first-move')
    return true
  }
  const clock = record.clock
  if (clock?.running && clock[clock.running] - (now - clock.since) <= 0) {
    const loser = clock.running
    clock[loser] = 0
    clock.since = now
    finish(record, canMate(replay(record.moves), other(loser)) ? win(other(loser)) : '1/2-1/2', 'timeout')
    return true
  }
  return false
}

/** When the server must next wake up to check a clock or deadline. */
export function nextDeadline(record: GameRecord): number | undefined {
  if (record.result) return undefined
  const times: number[] = []
  if (record.firstMoveBy !== undefined) times.push(record.firstMoveBy)
  const clock = record.clock
  if (clock?.running) times.push(clock.since + clock[clock.running])
  return times.length ? Math.min(...times) : undefined
}

/** Plays a move for `color`. Returns an error message, or undefined if it was played. */
export function move(record: GameRecord, color: Color, uci: string, ply: number, now: number): string | undefined {
  if (tick(record, now)) return 'The game is over.'
  if (record.result) return 'The game is over.'
  if (!record.white || !record.black) return 'Waiting for your opponent to join.'
  if (ply !== record.moves.length) return 'That move is out of date.'
  const game = replay(record.moves)
  if (game.turn() !== color) return 'It is not your turn.'
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return 'That is not a move.'
  let san: string
  try {
    san = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
  } catch {
    return 'That move is not legal.'
  }
  record.moves.push(san)
  record.drawOffer = undefined

  const clock = record.clock
  if (clock) {
    if (clock.running === color) clock[color] = clock[color] - (now - clock.since) + (clockOf(record.time)?.increment ?? 0)
    // Clocks start once both sides have made their first move.
    clock.running = record.moves.length >= 2 ? other(color) : undefined
    clock.since = now
  }
  record.firstMoveBy = record.moves.length === 1 ? now + FIRST_MOVE_MS : undefined

  if (game.isCheckmate()) finish(record, win(color), 'checkmate')
  else if (game.isStalemate()) finish(record, '1/2-1/2', 'stalemate')
  else if (game.isInsufficientMaterial()) finish(record, '1/2-1/2', 'insufficient')
  else if (game.isThreefoldRepetition()) finish(record, '1/2-1/2', 'repetition')
  else if (game.isDrawByFiftyMoves()) finish(record, '1/2-1/2', 'fifty-moves')
  return undefined
}

export function resign(record: GameRecord, color: Color, now: number): void {
  if (tick(record, now) || record.result) return
  if (record.moves.length < 2) finish(record, 'aborted', 'resign')
  else finish(record, win(other(color)), 'resign')
}

/** Offers a draw, or accepts the opponent’s offer. */
export function offerDraw(record: GameRecord, color: Color, now: number): void {
  if (tick(record, now) || record.result || !record.white || !record.black) return
  if (record.drawOffer === other(color)) finish(record, '1/2-1/2', 'agreement')
  else record.drawOffer = color
}

/** Claims the win when the opponent has been gone too long. Returns an error message if not allowed yet. */
export function claim(record: GameRecord, color: Color, now: number): string | undefined {
  if (tick(record, now) || record.result) return 'The game is over.'
  const away = seat(record, other(color))
  if (!away || away.connected || away.awaySince === undefined || now - away.awaySince < AWAY_MS) return 'Your opponent has not been away long enough.'
  finish(record, record.moves.length < 2 ? 'aborted' : win(color), 'abandoned')
  return undefined
}

export function view(record: GameRecord, color: Color, now: number): GameState {
  const player = (p?: Player) => ({ rating: p?.rating ?? 0, connected: !!p?.connected, joined: !!p })
  const awaySince: GameState['awaySince'] = {}
  if (record.white?.awaySince !== undefined) awaySince.w = record.white.awaySince
  if (record.black?.awaySince !== undefined) awaySince.b = record.black.awaySince
  return {
    t: 'state',
    now,
    you: color,
    time: record.time,
    helpers: record.helpers,
    moves: record.moves,
    white: player(record.white),
    black: player(record.black),
    clock: record.clock && { ...record.clock },
    drawOffer: record.drawOffer,
    awaySince,
    result: record.result,
    reason: record.reason,
    waiting: !record.white || !record.black ? true : undefined,
    chat: record.private ? 'free' : 'quick',
  }
}
