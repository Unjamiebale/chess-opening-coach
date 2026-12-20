import type { Cause, GameReview, Phase } from './review'

/** What the coach remembers about one reviewed game. */
export interface GameSummary {
  key: string
  date: number
  source: 'pt' | 'online' | 'lichess' | 'chess.com'
  color: 'w' | 'b'
  /** 1 win, 0.5 draw, 0 loss, from your side. */
  score: number
  accuracy: number
  opening?: string
  leftBookAt?: number
  causes: Partial<Record<Cause, number>>
  phases: Partial<Record<Phase, number>>
  themes: Record<string, number>
}

export interface Profile {
  /** Your estimated rating; PT plays at this level. */
  rating: number
  puzzleRating: number
  started: boolean
  games: GameSummary[]
  tactics: Record<string, { tried: number; solved: number }>
  seen: string[]
}

const KEY = 'coach.pt'
const MAX_GAMES = 60

export const LEVELS = [
  { label: 'New to chess', rating: 600 },
  { label: 'Beginner', rating: 900 },
  { label: 'Casual player', rating: 1200 },
  { label: 'Club player', rating: 1500 },
  { label: 'Strong club player', rating: 1800 },
  { label: 'Expert', rating: 2100 },
]

export function newProfile(rating = 900): Profile {
  return { rating, puzzleRating: rating, started: false, games: [], tactics: {}, seen: [] }
}

export function loadProfile(): Profile {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (saved && typeof saved.rating === 'number') return { ...newProfile(), ...saved }
  } catch {
    // Start again if the saved data is damaged.
  }
  return newProfile()
}

export function saveProfile(profile: Profile): void {
  localStorage.setItem(KEY, JSON.stringify(profile))
}

/** The rating change after a result against an opponent of `opponent` strength. `margin` scales it for crushing or narrow results. */
export function ratingAfter(rating: number, opponent: number, score: number, games: number, margin = 1): number {
  const expected = 1 / (1 + 10 ** ((opponent - rating) / 400))
  const k = (games < 10 ? 40 : 24) * margin
  return Math.round(Math.max(100, Math.min(3000, rating + k * (score - expected))))
}

export function summarise(review: GameReview, key: string, source: GameSummary['source'], score: number): GameSummary {
  const causes: GameSummary['causes'] = {}
  const phases: GameSummary['phases'] = {}
  for (const m of review.moves) {
    if (m.kind !== 'blunder' && m.kind !== 'mistake') continue
    if (m.cause) causes[m.cause] = (causes[m.cause] ?? 0) + 1
    phases[m.phase] = (phases[m.phase] ?? 0) + 1
  }
  return {
    key,
    date: Date.now(),
    source,
    color: review.color,
    score,
    accuracy: review.accuracy,
    opening: review.opening,
    leftBookAt: review.leftBook?.ply,
    causes,
    phases,
    themes: review.themes,
  }
}

/** Adds a game, replacing an earlier review of the same game. */
export function addGame(profile: Profile, game: GameSummary): void {
  profile.games = [game, ...profile.games.filter((g) => g.key !== game.key)].slice(0, MAX_GAMES)
}

export interface Advice {
  title: string
  text: string
  /** A tactics theme to practise. */
  theme?: string
  /** An opening to learn, with the side you would play. */
  opening?: { name: string; side: 'w' | 'b' }
}

const HABITS: Record<Exclude<Cause, 'other'>, { title: string; text: (n: number) => string; theme: string }> = {
  'hung-piece': {
    title: 'Keep your pieces protected',
    text: (n) => `You left a piece where it could be taken ${n} time${n === 1 ? '' : 's'}. Before every move, ask: what does my opponent’s last move attack, and is each of my pieces still protected?`,
    theme: 'hangingPiece',
  },
  'allowed-mate': {
    title: 'Watch your king',
    text: (n) => `You missed a checkmate threat against you ${n} time${n === 1 ? '' : 's'}. Look at every check your opponent could give before you move.`,
    theme: 'mateIn2',
  },
  'missed-mate': {
    title: 'Look for checkmate',
    text: (n) => `You missed a checkmate ${n} time${n === 1 ? '' : 's'}. Check every check you can give, every move.`,
    theme: 'mateIn1',
  },
  'missed-fork': {
    title: 'Spot forks',
    text: (n) => `You missed a fork ${n} time${n === 1 ? '' : 's'}. Look for moves where one piece attacks two of your opponent’s pieces.`,
    theme: 'fork',
  },
  'missed-material': {
    title: 'Take free material',
    text: (n) => `You missed a chance to win material ${n} time${n === 1 ? '' : 's'}. Each move, check whether any of your opponent’s pieces are unprotected.`,
    theme: 'hangingPiece',
  },
}

const family = (name: string) => name.split(':')[0]
const colour = (side: 'w' | 'b') => (side === 'w' ? 'White' : 'Black')

