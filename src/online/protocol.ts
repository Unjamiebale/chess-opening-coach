// The messages between the site and the online game server (server/). Shared by both sides.

/** Minutes + increment in seconds, or no clock. */
export const TIME_CONTROLS = ['3+2', '5+3', '10+5', '15+10', 'unlimited'] as const
export type TimeControl = (typeof TIME_CONTROLS)[number]

export const isTimeControl = (value: unknown): value is TimeControl => TIME_CONTROLS.includes(value as TimeControl)

/** Milliseconds on each clock at the start, and added after each move. */
export function clockOf(time: TimeControl): { initial: number; increment: number } | undefined {
  if (time === 'unlimited') return undefined
  const [minutes, seconds] = time.split('+').map(Number)
  return { initial: minutes * 60_000, increment: seconds * 1000 }
}

/** How many “Ask PT” hints each player gets in a game with helpers on. */
export const HINTS_PER_GAME = 3
/** The helper plays this far below your own rating. */
export const HELPER_BELOW = 300
/** How long a player may be disconnected before the opponent can claim the win. */
export const AWAY_MS = 60_000
/** How long each side has to make its first move before the game is called off. */
export const FIRST_MOVE_MS = 60_000

/** Room codes avoid letters and digits that look alike (0/O, 1/I/L). */
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 6
export const isRoomCode = (value: string) => new RegExp(`^[${CODE_LETTERS}]{${CODE_LENGTH}}$`).test(value)

export type Color = 'w' | 'b'
export type Result = '1-0' | '0-1' | '1/2-1/2' | 'aborted'
export type Reason = 'checkmate' | 'resign' | 'timeout' | 'stalemate' | 'repetition' | 'insufficient' | 'fifty-moves'
  | 'agreement' | 'abandoned' | 'no-first-move'

// ---- Lobby (matchmaking) ----

export type LobbyIn =
  | { t: 'seek'; rating: number; time: TimeControl; helpers: boolean }
  | { t: 'cancel' }

export type LobbyOut =
  | { t: 'waiting'; window: number; players: number }
  | { t: 'matched'; game: string; token: string; color: Color; opponent: number }
  | { t: 'error'; message: string }

// ---- Private rooms (HTTP) ----

export interface RoomInfo { code: string; time: TimeControl; helpers: boolean; host: number; open: boolean }
export interface Seat { game: string; token: string; color: Color }

// ---- A game ----

export type GameIn =
  | { t: 'move'; uci: string; ply: number }
  | { t: 'resign' }
  | { t: 'draw' }
  | { t: 'claim' }

export interface PlayerView { rating: number; connected: boolean; joined: boolean }

export interface GameState {
  t: 'state'
  /** Server time when this state was sent, to line up the clocks. */
  now: number
  you: Color
  time: TimeControl
  helpers: boolean
  moves: string[]
  white: PlayerView
  black: PlayerView
  /** Milliseconds left on each clock when `since` was set; `running` is the side whose clock is ticking. */
  clock?: { w: number; b: number; running?: Color; since: number }
  drawOffer?: Color
  /** The time from which the side away may be claimed against. */
  awaySince?: { w?: number; b?: number }
  result?: Result
  reason?: Reason
  /** Waiting for a friend to join a private room. */
  waiting?: boolean
}

export type GameOut = GameState | { t: 'error'; message: string }
