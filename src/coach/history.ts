// Your finished games against PT and online, kept in this browser, to replay or copy as PGN.
const KEY = 'coach.history'
export const MAX_HISTORY = 100

export type GameResult = '1-0' | '0-1' | '1/2-1/2'

export interface PlayedGame {
  id: string
  date: number
  kind: 'pt' | 'online'
  /** The side you played. */
  color: 'w' | 'b'
  result: GameResult
  /** How it ended, in words: "by checkmate", "by resignation"… */
  how: string
  /** Your rating and your opponent's (PT's level, or the online player's). */
  you: number
  opponent: number
  /** The moves in SAN. */
  moves: string[]
  /** The time control of an online game. */
  time?: string
}

export function loadHistory(): PlayedGame[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((g) => g && Array.isArray(g.moves)) : []
  } catch {
    return []
  }
}

/** Saves a finished game, newest first, and tells any open game list to refresh. */
export function saveToHistory(game: PlayedGame): void {
  const all = [game, ...loadHistory().filter((g) => g.id !== game.id)].slice(0, MAX_HISTORY)
  localStorage.setItem(KEY, JSON.stringify(all))
  dispatchEvent(new Event('coach-history'))
}

export function removeFromHistory(id: string): void {
  localStorage.setItem(KEY, JSON.stringify(loadHistory().filter((g) => g.id !== id)))
  dispatchEvent(new Event('coach-history'))
}

/** The result from your side: 1, 0.5 or 0. */
export const scoreOf = (g: PlayedGame): number => (g.result === '1/2-1/2' ? 0.5 : (g.result === '1-0') === (g.color === 'w') ? 1 : 0)

/** Who won, from your side, given your score. */
export const resultFor = (color: 'w' | 'b', score: number): GameResult =>
  score === 0.5 ? '1/2-1/2' : (score === 1) === (color === 'w') ? '1-0' : '0-1'

const two = (n: number) => String(n).padStart(2, '0')

/** The game as PGN, ready to paste into Lichess (Tools, Import game) or any chess program. */
export function toPgn(g: PlayedGame): string {
  const d = new Date(g.date)
  const them = g.kind === 'pt' ? `PT (${g.opponent})` : `Online opponent (${g.opponent})`
  const tags: [string, string][] = [
    ['Event', g.kind === 'pt' ? 'Game against PT' : 'Online game'],
    ['Site', 'Chess Opening Coach'],
    ['Date', `${d.getFullYear()}.${two(d.getMonth() + 1)}.${two(d.getDate())}`],
    ['White', g.color === 'w' ? 'You' : them],
    ['Black', g.color === 'b' ? 'You' : them],
    ['Result', g.result],
    ['WhiteElo', String(g.color === 'w' ? g.you : g.opponent)],
    ['BlackElo', String(g.color === 'b' ? g.you : g.opponent)],
  ]
  if (g.time) tags.push(['TimeControl', g.time === 'unlimited' ? '-' : g.time.replace(/^(\d+)\+/, (_, m) => `${Number(m) * 60}+`)])
  const header = tags.map(([k, v]) => `[${k} "${v.replace(/["\\]/g, '')}"]`).join('\n')
  const words = g.moves.map((san, i) => (i % 2 ? san : `${i / 2 + 1}. ${san}`))
  words.push(g.result)
  // Lines of at most 80 characters, as PGN expects.
  const lines: string[] = []
  for (const word of words) {
    if (lines.length && lines[lines.length - 1].length + word.length + 1 <= 80) lines[lines.length - 1] += ` ${word}`
    else lines.push(word)
  }
  return `${header}\n\n${lines.join('\n')}\n`
}