/** What to work on next, most important first. Looks at your recent games. */
export function advise(profile: Profile, recent = 12): Advice[] {
  const games = profile.games.slice(0, recent)
  if (!games.length) return []
  const advice: Advice[] = []

  // Habits: the most common kinds of mistake.
  const causes = new Map<Exclude<Cause, 'other'>, number>()
  for (const g of games) {
    for (const [cause, n] of Object.entries(g.causes) as [Cause, number][]) {
      if (cause !== 'other') causes.set(cause, (causes.get(cause) ?? 0) + n)
    }
  }
  const usedThemes = new Set<string>()
  for (const [cause, n] of [...causes].sort((a, b) => b[1] - a[1]).slice(0, 3)) {
    const habit = HABITS[cause]
    if (usedThemes.has(habit.theme)) continue
    usedThemes.add(habit.theme)
    advice.push({ title: habit.title, text: `${habit.text(n)} (In your last ${games.length} game${games.length === 1 ? '' : 's'}.)`, theme: habit.theme })
  }

  // The stage of the game where most mistakes happen.
  const phases = { opening: 0, middlegame: 0, endgame: 0 }
  for (const g of games) for (const [p, n] of Object.entries(g.phases) as [Phase, number][]) phases[p] += n
  const total = phases.opening + phases.middlegame + phases.endgame
  if (total >= 3 && phases.endgame / total >= 0.4) {
    advice.push({ title: 'Practise endgames', text: `${phases.endgame} of your ${total} biggest mistakes came in the endgame. Endgame puzzles teach the key techniques.`, theme: 'endgame' })
  } else if (total >= 3 && phases.opening / total >= 0.4) {
    advice.push({ title: 'Safer openings', text: `${phases.opening} of your ${total} biggest mistakes came in the first 10 moves. Learning your openings’ main lines will help.`, theme: 'opening' })
  }

  // Openings: where results are poor, or you leave theory early.
  const byOpening = new Map<string, { side: 'w' | 'b'; games: number; points: number; early: number }>()
  for (const g of games) {
    if (!g.opening) continue
    const name = `${family(g.opening)}|${g.color}`
    const entry = byOpening.get(name) ?? { side: g.color, games: 0, points: 0, early: 0 }
    entry.games++
    entry.points += g.score
    if (g.leftBookAt !== undefined && g.leftBookAt < 10) entry.early++
    byOpening.set(name, entry)
  }
  const openings = [...byOpening].sort((a, b) => b[1].games - a[1].games)
  for (const [name, e] of openings) {
    const opening = name.split('|')[0]
    if (e.games >= 2 && e.points / e.games < 0.5) {
      advice.push({
        title: `Improve your ${opening}`,
        text: `As ${colour(e.side)} in the ${opening} you scored ${e.points} out of ${e.games}. Study its main line and ideas.`,
        opening: { name: opening, side: e.side },
      })
    } else if (e.early >= 2) {
      advice.push({
        title: `Learn more ${opening} theory`,
        text: `In ${e.early} games of the ${opening} as ${colour(e.side)} you left the known moves within the first 5 moves. Learning a few more moves will give you a better start.`,
        opening: { name: opening, side: e.side },
      })
    }
  }
  if (!advice.some((a) => a.opening) && openings.length) {
    const [name, e] = openings[0]
    advice.push({
      title: 'Your most played opening',
      text: `You played the ${name.split('|')[0]} as ${colour(e.side)} most often. Opening puzzles on it will help you remember the moves.`,
      opening: { name: name.split('|')[0], side: e.side },
    })
  }
  return advice
}

/** A short summary line of recent results. */
export function record(profile: Profile): string {
  const games = profile.games.slice(0, 12)
  if (!games.length) return 'No games yet.'
  const wins = games.filter((g) => g.score === 1).length
  const draws = games.filter((g) => g.score === 0.5).length
  const accuracy = Math.round(games.reduce((s, g) => s + g.accuracy, 0) / games.length)
  return `Last ${games.length} game${games.length === 1 ? '' : 's'}: ${wins} won, ${draws} drawn, ${games.length - wins - draws} lost. Average accuracy ${accuracy}%.`
}

export interface Margin {
  /** The winner's accuracy, 0 to 100. */
  winnerAccuracy: number
  /** How many blunders the loser made. */
  loserBlunders: number
  /** The winner's extra material at the end, in pawns (queen 9, rook 5, bishop and knight 3). */
  materialLead: number
  /** Moves each side played. */
  moves: number
}

/**
 * How one-sided a decisive game was, as a multiplier for the rating change: 0.75 for a narrow,
 * scrappy result up to 1.5 for a crushing one. It averages four things: the winner's accuracy,
 * the loser's blunders, the material margin at the end, and how quickly it was over.
 */
export function marginOf(m: Margin): number {
  const clamp = (x: number) => Math.max(0, Math.min(1, x))
  const parts = [
    clamp((m.winnerAccuracy - 60) / 35),
    clamp(m.loserBlunders / 3),
    clamp(m.materialLead / 10),
    clamp((60 - m.moves) / 40),
  ]
  const crush = parts.reduce((a, b) => a + b, 0) / parts.length
  return Math.round((0.75 + 0.75 * crush) * 100) / 100
}

/** Words for a margin, to explain a bigger or smaller rating change. */
export function marginWords(margin: number, won: boolean): string {
  if (margin >= 1.25) return won ? 'A crushing win counts extra.' : 'A heavy loss counts extra.'
  if (margin <= 0.9) return won ? 'A close win counts a little less.' : 'A close loss costs a little less.'
  return ''
}
