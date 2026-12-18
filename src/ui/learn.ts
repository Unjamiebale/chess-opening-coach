import { Chess } from 'chess.js'
import type { Book, Opening } from '../openings/book'
import { FUN_LINES, type FunLine } from '../openings/fun'
import { lessonLine, noteFor, plain, theoryFor, type Theory } from '../theory'
import { THEORY } from '../theory/entries'
import { loadProgress, record } from '../trainer/schedule'
import { Board } from './board'
import { describe, numbered } from './describe'
import { $, h } from './dom'
import { renderTheory } from './theory'

export function setUpLearn(
  book: Book,
  analyse: (moves: string[], ply: number) => void,
  practisePuzzles: (name: string, side: 'w' | 'b') => void,
) {
  let opening: Opening | undefined
  let side: 'w' | 'b' = 'w'
  let mode: 'study' | 'practise' = 'study'
  let ply = 0
  let wrong = 0
  let clean = true
  let timer: number | undefined

  const board = new Board($('learn-board'), (from, to, promotion) => {
    if (!opening) return
    const game = gameAt(ply)
    if (mode !== 'practise' || ply >= opening.moves.length || game.turn() !== side) return show()
    const move = game.move({ from, to, promotion })
    if (move.san === opening.moves[ply]) {
      ply++
      wrong = 0
      say(`Correct: ${move.san}.`)
      advance()
    } else {
      clean = false
      wrong++
      show()
      say(`${move.san} is not the move in this line. Try again.`)
      if (wrong >= 2) {
        const answer = gameAt(ply).move(opening.moves[ply])
        board.hint(answer.from, answer.to)
        say(`The move is ${answer.san}. ${describe(answer)}`)
      }
    }
  })

  function gameAt(count: number): Chess {
    const game = new Chess()
    for (const san of opening!.moves.slice(0, count)) game.move(san)
    return game
  }

  const say = (text: string) => ($('lesson-feedback').textContent = text)

  function show(): void {
    const game = gameAt(ply)
    board.show(game.fen(), game.history({ verbose: true }).at(-1), game)
    $('lesson-progress').textContent = `${ply} of ${opening!.moves.length} moves`
  }

  /** In practice, plays the other side's moves and notices the end of the line. */
  function advance(): void {
    show()
    clearTimeout(timer)
    if (ply >= opening!.moves.length) {
      const next = record(opening!.name, side, clean)
      const days = Math.round((next.due - Date.now()) / 86_400_000)
      say(clean ? `Line complete with no mistakes. Practise it again in ${days} day${days === 1 ? '' : 's'}.` : 'Line complete. It stays on your list to practise again.')
      renderDue()
    } else if (gameAt(ply).turn() !== side) {
      timer = setTimeout(() => {
        ply++
        advance()
      }, 600)
    }
  }

  function start(next: 'study' | 'practise'): void {
    mode = next
    ply = 0
    wrong = 0
    clean = true
    clearTimeout(timer)
    $('study-controls').hidden = mode !== 'study'
    $('mode-study').ariaPressed = String(mode === 'study')
    $('mode-practise').ariaPressed = String(mode === 'practise')
    board.orient(side)
    if (mode === 'study') {
      show()
      say('Press Next to see each move.')
    } else {
      say(`You play ${side === 'w' ? 'White' : 'Black'}. Make your move on the board.`)
      advance()
    }
  }

  function open(chosen: Opening | FunLine, chosenSide?: 'w' | 'b'): void {
    opening = chosen
    // By default you play whoever makes the last, defining move.
    // Otherwise you play the side that chooses this opening.
    side = chosenSide ?? ('side' in chosen ? chosen.side : (theoryFor(chosen.name)?.side ?? (chosen.moves.length % 2 ? 'w' : 'b')))
    $('lesson-note').textContent = 'note' in chosen ? chosen.note : ''
    $<HTMLSelectElement>('lesson-side').value = side
    $('lesson').hidden = false
    $('lesson-eco').textContent = chosen.eco
    $('lesson-name').textContent = chosen.name
    $('lesson-moves').textContent = numbered(chosen.moves)
    start('study')
    // A line from the page's “play it against” list is learnt from the same side as the page.
    renderTheory(book, chosen, preview, (o) => open(o, side))
    $('lesson').scrollIntoView({ block: 'nearest' })
  }

  function step(by: number): void {
    if (!opening) return
    ply = Math.max(0, Math.min(ply + by, opening.moves.length))
    show()
    const last = gameAt(ply).history({ verbose: true }).at(-1)
    say(last ? `${describe(last)} Why: ${noteFor(opening.moves, ply - 1, theoryFor(opening.name)).text}` : 'Press Next to see each move.')
  }

  /** Shows a position from the theory page on the lesson board. */
  function preview(moves: string[], text: string): void {
    if (!opening) return
    clearTimeout(timer)
    mode = 'study'
    $('study-controls').hidden = false
    $('mode-study').ariaPressed = 'true'
    $('mode-practise').ariaPressed = 'false'
    const game = new Chess()
    for (const san of moves) game.move(san)
    const inLine = moves.length <= opening.moves.length
    if (inLine) ply = moves.length
    board.show(game.fen(), game.history({ verbose: true }).at(-1), game)
    $('lesson-progress').textContent = inLine ? `${ply} of ${opening.moves.length} moves` : 'A typical continuation'
    say(text)
    $('learn-board').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  function item(o: Opening, note: string, chosenSide?: 'w' | 'b'): HTMLLIElement {
    return h('li', {}, h('button', { type: 'button', onclick: () => open(o, chosenSide) },
      h('strong', {}, o.eco), h('span', {}, o.name), h('small', {}, note)))
  }

  function renderDue(): void {
    const due = loadProgress()
      .filter((p) => p.due <= Date.now())
      .sort((a, b) => a.box - b.box || a.due - b.due)
    const items = due.flatMap((p) => {
      const o = FUN_LINES.find((x) => x.name === p.name) ?? book.openings.find((x) => x.name === p.name)
      return o ? [item(o, `as ${p.side === 'w' ? 'White' : 'Black'}`, p.side)] : []
    })
    $('due').hidden = !items.length
    $('due-list').replaceChildren(...items)
  }

  function search(): void {
    const query = $<HTMLInputElement>('search').value
    const results = book.search(query)
    $('search-status').textContent = !results.length
      ? 'No openings match.'
      : results.length === 50
        ? `Showing 50 of ${book.openings.length.toLocaleString()} openings. Type to narrow the list.`
        : `${results.length} found.`
    $('search-list').replaceChildren(...results.map((o) => item(o, numbered(o.moves))))
  }

  /** The dataset opening a theory page starts from: the one furthest along its main line. */
  function startOf(theory: Theory): Opening | undefined {
    const names = new Set(theory.match.map(plain))
    const line = theory.line.split(' ')
    const named = book.openings.filter((o) => names.has(plain(o.name)))
    const onLine = named.filter((o) => o.moves.every((san, i) => line[i] === san))
    return onLine.sort((a, b) => b.moves.length - a.moves.length)[0]
      ?? named.sort((a, b) => a.moves.length - b.moves.length)[0]
  }

  const GROUPS: [string, (t: Theory) => boolean][] = [
    ['Play after 1.e4 (as White)', (t) => t.side === 'w' && t.line.startsWith('e4 ')],
    ['Against 1.e4 (as Black)', (t) => t.side === 'b' && t.line.startsWith('e4 ')],
    ['Play after 1.d4 (as White)', (t) => t.side === 'w' && t.line.startsWith('d4 ')],
    ['Against 1.d4 (as Black)', (t) => t.side === 'b' && t.line.startsWith('d4 ')],
    ['Other first moves', () => true],
  ]
  const shelved = new Set<Theory>()
  $('library').replaceChildren(...GROUPS.map(([label, fits]) => {
    const entries = THEORY.filter((t) => !shelved.has(t) && fits(t))
      .flatMap((t) => {
        shelved.add(t)
        const o = startOf(t)
        return o ? [{ t, o }] : []
      })
      .sort((a, b) => a.t.title.localeCompare(b.t.title))
    return h('details', {},
      h('summary', {}, `${label} (${entries.length})`),
      h('ul', { className: 'choices' }, ...entries.map(({ t, o }) =>
        h('li', {}, h('button', { type: 'button', onclick: () => open(o, t.side) },
          h('strong', {}, o.eco), h('span', {}, t.title), h('small', {}, t.style))))))
  }))

  $('fun-list').replaceChildren(
    ...[...new Set(FUN_LINES.map((f) => f.group))].flatMap((group) => [
      h('li', { className: 'empty' }, group),
      ...FUN_LINES.filter((f) => f.group === group).map((f) => item(f, numbered(f.moves))),
    ]),
  )

  $('search').oninput = search
  $('mode-study').onclick = () => start('study')
  $('mode-practise').onclick = () => start('practise')
  $('lesson-side').onchange = () => {
    side = $<HTMLSelectElement>('lesson-side').value as 'w' | 'b'
    start(mode)
  }
  $('lesson-back').onclick = () => step(-1)
  $('lesson-next').onclick = () => step(1)
  $('lesson-puzzles').onclick = () => opening && practisePuzzles(opening.name, side)
  $('lesson-analyse').onclick = () => opening && analyse(opening.moves, opening.moves.length)

  search()
  renderDue()
  return { open, refresh: renderDue }
}
