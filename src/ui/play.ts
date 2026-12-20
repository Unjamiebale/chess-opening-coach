import { Chess } from 'chess.js'
import { getToken, signIn, signOut } from '../explorer/auth'
import { ExplorerError, fetchStats, LEVELS, rankMoves, type LevelId, type RankedMove } from '../explorer/explorer'
import { chessComGames, lichessGames, parsePgn, type ImportedGame } from '../import/games'
import type { Book, Continuation, Opening } from '../openings/book'
import { completedFunLine } from '../openings/fun'
import { Board } from './board'
import { numbered } from './describe'
import { $, h } from './dom'

const GAME_KEY = 'coach.game'
const LEVEL_KEY = 'coach.level'

export function setUpPlay(book: Book, learn: (opening: Opening) => void) {
  let moves: string[] = []
  let cursor = 0
  let request = 0
  let timer: number | undefined

  const board = new Board($('play-board'), (from, to, promotion) => {
    const game = gameAt(cursor)
    push(game.move({ from, to, promotion }).san)
  })

  const level = $<HTMLSelectElement>('level')
  level.append(...LEVELS.map((l) => h('option', { value: l.id }, l.label)))
  level.value = LEVELS.some((l) => l.id === localStorage.getItem(LEVEL_KEY)) ? localStorage.getItem(LEVEL_KEY)! : 'all'
  level.onchange = () => {
    localStorage.setItem(LEVEL_KEY, level.value)
    render()
  }

  function gameAt(ply: number): Chess {
    const game = new Chess()
    for (const san of moves.slice(0, ply)) game.move(san)
    return game
  }

  function push(san: string): void {
    if (moves[cursor] !== san) moves = [...moves.slice(0, cursor), san]
    cursor++
    render()
  }

  function load(line: string[], ply = line.length): void {
    moves = [...line]
    cursor = ply
    render()
  }

  function goTo(ply: number): void {
    cursor = Math.max(0, Math.min(ply, moves.length))
    render()
  }

  const moveLabel = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'} ${san}`

  function choice(c: Continuation, ply: number, extra?: string, best = false): HTMLLIElement {
    return h(
      'li',
      { className: best ? 'best' : '' },
      h(
        'button',
        {
          type: 'button',
          onclick: () => {
            moves = moves.slice(0, ply)
            cursor = ply
            push(c.san)
          },
        },
        h('strong', {}, moveLabel(ply, c.san)),
        h('span', {}, c.opening.name),
        !!extra && h('small', {}, extra),
      ),
    )
  }

  function render(): void {
    const game = gameAt(cursor)
    const last = game.history({ verbose: true }).at(-1)
    board.show(game.fen(), last, game)
    sessionStorage.setItem(GAME_KEY, JSON.stringify({ moves, cursor }))

    const played = moves.slice(0, cursor)
    const { opening, knownTo } = book.identify(played)
    const side = game.turn()
    const sideName = side === 'w' ? 'White' : 'Black'

    $('opening-eco').textContent = opening?.eco ?? ''
    $('opening-name').textContent = opening?.name ?? (cursor ? 'No named opening' : 'Starting position')
    const trick = completedFunLine(played)
    $('opening-note').textContent = trick
      ? `That is ${trick.name}!`
      : game.isGameOver()
      ? 'The game is over.'
      : knownTo < cursor
        ? `The game left the known openings at move ${moveLabel(knownTo, played[knownTo])}.`
        : cursor
          ? `${sideName} to move.`
          : 'Tap a piece, then a highlighted square.'
    $('learn-this').hidden = !opening
    $('learn-this').onclick = () => opening && learn(opening)

    $('move-list').replaceChildren(
      ...moves.map((san, i) =>
        h('button', { type: 'button', className: i === cursor - 1 ? 'current' : '', onclick: () => goTo(i + 1) },
          i % 2 ? san : `${i / 2 + 1}. ${san}`),
      ),
    )

    // Other openings the player who just moved could have chosen.
    const others = cursor
      ? book.continuations(gameAt(cursor - 1).fen()).filter((c) => c.san !== played[cursor - 1])
      : []
    $('alternatives').hidden = !cursor
    $('alternatives-title').textContent = cursor
      ? `Other openings ${side === 'w' ? 'Black' : 'White'} could play instead of ${played[cursor - 1]}`
      : ''
    $('alternatives-list').replaceChildren(
      ...(others.length ? others.map((c) => choice(c, cursor - 1)) : [h('li', { className: 'empty' }, 'No other known openings here.')]),
    )

    $('replies-title').textContent = cursor ? `How ${sideName} can counter` : 'Openings White can start with'
    renderReplies(game.fen(), side)
  }

  function renderReplies(fen: string, side: 'w' | 'b'): void {
    const known = book.continuations(fen)
    const ticket = ++request
    const ply = cursor
    const status = $('replies-status')
    const list = $('replies-list')

    const showKnown = () =>
      list.replaceChildren(
        ...(known.length ? known.map((c) => choice(c, ply)) : [h('li', { className: 'empty' }, 'No known opening moves from here.')]),
      )
    showKnown()
    status.textContent = 'Loading statistics…'

    // Wait briefly so that stepping through a game does not flood Lichess.
    clearTimeout(timer)
    timer = setTimeout(async () => {
      try {
        const ranked = rankMoves(await fetchStats(fen, level.value as LevelId), side)
        if (ticket !== request) return
        if (!ranked.length) {
          status.textContent = 'No games from this position, so these are the known moves without statistics.'
          return
        }
        status.textContent = `Score is what ${side === 'w' ? 'White' : 'Black'} won, counting a draw as half.`
        list.replaceChildren(...ranked.map((m) => statChoice(fen, m, known, ply)))
      } catch (error) {
        if (ticket !== request) return
        const message = error instanceof ExplorerError ? error.message : 'Statistics are unavailable.'
        status.textContent = `${message} Showing known moves without statistics.`
        renderAccount()
      }
    }, 300)
  }

  function statChoice(fen: string, m: RankedMove, known: Continuation[], ply: number): HTMLLIElement {
    const match = known.find((c) => c.san === m.san)
    const game = new Chess(fen)
    game.move(m.san)
    const item: Continuation = match ?? {
      san: m.san,
      opening: book.openingAt(game.fen()) ?? { eco: '', name: 'No named opening', moves: [] },
      size: 0,
    }
    const share = m.share < 0.01 ? 'under 1%' : `${Math.round(m.share * 100)}%`
    const stats = `${m.best ? 'Best score · ' : ''}played ${share} · scores ${Math.round(m.score * 100)}% · ${m.games.toLocaleString()} games`
    return choice(item, ply, stats, m.best)
  }

  function renderAccount(): void {
    const signedIn = !!getToken()
    $('account').textContent = signedIn ? 'Sign out of Lichess' : 'Sign in with Lichess'
    $('account').onclick = async () => {
      if (!signedIn) {
        if (!navigator.onLine) {
          $('replies-status').textContent = 'You are offline. Signing in needs the internet.'
          return
        }
        return signIn()
      }
      await signOut()
      renderAccount()
      render()
    }
  }

  const importStatus = $('import-status')

  function openGame(game: ImportedGame, username = ''): void {
    board.orient(game.black.toLowerCase() === username.toLowerCase() ? 'b' : 'w')
    load(game.moves)
    importStatus.textContent = `Loaded ${game.white} against ${game.black} (${game.result}).`
  }

  $('pgn-load').onclick = () => {
    $('game-list').replaceChildren()
    try {
      openGame(parsePgn($<HTMLTextAreaElement>('pgn').value))
    } catch (error) {
      importStatus.textContent = (error as Error).message
    }
  }

  $<HTMLFormElement>('import-form').onsubmit = async (event) => {
    event.preventDefault()
    const username = $<HTMLInputElement>('username').value.trim()
    const fetcher = $<HTMLSelectElement>('site').value === 'chesscom' ? chessComGames : lichessGames
    $('game-list').replaceChildren()
    importStatus.textContent = 'Looking for games…'
    try {
      const games = await fetcher(username)
      importStatus.textContent = games.length ? 'Choose a game.' : 'No recent finished games were found.'
      $('game-list').replaceChildren(
        ...games.map((g) =>
          h('li', {}, h('button', { type: 'button', onclick: () => openGame(g, username) },
            h('strong', {}, `${g.white} – ${g.black}`),
            h('span', {}, book.identify(g.moves.slice(0, 40)).opening?.name ?? numbered(g.moves.slice(0, 6))),
            h('small', {}, `${g.result} · ${g.date}`))),
        ),
      )
    } catch (error) {
      importStatus.textContent = (error as Error).message
    }
  }

  $('back').onclick = () => goTo(cursor - 1)
  $('forward').onclick = () => goTo(cursor + 1)
  $('reset').onclick = () => load([])
  $('flip').onclick = () => board.flip()

  renderAccount()
  try {
    const saved = JSON.parse(sessionStorage.getItem(GAME_KEY) ?? 'null')
    load(saved?.moves ?? [], saved?.cursor ?? 0)
  } catch {
    load([])
  }

  return { load, orient: (side: 'w' | 'b') => board.orient(side) }
}
