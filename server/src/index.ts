// The online game server for Chess Opening Coach, for Cloudflare Workers.
// It pairs players (Lobby), runs each game and private room (Game), and checks every move.
// It stores no names or accounts: players are known only by a random seat token.
import { DurableObject } from 'cloudflare:workers'
import {
  CHAT_BURST, CHAT_WINDOW_MS, cleanChat, CODE_LENGTH, CODE_LETTERS, isRoomCode, isTimeControl, type Color, type GameIn, type LobbyIn, type LobbyOut, type RoomInfo, type Seat, type TimeControl,
} from '../../src/online/protocol'
import { claim, join, move, newGame, nextDeadline, offerDraw, randomToken, resign, seatOf, setConnected, tick, view, type GameRecord } from './game'
import { findPair, windowOf, type Seeker } from './match'

export interface Env {
  LOBBY: DurableObjectNamespace<Lobby>
  GAME: DurableObjectNamespace<Game>
  /** Comma-separated list of sites allowed to connect, such as https://unjamiebale.github.io. */
  ALLOWED_ORIGINS: string
}

const DAY = 86_400_000
const rating = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.round(Math.max(100, Math.min(3000, value))) : 1000)
const json = (body: unknown, headers: HeadersInit, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } })

function roomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH))
  return [...bytes].map((b) => CODE_LETTERS[b % CODE_LETTERS.length]).join('')
}

async function body(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text()
  if (text.length > 1000) return {}
  try {
    const value = JSON.parse(text)
    return value && typeof value === 'object' ? value : {}
  } catch {
    return {}
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin') ?? ''
    const allowed = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).includes(origin)
    const cors: Record<string, string> = allowed
      ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' }
      : {}
    if (url.pathname === '/') return new Response('Chess Opening Coach online server', { headers: cors })
    if (!allowed) return new Response('This site may not use the server.', { status: 403 })
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors })

    if (url.pathname === '/lobby') return env.LOBBY.get(env.LOBBY.idFromName('lobby')).fetch(request)

    const game = url.pathname.match(/^\/game\/([A-Za-z0-9]{6,32})$/)
    if (game) return env.GAME.get(env.GAME.idFromName(game[1])).fetch(request)

    if (url.pathname === '/room' && request.method === 'POST') {
      const input = await body(request)
      const time = isTimeControl(input.time) ? input.time : '10+5'
      for (let i = 0; i < 5; i++) {
        const code = roomCode()
        const seat = await env.GAME.get(env.GAME.idFromName(code)).createRoom(code, time, input.helpers === true, rating(input.rating))
        if (seat) return json(seat, cors)
      }
      return json({ error: 'Could not make a room. Try again.' }, cors, 500)
    }

    const room = url.pathname.match(/^\/room\/([A-Z0-9]+)(\/join)?$/)
    if (room && isRoomCode(room[1])) {
      const stub = env.GAME.get(env.GAME.idFromName(room[1]))
      if (room[2] && request.method === 'POST') {
        const seat = await stub.joinRoom(rating((await body(request)).rating))
        return typeof seat === 'string' ? json({ error: seat }, cors, 409) : json(seat, cors)
      }
      const info = await stub.info()
      return info ? json(info, cors) : json({ error: 'There is no room with that code.' }, cors, 404)
    }
    return new Response('Not found', { status: 404, headers: cors })
  },
}

