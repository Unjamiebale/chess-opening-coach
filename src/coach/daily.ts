// Daily puzzles: one that is the same for everyone each day, and one PT picks for you,
// with a streak of days in a row on which you solved at least one.
import { pickTactic, THEME_NAMES, type Tactic } from './tactics'

const KEY = 'coach.daily'
export type Daily = 'universal' | 'pt'
export type Outcome = 'solved' | 'missed'

export interface DailyState {
  /** The day these results are for (local time, YYYY-MM-DD). */
  day: string
  /** First-try results today. A miss still lets you finish the puzzle for the streak. */
  universal?: Outcome
  pt?: Outcome
  /** Today's finished puzzles, which count for the streak. */
  done: Daily[]
  /** PT's pick for today, kept so it doesn't change during the day. */
  ptId?: string
  streak: number
  best: number
  /** The last day a daily puzzle was finished. */
  last?: string
}

const two = (n: number) => String(n).padStart(2, '0')
export const dayOf = (date: Date): string => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`

export function previousDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return dayOf(new Date(y, m - 1, d - 1))
}

/** FNV-1a: the same number for the same text on every device. */
export function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0
  return h
}

/** A repeatable random number generator. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Today's state: a new day keeps the streak only if you finished a daily puzzle yesterday. */
export function stateFor(saved: Partial<DailyState> | undefined, day: string): DailyState {
  const streak = saved?.streak ?? 0
  const best = saved?.best ?? 0
  if (saved?.day === day) return { done: [], streak, best, ...saved, day }
  const alive = saved?.last === day || saved?.last === previousDay(day)
  return { day, done: [], streak: alive ? streak : 0, best, last: saved?.last }
}

export function loadDaily(day: string): DailyState {
  try {
    return stateFor(JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? undefined, day)
  } catch {
    return stateFor(undefined, day)
  }
}

export const saveDaily = (state: DailyState) => localStorage.setItem(KEY, JSON.stringify(state))

/** Records a first-try result (only the first counts for the rating). */
export function firstTry(state: DailyState, which: Daily, solved: boolean): boolean {
  if (state[which]) return false
  state[which] = solved ? 'solved' : 'missed'
  return true
}

/** Records a finished puzzle, which keeps the streak going. */
export function finish(state: DailyState, which: Daily): void {
  if (!state.done.includes(which)) state.done.push(which)
  if (state.last === state.day) return
  state.streak = state.last === previousDay(state.day) ? state.streak + 1 : 1
  state.best = Math.max(state.best, state.streak)
  state.last = state.day
}

/** The puzzle of the day: the same for everyone, from a middle range of difficulty. */
export function universalPuzzle(all: Tactic[], day: string): Tactic | undefined {
  const pool = all.filter((t) => t.rating >= 1100 && t.rating <= 1900).sort((a, b) => (a.id < b.id ? -1 : 1))
  return pool.length ? pool[hash(`daily:${day}`) % pool.length] : undefined
}

/** The theme PT wants you to work on: from its advice, else your weakest theme, else a different one each day. */
export function weakTheme(adviceTheme: string | undefined, stats: Record<string, { tried: number; solved: number }>, day: string): string {
  if (adviceTheme) return adviceTheme
  const tried = Object.entries(stats).filter(([theme, s]) => s.tried >= 3 && THEME_NAMES[theme])
  if (tried.length) return tried.sort((a, b) => a[1].solved / a[1].tried - b[1].solved / b[1].tried)[0][0]
  const themes = Object.keys(THEME_NAMES)
  return themes[hash(`theme:${day}`) % themes.length]
}

/** PT's puzzle for you today: on the theme you need, near your puzzle rating, not one you've seen. */
export function ptPuzzle(all: Tactic[], day: string, theme: string, rating: number, seen: string[]): Tactic | undefined {
  const universal = universalPuzzle(all, day)
  const others = all.filter((t) => t.id !== universal?.id)
  const random = seeded(hash(`pt:${day}:${theme}`))
  const onTheme = pickTactic(others, theme, rating, seen, random)
  if (onTheme || !others.length) return onTheme
  // No puzzle on that theme: the nearest to your rating instead.
  return [...others].sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating) || (a.id < b.id ? -1 : 1))[0]
}
