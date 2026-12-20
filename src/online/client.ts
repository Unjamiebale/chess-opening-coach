// Talks to the online game server: matchmaking, private rooms and live games.
import type { ChatMessage, GameIn, GameOut, GameState, LobbyIn, LobbyOut, RoomInfo, Seat, TimeControl } from './protocol'

/** The server, set after deploying server/ (see server/README.md). Empty means online play is off. */
export const ONLINE_SERVER = 'https://chess-coach-online.unjamiebale.workers.dev'

/** A local test server can be set in this browser only, for development. */
export const serverUrl = (): string => (localStorage.getItem('coach.online.server') || ONLINE_SERVER).replace(/\/$/, '')

const socketUrl = (path: string) => serverUrl().replace(/^http/, 'ws') + path

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(serverUrl() + path, init)
  } catch {
    throw new Error('Could not reach the online server. Check your internet connection.')
  }
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error ?? 'The online server had a problem.')
  return body as T
}

const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export const createRoom = (time: TimeControl, helpers: boolean, rating: number) => call<Seat>('/room', post({ time, helpers, rating }))
export const roomInfo = (code: string) => call<RoomInfo>(`/room/${code}`)
export const joinRoom = (code: string, rating: number) => call<Seat>(`/room/${code}/join`, post({ rating }))

/** Looks for an opponent. Call cancel() to stop. */
export function seek(
  wanted: { rating: number; time: TimeControl; helpers: boolean },
  on: { waiting: (window: number, players: number) => void; matched: (seat: Seat, opponent: number) => void; failed: (message: string) => void },
): { cancel: () => void } {
  const ws = new WebSocket(socketUrl('/lobby'))
  let done = false
  ws.onopen = () => ws.send(JSON.stringify({ t: 'seek', ...wanted } satisfies LobbyIn))
  ws.onmessage = (event) => {
    const message = JSON.parse(String(event.data)) as LobbyOut
    if (message.t === 'waiting') on.waiting(message.window, message.players)
    else if (message.t === 'matched') {
      done = true
      ws.close()
      on.matched({ game: message.game, token: message.token, color: message.color }, message.opponent)
    } else if (message.t === 'error') on.failed(message.message)
  }
  ws.onerror = () => {
    if (!done) on.failed('Could not reach the online server. Check your internet connection.')
  }
  return {
    cancel: () => {
      done = true
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'cancel' } satisfies LobbyIn))
      ws.close()
    },
  }
}

/** A live game. It reconnects by itself if the connection drops, until the game is over or closed. */
export function connectGame(
  seat: Seat,
  on: { state: (state: GameState) => void; chat: (message: ChatMessage) => void; error: (message: string, about?: 'chat') => void; connection: (connected: boolean) => void },
): { send: (message: GameIn) => void; close: () => void } {
  let ws: WebSocket | undefined
  let closed = false
  let over = false
  let retry = 0

  function open(): void {
    ws = new WebSocket(socketUrl(`/game/${seat.game}?token=${encodeURIComponent(seat.token)}`))
    ws.onopen = () => {
      retry = 0
      on.connection(true)
    }
    ws.onmessage = (event) => {
      const message = JSON.parse(String(event.data)) as GameOut
      if (message.t === 'state') {
        over = !!message.result
        on.state(message)
      } else if (message.t === 'chat') on.chat(message)
      else on.error(message.message, message.about)
    }
    ws.onclose = () => {
      on.connection(false)
      if (closed || over) return
      retry++
      setTimeout(() => !closed && open(), Math.min(10_000, 1000 * retry))
    }
  }
  open()
  return {
    send: (message) => {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message))
      else on.error('Not connected. Reconnecting…')
    },
    close: () => {
      closed = true
      ws?.close()
    },
  }
}