/** Matchmaking. Each waiting player is one WebSocket; their search is kept in its attachment. */
export class Lobby extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 })
    const pair = new WebSocketPair()
    this.ctx.acceptWebSocket(pair[1])
    return new Response(null, { status: 101, webSocket: pair[0] })
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string' || message.length > 500) return
    let input: LobbyIn
    try {
      input = JSON.parse(message)
    } catch {
      return
    }
    if (input.t === 'seek' && isTimeControl(input.time)) {
      const seek: Seeker = { id: randomToken(12), rating: rating(input.rating), time: input.time, helpers: input.helpers === true, since: Date.now() }
      ws.serializeAttachment(seek)
      await this.pairUp()
    } else if (input.t === 'cancel') {
      ws.serializeAttachment(null)
    }
  }

  async alarm(): Promise<void> {
    await this.pairUp()
  }

  private async pairUp(): Promise<void> {
    const now = Date.now()
    const waiting = new Map<string, WebSocket>()
    for (const ws of this.ctx.getWebSockets()) {
      const seek = ws.deserializeAttachment() as Seeker | null
      if (seek) waiting.set(seek.id, ws)
    }
    const seekers = () => [...waiting.keys()].map((id) => waiting.get(id)!.deserializeAttachment() as Seeker)
    let pair = findPair(seekers(), now)
    while (pair) {
      const [a, b] = pair
      const sockets = [waiting.get(a.id)!, waiting.get(b.id)!]
      // Take both off the list before waiting on the game, so nobody is matched twice.
      for (const ws of sockets) ws.serializeAttachment(null)
      waiting.delete(a.id)
      waiting.delete(b.id)
      const id = randomToken(16)
      const [white, black] = Math.random() < 0.5 ? [a, b] : [b, a]
      const tokens = { w: randomToken(), b: randomToken() }
      await this.env.GAME.get(this.env.GAME.idFromName(id)).start(id, a.time, a.helpers,
        { token: tokens.w, rating: white.rating }, { token: tokens.b, rating: black.rating })
      const send = (ws: WebSocket, color: Color, opponent: number) => {
        const out: LobbyOut = { t: 'matched', game: id, token: tokens[color], color, opponent }
        try {
          ws.send(JSON.stringify(out))
        } catch {
          // The player left; the game will be called off when nobody moves.
        }
      }
      send(sockets[white === a ? 0 : 1], 'w', black.rating)
      send(sockets[white === a ? 1 : 0], 'b', white.rating)
      pair = findPair(seekers(), now)
    }
    const left = seekers()
    for (const seek of left) {
      const out: LobbyOut = { t: 'waiting', window: windowOf(seek, now), players: left.length }
      try {
        waiting.get(seek.id)!.send(JSON.stringify(out))
      } catch {
        // Gone.
      }
    }
    if (left.length) await this.ctx.storage.setAlarm(now + 5000)
  }
}

