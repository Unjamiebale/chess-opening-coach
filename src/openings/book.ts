import { Chess } from 'chess.js'

export interface Opening {
  eco: string
  name: string
  moves: string[]
}

export interface BookData {
  openings: [string, string, string][]
  positions: [string, number, [string, number][]][]
}

export interface Continuation {
  san: string
  /** The opening this move reaches, or the nearest named one further on. */
  opening: Opening
  /** How many known positions follow: a rough measure of how much theory there is. */
  size: number
}

export const epd = (fen: string): string => fen.split(' ').slice(0, 4).join(' ')

export class Book {
  readonly openings: Opening[]
  private readonly ids = new Map<string, number>()
  private readonly sizes = new Map<number, number>()

  constructor(private readonly data: BookData) {
    this.openings = data.openings.map(([eco, name, moves]) => ({ eco, name, moves: moves.split(' ') }))
    data.positions.forEach(([key], id) => this.ids.set(key, id))
  }

  /** The name of exactly this position, if it has one. */
  openingAt(fen: string): Opening | undefined {
    const id = this.ids.get(epd(fen))
    return id === undefined ? undefined : this.openings[this.data.positions[id][1]]
  }

  /**
   * Every named variation that carries on from an opening's moves, one per name (its shortest
   * move order), sorted by name so that sub-variations sit together.
   */
  variations(root: Opening): Opening[] {
    const byName = new Map<string, Opening>()
    for (const o of this.openings) {
      if (o.name === root.name || o.moves.length <= root.moves.length) continue
      if (!root.moves.every((san, i) => o.moves[i] === san)) continue
      const known = byName.get(o.name)
      if (!known || o.moves.length < known.moves.length) byName.set(o.name, o)
    }
    return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
  }

  isKnown(fen: string): boolean {
    return this.ids.has(epd(fen))
  }

  /**
   * Names a game from its moves: the latest position that has a name, found by
   * position so that transpositions count.
   */
  identify(moves: string[]): { opening?: Opening; namedAt: number; knownTo: number } {
    const game = new Chess()
    let opening: Opening | undefined
    let namedAt = 0
    let knownTo = 0
    moves.forEach((san, index) => {
      game.move(san)
      if (this.isKnown(game.fen())) knownTo = index + 1
      const here = this.openingAt(game.fen())
      if (here) {
        opening = here
        namedAt = index + 1
      }
    })
    return { opening, namedAt, knownTo }
  }

  /** Every move from this position that leads into a known opening. */
  continuations(fen: string): Continuation[] {
    const game = new Chess(fen)
    const found: Continuation[] = []
    // Try every legal move, so that moves which transpose into the book count too.
    for (const san of game.moves()) {
      game.move(san)
      const id = this.ids.get(epd(game.fen()))
      game.undo()
      if (id === undefined || id === 0) continue
      const opening = this.nearestNamed(id)
      if (opening) found.push({ san, opening, size: this.size(id) })
    }
    return found.sort((a, b) => b.size - a.size || a.san.localeCompare(b.san))
  }

  search(query: string, limit = 50): Opening[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const fits = (text: string) => {
      const plainText = text.toLowerCase().replace(/['’]/g, '')
      return words.every((w) => plainText.includes(w.replace(/['’]/g, '')))
    }
    // Openings whose family name matches come first, so "spanish" lists the Ruy Lopez before
    // "Nimzowitsch Defense: Pseudo-Spanish Variation".
    const family = (o: Opening) => fits(`${o.name.split(':')[0]} ${aliases(o.name)}`) ? 0 : 1
    return this.openings
      .filter((o) => fits(`${o.eco} ${o.name} ${aliases(o.name)}`))
      .sort((a, b) => family(a) - family(b) || a.moves.length - b.moves.length || a.name.localeCompare(b.name))
      .slice(0, limit)
  }

  private nearestNamed(start: number): Opening | undefined {
    const queue = [start]
    const seen = new Set(queue)
    for (let i = 0; i < queue.length; i++) {
      const [, opening, edges] = this.data.positions[queue[i]]
      if (opening >= 0) return this.openings[opening]
      for (const [, child] of edges) {
        if (!seen.has(child)) {
          seen.add(child)
          queue.push(child)
        }
      }
    }
    return undefined
  }

  private size(start: number): number {
    let size = this.sizes.get(start)
    if (size !== undefined) return size
    const seen = new Set([start])
    for (const id of seen) {
      for (const [, child] of this.data.positions[id][2]) seen.add(child)
    }
    size = seen.size
    this.sizes.set(start, size)
    return size
  }
}

/** Other common names, so a search for "Spanish" finds the Ruy Lopez. */
const ALIASES: [RegExp, string][] = [
  [/^Ruy Lopez/, 'Spanish Opening Spanish Game'],
  [/^Petrov's Defense/, 'Russian Game Petroff'],
  [/^Italian Game: Giuoco Piano/, 'Giuoco Piano'],
  [/^Indian Defense: Budapest/, 'Budapest'],
  [/^Zukertort Opening/, 'Reti'],
  [/^Van Geet Opening/, 'Dunst Opening'],
  [/^Polish Opening/, 'Sokolsky Orangutan'],
]
const aliases = (name: string) => ALIASES.filter(([re]) => re.test(name.replace(/’/g, "'"))).map(([, a]) => a).join(' ')
