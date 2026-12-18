import { Chess } from 'chess.js'

export interface TacticsData {
  source: string
  themes: string[]
  /** [id, fen, moves (UCI, the first is the opponent's), rating, theme indexes] */
  puzzles: [string, string, string, number, number[]][]
}

export interface Tactic {
  id: string
  fen: string
  /** The opponent's move first, then the solution, alternating. */
  moves: string[]
  rating: number
  themes: string[]
}

export const THEME_NAMES: Record<string, string> = {
  mateIn1: 'Mate in 1',
  mateIn2: 'Mate in 2',
  backRankMate: 'Back-rank mates',
  fork: 'Forks',
  pin: 'Pins',
  skewer: 'Skewers',
  discoveredAttack: 'Discovered attacks',
  hangingPiece: 'Free pieces',
  trappedPiece: 'Trapped pieces',
  deflection: 'Deflection',
  defensiveMove: 'Defending',
  endgame: 'Endgames',
  opening: 'Opening tricks',
}

export const toTactics = (data: TacticsData): Tactic[] =>
  data.puzzles.map(([id, fen, moves, rating, themes]) => ({ id, fen, moves: moves.split(' '), rating, themes: themes.map((i) => data.themes[i]) }))

/** A puzzle on `theme` close to `rating`, preferring ones you haven't seen recently. */
export function pickTactic(all: Tactic[], theme: string, rating: number, seen: string[], random = Math.random): Tactic | undefined {
  const onTheme = all.filter((t) => t.themes.includes(theme))
  const fresh = onTheme.filter((t) => !seen.includes(t.id))
  const pool = fresh.length ? fresh : onTheme
  for (const width of [150, 300, 600, 3000]) {
    const near = pool.filter((t) => Math.abs(t.rating - rating) <= width)
    if (near.length) return near[Math.floor(random() * near.length)]
  }
  return undefined
}

/** Whether a move solves the step: the expected move, or any move that mates. */
export function solves(fen: string, expected: string, played: string): boolean {
  if (played === expected) return true
  const game = new Chess(fen)
  try {
    game.move({ from: played.slice(0, 2), to: played.slice(2, 4), promotion: played[4] })
  } catch {
    return false
  }
  return game.isCheckmate()
}