/** One game, matched or a private room. Its WebSockets are tagged with the player's colour. */
export class Game extends DurableObject<Env> {
  private record?: GameRecord

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.record = await ctx.storage.get<GameRecord>('record')
    })
  }

  /** Starts a matched game. */
  async start(id: string, time: TimeControl, helpers: boolean, white: { token: string; rating: number }, black: { token: string; rating: number }): Promise<void> {
    if (this.record) return
    const now = Date.now()
    this.record = newGame({ id, time, helpers, now, white: { ...white, connected: false }, black: { ...black, connected: false } })
    await this.save()
  }

  /** Makes a private room with the host in a random seat. Returns undefined if the code is taken. */
  async createRoom(code: string, time: TimeControl, helpers: boolean, hostRating: number): Promise<Seat | undefined> {
    if (this.record) return undefined
    const host = { token: randomToken(), rating: hostRating, connected: false }
    const color: Color = Math.random() < 0.5 ? 'w' : 'b'
    this.record = newGame({ id: code, time, helpers, now: Date.now(), private: true, ...(color === 'w' ? { white: host } : { black: host }) })
    await this.save()
    return { game: code, token: host.token, color }
  }

  async info(): Promise<RoomInfo | undefined> {
    const r = this.record
    if (!r?.private) return undefined
    return { code: r.id, time: r.time, helpers: r.helpers, host: (r.white ?? r.black)!.rating, open: !r.result && (!r.white || !r.black) }
  }

  async joinRoom(joinerRating: number): Promise<Seat | string> {
    if (!this.record?.private) return 'There is no room with that code.'
    const seat = join(this.record, joinerRating, Date.now())
    if (typeof seat === 'string') return seat
    await this.save()
    this.broadcast()
    return { game: this.record.id, ...seat }
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 })
    const token = new URL(request.url).searchParams.get('token') ?? ''
    const color = this.record ? seatOf(this.record, token) : undefined
    if (!this.record || !color) return new Response('Not a player in this game', { status: 403 })
    const pair = new WebSocketPair()
    this.ctx.acceptWebSocket(pair[1], [color])
    setConnected(this.record, color, true, Date.now())
    await this.save()
    this.broadcast()
    return new Response(null, { status: 101, webSocket: pair[0] })
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const record = this.record
    if (!record || typeof message !== 'string' || message.length > 300) return
    const color = this.ctx.getTags(ws)[0] as Color
    let input: GameIn
    try {
      input = JSON.parse(message)
    } catch {
      return
    }
    const now = Date.now()
    if (input.t === 'chat') return this.chat(ws, color, input.text, now)
    let error: string | undefined
    if (input.t === 'move' && typeof input.uci === 'string' && typeof input.ply === 'number') error = move(record, color, input.uci, input.ply, now)
    else if (input.t === 'resign') resign(record, color, now)
    else if (input.t === 'draw') offerDraw(record, color, now)
    else if (input.t === 'claim') error = claim(record, color, now)
    if (error) ws.send(JSON.stringify({ t: 'error', message: error }))
    await this.save()
    this.broadcast()
  }

  /** When each player last chatted, kept only in memory, to stop flooding. */
  private chatTimes: Record<Color, number[]> = { w: [], b: [] }

  /** Passes a chat message on to both players. Chat is never stored. */
  private chat(ws: WebSocket, color: Color, text: unknown, now: number): void {
    const record = this.record!
    if (!record.white || !record.black) return
    const clean = cleanChat(text, !!record.private)
    if (!clean) return void ws.send(JSON.stringify({ t: 'error', message: record.private ? 'That message can’t be sent.' : 'Only quick messages can be sent in random matches.', about: 'chat' }))
    const recent = this.chatTimes[color].filter((t) => now - t < CHAT_WINDOW_MS)
    if (recent.length >= CHAT_BURST) return void ws.send(JSON.stringify({ t: 'error', message: 'Slow down: too many messages.', about: 'chat' }))
    this.chatTimes[color] = [...recent, now]
    const out = JSON.stringify({ t: 'chat', from: color, text: clean })
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(out)
      } catch {
        // Closed.
      }
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.left(ws)
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.left(ws)
  }

  private async left(ws: WebSocket): Promise<void> {
    if (!this.record) return
    const color = this.ctx.getTags(ws)[0] as Color
    const stillHere = this.ctx.getWebSockets(color).some((other) => other !== ws && other.readyState === WebSocket.OPEN)
    if (!stillHere) {
      setConnected(this.record, color, false, Date.now())
      await this.save()
      this.broadcast()
    }
  }

  async alarm(): Promise<void> {
    const record = this.record
    if (!record) return
    const now = Date.now()
    if (tick(record, now)) {
      await this.save()
      this.broadcast()
      return
    }
    // Finished games and rooms nobody joined are cleared away after a day.
    if ((record.result || !record.white || !record.black) && nextDeadline(record) === undefined) {
      await this.ctx.storage.deleteAll()
      this.record = undefined
      return
    }
    await this.save()
  }

  private async save(): Promise<void> {
    if (!this.record) return
    await this.ctx.storage.put('record', this.record)
    await this.ctx.storage.setAlarm(nextDeadline(this.record) ?? Date.now() + DAY)
  }

  private broadcast(): void {
    if (!this.record) return
    const now = Date.now()
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(JSON.stringify(view(this.record, this.ctx.getTags(ws)[0] as Color, now)))
      } catch {
        // Closed.
      }
    }
  }
}
