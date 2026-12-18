import { Chess } from 'chess.js'
import type { Book, Opening } from '../openings/book'
import { FUN_LINES, type FunLine } from '../openings/fun'
import { buildCounterPuzzles, buildNamePuzzles, buildPuzzles, linesFor, pickRound, type AnyPuzzle } from '../trainer/puzzles'
import { Board } from './board'
import { describe, numbered } from './describe'
import { $, h } from './dom'

const CHOSEN_KEY = 'coach.puzzleOpenings'
const KNOWN_KEY = 'coach.puzzleKnown'
const MODE_KEY = 'coach.puzzleMode'
const MODES = ['move', 'name', 'counter', 'mixed'] as const
type Mode = (typeof MODES)[number]

interface Choice {
  name: string
  side: 'w' | 'b'
}

type Queued = AnyPuzzle & { side: 'w' | 'b' }

const STARTERS: Choice[] = [
  { name: 'Italian Game', side: 'w' },
  { name: "Queen's Gambit", side: 'w' },
  { name: 'Sicilian Defense', side: 'b' },
  { name: 'French Defense', side: 'b' },
  { name: 'Caro-Kann Defense', side: 'b' },
]

const colour = (side: 'w' | 'b') => (side === 'w' ? 'White' : 'Black')
const moveLabel = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'} ${san}`

function read<T>(key: string, fallback: T): T {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null')
    return value && typeof value === 'object' && Array.isArray(value) === Array.isArray(fallback) ? value : fallback
  } catch {
    return fallback
  }
}

