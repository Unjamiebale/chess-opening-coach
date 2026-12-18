import { Chess } from 'chess.js'

/** A score from the point of view of the side to move. */
export interface Score {
  cp?: number
  mate?: number
}

export interface Line extends Score {
  /** The first move, in UCI notation (e2e4). */
  move: string
}

export interface SearchResult {
  best: string
  lines: Line[]
}

export interface SearchOptions {
  movetime?: number
  depth?: number
  multipv?: number
  /** Play like a player of this rating (Stockfish allows 1320 and up). */
  elo?: number
}

/** Talks to Stockfish in a Web Worker. Searches run one at a time, in order. */
export class Engine {
  private worker?: Worker
  private starting?: Promise<void>
  private queue: Promise<unknown> = Promise.resolve()
  private onLine: (line: string) => void = () => {}
  private onFail: (error: Error) => void = () => {}

  constructor(private readonly url = './engine/stockfish-19-lite-single.js') {}

  private start(): Promise<void> {
    this.starting ??= new Promise<void>((resolve, reject) => {
      const worker = new Worker(this.url)
      this.worker = worker
      worker.onmessage = (event) => this.onLine(String(event.data))
      worker.onerror = () => {
        const error = new Error('The chess engine could not load.')
        this.starting = undefined
        this.worker = undefined
        this.onFail(error)
        reject(error)
      }
      this.onFail = reject
      this.onLine = (line) => {
        if (line === 'uciok') worker.postMessage('isready')
        if (line === 'readyok') resolve()
      }
      worker.postMessage('uci')
    })
    return this.starting
  }

  /** Starts loading the engine early so the first move is quick. */
  warmUp(): void {
    this.start().catch(() => {})
  }

  search(fen: string, options: SearchOptions): Promise<SearchResult> {
    const run = this.queue.then(() => this.run(fen, options))
    this.queue = run.catch(() => {})
    return run
  }

  private async run(fen: string, options: SearchOptions): Promise<SearchResult> {
    await this.start()
    const worker = this.worker!
    const lines = new Map<number, Line>()
    return new Promise<SearchResult>((resolve, reject) => {
      this.onFail = reject
      this.onLine = (text) => {
        if (text.startsWith('info ') && text.includes(' pv ') && !/bound/.test(text)) {
          const k = Number(/ multipv (\d+)/.exec(text)?.[1] ?? 1)
          const cp = / score cp (-?\d+)/.exec(text)
          const mate = / score mate (-?\d+)/.exec(text)
          const move = / pv (\S+)/.exec(text)![1]
          lines.set(k, { move, cp: cp ? Number(cp[1]) : undefined, mate: mate ? Number(mate[1]) : undefined })
        } else if (text.startsWith('bestmove')) {
          const best = text.split(' ')[1]
          resolve({ best: best === '(none)' ? '' : best, lines: [...lines.keys()].sort((a, b) => a - b).map((k) => lines.get(k)!) })
        }
      }
      const limit = options.elo !== undefined
      worker.postMessage(`setoption name MultiPV value ${options.multipv ?? 1}`)
      worker.postMessage(`setoption name UCI_LimitStrength value ${limit}`)
      if (limit) worker.postMessage(`setoption name UCI_Elo value ${Math.round(Math.min(3190, Math.max(1320, options.elo!)))}`)
      worker.postMessage(`position fen ${fen}`)
      worker.postMessage(options.depth ? `go depth ${options.depth}` : `go movetime ${options.movetime ?? 200}`)
    })
  }
}

/** Turns a UCI move into a chess.js move, or undefined if it is not legal here. */
export function fromUci(fen: string, uci: string) {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  } catch {
    return undefined
  }
}

/**
 * Picks PT's move for a player of about `rating`. From 1320 up Stockfish limits
 * itself; below that PT sometimes plays one of its weaker candidate moves, and
 * very rarely any legal move, the way beginners do.
 */
export async function moveForRating(engine: Engine, fen: string, rating: number, random = Math.random): Promise<string> {
  if (rating >= 1320) return (await engine.search(fen, { movetime: 400, elo: rating })).best
  const result = await engine.search(fen, { depth: 8, multipv: 5 })
  return chooseWeaker(fen, result, rating, random)
}

export function chooseWeaker(fen: string, result: SearchResult, rating: number, random = Math.random): string {
  const slip = Math.min(0.6, (1320 - rating) / 1500)
  if (random() < slip * 0.2) {
    const moves = new Chess(fen).moves({ verbose: true })
    const pick = moves[Math.floor(random() * moves.length)]
    if (pick) return pick.from + pick.to + (pick.promotion ?? '')
  }
  if (random() < slip && result.lines.length > 1) {
    return result.lines[1 + Math.floor(random() * (result.lines.length - 1))].move
  }
  return result.best
}
