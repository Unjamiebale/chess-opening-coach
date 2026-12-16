// Spaced repetition: a clean run moves a line up one box, a mistake sends it back.
export const INTERVAL_DAYS = [0, 1, 3, 7, 14, 30]
const DAY = 24 * 60 * 60 * 1000
const KEY = 'coach.progress'

export interface Progress {
  name: string
  side: 'w' | 'b'
  box: number
  due: number
}

export function grade(name: string, side: 'w' | 'b', clean: boolean, previous: Progress | undefined, now: number): Progress {
  const box = clean ? Math.min((previous?.box ?? 0) + 1, INTERVAL_DAYS.length - 1) : 0
  return { name, side, box, due: now + INTERVAL_DAYS[box] * DAY }
}

export function loadProgress(): Progress[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

export function record(name: string, side: 'w' | 'b', clean: boolean, now = Date.now()): Progress {
  const all = loadProgress()
  const index = all.findIndex((p) => p.name === name && p.side === side)
  const next = grade(name, side, clean, all[index], now)
  if (index >= 0) all[index] = next
  else all.push(next)
  localStorage.setItem(KEY, JSON.stringify(all))
  return next
}
