import { Chess, DEFAULT_POSITION } from 'chess.js'
import { getToken } from '../explorer/auth'

export interface ImportedGame {
  white: string
  black: string
  result: string
  date: string
  moves: string[]
}

/** Reads the first game in a PGN. */
export function parsePgn(pgn: string): ImportedGame {
  const first = pgn.trim().split(/\n\s*(?=\[Event )/)[0]
  const game = new Chess()
  try {
    game.loadPgn(first)
  } catch {
    throw new Error('That does not look like a valid game record (PGN).')
  }
  const headers = game.getHeaders()
  if (headers.FEN && headers.FEN !== DEFAULT_POSITION) {
    throw new Error('Only games from the normal starting position can be analysed.')
  }
  const moves = game.history()
  if (!moves.length) throw new Error('No moves were found in that game record.')
  return {
    white: headers.White ?? 'White',
    black: headers.Black ?? 'Black',
    result: headers.Result ?? '*',
    date: (headers.UTCDate ?? headers.Date ?? '').replace(/\./g, '-'),
    moves,
  }
}

const readable = (pgns: string[]): ImportedGame[] =>
  pgns.flatMap((pgn) => {
    try {
      // Skip anything still being played.
      const game = parsePgn(pgn)
      return game.result === '*' ? [] : [game]
    } catch {
      return []
    }
  })

async function get(url: string, site: string, headers: Record<string, string> = {}): Promise<Response> {
  if (navigator.onLine === false) throw new Error(`You are offline. Loading games from ${site} needs the internet.`)
  let response: Response
  try {
    response = await fetch(url, { headers })
  } catch {
    throw new Error(`Could not reach ${site}. Check your connection.`)
  }
  if (response.status === 404) throw new Error(`${site} has no player with that username.`)
  if (response.status === 429) throw new Error(`${site} is busy. Wait a minute, then try again.`)
  if (!response.ok) throw new Error(`${site} could not answer (error ${response.status}).`)
  return response
}

function checkName(username: string): string {
  const name = username.trim()
  if (!/^[A-Za-z0-9_-]{2,30}$/.test(name)) throw new Error('Enter a username (letters, numbers, - and _).')
  return name
}

export async function lichessGames(username: string, max = 15): Promise<ImportedGame[]> {
  const params = new URLSearchParams({
    max: String(max),
    pgnInJson: 'true',
    finished: 'true',
    ongoing: 'false',
    perfType: 'ultraBullet,bullet,blitz,rapid,classical,correspondence',
  })
  const url = `https://lichess.org/api/games/user/${checkName(username)}?${params}`
  const token = getToken()
  const headers: Record<string, string> = { Accept: 'application/x-ndjson' }
  if (token) headers.Authorization = `Bearer ${token}`
  let response: Response
  try {
    response = await get(url, 'Lichess', headers)
  } catch (error) {
    if (token) throw error
    throw new Error(`${(error as Error).message} If the username is right, sign in with Lichess and try again.`)
  }
  const lines = (await response.text()).split('\n').filter(Boolean)
  return readable(lines.map((line) => JSON.parse(line).pgn))
}

export async function chessComGames(username: string, max = 15): Promise<ImportedGame[]> {
  const name = checkName(username).toLowerCase()
  const { archives } = await (await get(`https://api.chess.com/pub/player/${name}/games/archives`, 'Chess.com')).json()
  const games: ImportedGame[] = []
  // Archives are one per month, oldest first. Look back three months at most.
  for (const url of (archives as string[]).slice(-3).reverse()) {
    const month = await (await get(url, 'Chess.com')).json()
    const standard = (month.games as { rules: string; pgn?: string }[])
      .filter((g) => g.rules === 'chess' && g.pgn)
      .reverse()
    games.push(...readable(standard.map((g) => g.pgn!)))
    if (games.length >= max) break
  }
  return games.slice(0, max)
}