export function setUpPuzzles(book: Book) {
  let chosen = read<Choice[]>(CHOSEN_KEY, [])
  const known = read<Record<string, number>>(KNOWN_KEY, {})
  let queue: Queued[] = []
  let total = 0
  let firstTry = 0
  let missed = false
  let solved = false
  let hints = 0

  const modeSelect = $<HTMLSelectElement>('puzzle-mode')
  modeSelect.value = MODES.includes(localStorage.getItem(MODE_KEY) as Mode) ? localStorage.getItem(MODE_KEY)! : 'move'
  modeSelect.onchange = () => localStorage.setItem(MODE_KEY, modeSelect.value)

  const find = (name: string): Opening | FunLine | undefined =>
    FUN_LINES.find((o) => o.name === name) ?? book.openings.find((o) => o.name === name)

  const board = new Board($('puzzle-board'), (from, to, promotion) => {
    const puzzle = queue[0]
    if (!puzzle) return
    if (solved || puzzle.kind !== 'move') {
      showPosition()
      if (puzzle.kind !== 'move' && !solved) say('Choose a name from the list.')
      return
    }
    const game = gameFor(puzzle)
    const move = game.move({ from, to, promotion })
    if (move.san !== puzzle.answer) {
      miss()
      showPosition()
      say(puzzle.others.includes(move.san)
        ? `${move.san} is a real move too, but it starts a different line. Look for the one in ${puzzle.line}.`
        : `${move.san} is not it. Try again, or press Hint.`)
      return
    }
    solve()
    board.show(game.fen(), move)
    say(`Correct! ${describe(move)}`)
  })

  const say = (text: string) => ($('puzzle-feedback').textContent = text)

  function gameFor(puzzle: AnyPuzzle): Chess {
    const game = new Chess()
    for (const san of puzzle.before) game.move(san)
    return game
  }

  function showPosition(): void {
    const game = gameFor(queue[0])
    board.show(game.fen(), game.history({ verbose: true }).at(-1), game)
  }

  function solve(): void {
    solved = true
    const puzzle = queue[0]
    if (!missed) {
      firstTry++
      known[puzzle.key] = (known[puzzle.key] ?? 0) + 1
      localStorage.setItem(KNOWN_KEY, JSON.stringify(known))
    }
    $('puzzle-next').hidden = false
    $('puzzle-hint').hidden = true
    for (const button of $('puzzle-options').querySelectorAll('button')) button.disabled = true
  }

  function miss(): void {
    if (missed) return
    missed = true
    const puzzle = queue[0]
    known[puzzle.key] = 0
    localStorage.setItem(KNOWN_KEY, JSON.stringify(known))
    // Ask it again a little later in the same round.
    queue.splice(Math.min(3, queue.length), 0, { ...puzzle })
  }

  function choose(button: HTMLButtonElement, name: string): void {
    const puzzle = queue[0]
    if (!puzzle || solved || puzzle.kind === 'move') return
    if (name === puzzle.answer) {
      button.classList.add('right')
      solve()
      say(puzzle.kind === 'name' ? `Correct! This is the ${name}.` : `Correct! ${colour(gameFor(puzzle).turn() === 'w' ? 'b' : 'w')}'s counter is the ${name}.`)
    } else {
      miss()
      button.classList.add('wrong')
      button.disabled = true
      say(`Not ${name}. Try again.`)
    }
  }

  function present(): void {
    const puzzle = queue[0]
    missed = false
    solved = false
    hints = 0
    $('puzzle-next').hidden = true
    $('puzzle-hint').hidden = !puzzle
    $('puzzle-options').replaceChildren()
    if (!puzzle) {
      $('puzzle-title').textContent = 'Round complete'
      $('puzzle-moves').textContent = `You got ${firstTry} of ${total} right first time.`
      $('puzzle-count').textContent = ''
      say('Press Start puzzles for another round.')
      return
    }
    board.orient(puzzle.side)
    showPosition()
    $('puzzle-count').textContent = `${queue.length} left`

    if (puzzle.kind === 'move') {
      $('puzzle-title').textContent = `${colour(gameFor(puzzle).turn())} to move: ${puzzle.line}`
      $('puzzle-moves').textContent = puzzle.before.length ? `So far: ${numbered(puzzle.before)}` : 'Make the first move.'
      say('Tap the move you would play.')
      return
    }

    $('puzzle-options').replaceChildren(
      ...puzzle.options.map((name) => {
        const button = h('button', { type: 'button' }, name)
        button.onclick = () => choose(button, name)
        return h('li', {}, button)
      }),
    )
    if (puzzle.kind === 'name') {
      $('puzzle-title').textContent = 'Name the opening'
      $('puzzle-moves').textContent = `Moves: ${numbered(puzzle.before)}`
      say('What is this opening called?')
    } else {
      const ply = puzzle.before.length - 1
      const counterer = colour(ply % 2 ? 'b' : 'w')
      $('puzzle-title').textContent = `Name the counter to the ${puzzle.line}`
      $('puzzle-moves').textContent = `Moves: ${numbered(puzzle.before.slice(0, ply))}`
      say(`${counterer} counters with ${moveLabel(ply, puzzle.before[ply])}. What is this counter called?`)
    }
  }

  function startRound(): void {
    const mode = modeSelect.value as Mode
    const wants = (kind: Mode) => mode === kind || mode === 'mixed'
    const funNames = FUN_LINES.map((f) => f.name)
    const all: Queued[] = chosen.flatMap((c) => {
      const opening = find(c.name)
      if (!opening) return []
      const fun = 'group' in opening
      const lines = fun ? [opening] : linesFor(opening, book.openings)
      return [
        ...(wants('move') ? buildPuzzles(lines, c.side) : []),
        ...(wants('name') ? buildNamePuzzles(lines, book, fun ? funNames : []) : []),
        ...(wants('counter') ? buildCounterPuzzles(lines, c.side, book, fun ? 1 : opening.moves.length) : []),
      ].map((p) => ({ ...p, side: c.side }))
    })
    queue = pickRound(all, known)
    if (mode === 'mixed') queue.sort(() => Math.random() - 0.5)
    total = queue.length
    firstTry = 0
    $('puzzle').hidden = false
    if (!total) {
      $('puzzle-title').textContent = 'No puzzles'
      $('puzzle-moves').textContent = ''
      $('puzzle-count').textContent = ''
      $('puzzle-options').replaceChildren()
      $('puzzle-next').hidden = $('puzzle-hint').hidden = true
      say('There are no puzzles of this type for these openings and colours. Try another type or colour.')
      return
    }
    present()
    $('puzzle').scrollIntoView({ block: 'nearest' })
  }

  function save(): void {
    localStorage.setItem(CHOSEN_KEY, JSON.stringify(chosen))
    renderChosen()
  }

  function add(name: string, side: 'w' | 'b'): void {
    chosen = [...chosen.filter((c) => c.name !== name), { name, side }]
    save()
  }

  function renderChosen(): void {
    $('puzzle-start').hidden = !chosen.length
    $('chosen-list').replaceChildren(
      ...(chosen.length
        ? chosen.map((c) => {
            const side = h('select', { ariaLabel: `Colour for ${c.name}` }, h('option', { value: 'w' }, 'White'), h('option', { value: 'b' }, 'Black'))
            side.value = c.side
            side.onchange = () => add(c.name, side.value as 'w' | 'b')
            const remove = h('button', { type: 'button', ariaLabel: `Remove ${c.name}`, onclick: () => {
              chosen = chosen.filter((x) => x !== c)
              save()
            } }, '✕')
            return h('li', { className: 'chosen' }, h('span', {}, c.name), side, remove)
          })
        : [h('li', { className: 'empty' }, 'Nothing chosen yet. Pick a starter below or search.')]),
    )
  }

  const item = (name: string, side: 'w' | 'b', note: string) =>
    h('li', {}, h('button', { type: 'button', onclick: () => add(name, side) },
      h('strong', {}, '＋ Add'), h('span', {}, name), h('small', {}, note)))

  $('starter-list').replaceChildren(
    ...STARTERS.filter((s) => find(s.name)).map((s) => item(s.name, s.side, `you play ${colour(s.side)}`)),
  )
  $<HTMLInputElement>('puzzle-search').oninput = () => {
    const query = $<HTMLInputElement>('puzzle-search').value.trim()
    const results = query ? book.search(query, 20) : []
    $('puzzle-results').replaceChildren(
      ...results.map((o) => item(o.name, o.moves.length % 2 ? 'w' : 'b', numbered(o.moves))),
      ...(query && !results.length ? [h('li', { className: 'empty' }, 'No openings match.')] : []),
    )
  }
  $('puzzle-start').onclick = startRound
  $('puzzle-next').onclick = () => {
    queue.shift()
    present()
  }
  $('puzzle-hint').onclick = () => {
    const puzzle = queue[0]
    if (!puzzle || solved) return
    miss()
    hints++
    if (puzzle.kind !== 'move') {
      const buttons = [...$('puzzle-options').querySelectorAll('button')]
      const wrong = buttons.filter((b) => b.textContent !== puzzle.answer && !b.disabled)
      if (hints === 1 && wrong.length > 1) {
        for (const b of wrong.slice(0, wrong.length - 1)) {
          b.disabled = true
          b.classList.add('wrong')
        }
        say('Two wrong names are crossed out.')
      } else {
        buttons.find((b) => b.textContent === puzzle.answer)?.classList.add('right')
        say(`It is the ${puzzle.answer}. Tap it to carry on.`)
      }
      return
    }
    const answer = gameFor(puzzle).move(puzzle.answer)
    showPosition()
    if (hints === 1) {
      board.hint(answer.from, answer.from)
      say('Move the highlighted piece.')
    } else {
      board.hint(answer.from, answer.to)
      say(`The move is ${answer.san}. ${describe(answer)}`)
    }
  }

  renderChosen()
  return {
    /** Adds an opening and starts puzzles on it straight away. */
    practise(name: string, side: 'w' | 'b'): void {
      add(name, side)
      startRound()
    },
  }
}
