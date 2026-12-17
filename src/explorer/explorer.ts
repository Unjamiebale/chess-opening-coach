import { forgetToken, getToken } from './auth'

export const LEVELS = [
  { id: 'all', label: 'All levels', ratings: '0,1000,1200,1400,1600,1800,2000,2200,2500' },
  { id: 'beginner', label: 'Beginner (under 1400)', ratings: '0,1000,1200' },
  { id: 'intermediate', label: 'Intermediate (1400–1800)', ratings: '1400,1600' },
  { id: 'advanced', label: 'Advanced (1800–2200)', ratings: '1800,2000' },
  { id: 'expert', label: 'Expert (2200+)', ratings: '2200,2500' },
  { id: 'masters', label: 'Masters', ratings: '' },
] as const

export type LevelId = (typeof LEVELS)[number]['id']

export interface MoveStats {
  san: string
  white: number
  draws: number
  black: number
}

export interface RankedMove {
  san: string
  games: number
  /** Share of games from this position that chose the move, 0 to 1. */
  share: number
  /** Points scored by the side making the move: a win is 1, a draw half. */
  score: number
  best: boolean
}

/** Ranks replies for the side to move. Rare moves are never called best. */
export function rankMoves(moves: MoveStats[], side: 'w' | 'b'): RankedMove[] {
  const total = moves.reduce((sum, m) => sum + m.white + m.draws + m.black, 0)
  const ranked = moves
    .map((m) => {
      const games = m.white + m.draws + m.black
      const wins = side === 'w' ? m.white : m.black
      return { san: m.san, games, share: total ? games / total : 0, score: games ? (wins + m.draws / 2) / games : 0, best: false }
    })
    .filter((m) => m.games > 0)
    .sort((a, b) => b.games - a.games)
  const reliable = ranked.filter((m) => m.games >= 30 && m.share >= 0.05)
  if (reliable.length) reliable.reduce((a, b) => (b.score > a.score ? b : a)).best = true
  return ranked
}

export class ExplorerError extends Error {
  constructor(public readonly kind: 'signin' | 'busy' | 'offline', message: string) {
    super(message)
  }
}

const cache = new Map<string, MoveStats[]>()

export async function fetchStats(fen: string, level: LevelId): Promise<MoveStats[]> {
  const params = new URLSearchParams({ fen, moves: '12', topGames: '0' })
  let database = 'masters'
  if (level !== 'masters') {
    database = 'lichess'
    params.set('ratings', LEVELS.find((l) => l.id === level)!.ratings)
    params.set('speeds', 'blitz,rapid,classical')
    params.set('recentGames', '0')
  }
  const url = `https://explorer.lichess.org/${database}?${params}`
  const cached = cache.get(url)
  if (cached) return cached

  if (navigator.onLine === false) throw new ExplorerError('offline', 'You are offline, so there are no statistics.')
  const token = getToken()
  let response: Response
  try {
    response = await fetch(url, token ? { headers: { Authorization: `Bearer ${token}` } } : {})
  } catch {
    throw new ExplorerError('offline', 'Could not reach Lichess. Check your connection.')
  }
  if (response.status === 401) {
    forgetToken()
    throw new ExplorerError('signin', 'Sign in with Lichess to see statistics for this level.')
  }
  if (response.status === 429) throw new ExplorerError('busy', 'Lichess is busy. Wait a minute, then try again.')
  if (!response.ok) throw new ExplorerError('offline', `Lichess could not answer (error ${response.status}).`)

  const { moves } = (await response.json()) as { moves: MoveStats[] }
  cache.set(url, moves)
  return moves
}
