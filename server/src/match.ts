// Matchmaking: pairs players waiting for the same time control and helper setting, as close in
// rating as possible. The allowed gap widens the longer someone waits.
import type { TimeControl } from '../../src/online/protocol'

export interface Seeker {
  id: string
  rating: number
  time: TimeControl
  helpers: boolean
  since: number
}

/** The largest rating gap this seeker accepts: 100 at first, 25 more every 5 seconds, up to 400. */
export const windowOf = (seeker: Seeker, now: number) => Math.min(400, 100 + 25 * Math.floor((now - seeker.since) / 5000))

/** The best pair to start now, longest-waiting first, or undefined if nobody fits. */
export function findPair(seekers: Seeker[], now: number): [Seeker, Seeker] | undefined {
  const queue = [...seekers].sort((a, b) => a.since - b.since)
  for (const a of queue) {
    const fits = queue.filter((b) => b.id !== a.id && b.time === a.time && b.helpers === a.helpers
      && Math.abs(a.rating - b.rating) <= Math.min(windowOf(a, now), windowOf(b, now)))
    if (fits.length) {
      const b = fits.sort((x, y) => Math.abs(x.rating - a.rating) - Math.abs(y.rating - a.rating))[0]
      return [a, b]
    }
  }
  return undefined
}
