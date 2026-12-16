import { Chess } from 'chess.js'
import type { Book, Opening } from '../openings/book'
import { FUN_LINES, type FunLine } from '../openings/fun'
import { buildPuzzles, linesFor, pickRound, type Puzzle } from '../trainer/puzzles'
import { Board } from './board'
import { describe, numbered } from './describe'
import { $, h } from './dom'

const CHOSEN_KEY = 'coach.puzzleOpenings'
const KNOWN_KEY = 'coach.puzzleKnown'

interface Choice {
  name: string
  side: 'w' | 'b'
}

const STARTERS: Choice[] = [
  { name: 'Italian Game', side: 'w' },
  { name: "Queen's Gambit", side: 'w' },
  { name: 'Sicilian Defense', side: 'b' },
  { name: 'French Defense', side: 'b' },
  { name: 'Caro-Kann Defense', side: 'b' },
]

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
  let queue: (Puzzle & { side: 'w' | 'b' })[] = []
  let total = 0
  let firstTry = 0
  let missed = false
  let solved = false
  let hints = 0

  const find = (name: string): Opening | FunLine | undefined =>
    FUN_LINES.find((o) => o.name === name) ?? book.openings.find((o) => o.name === name)

  const board = new Board($('puzzle-board'), (from, to, promotion) => {
    const puzzle = queue[0]
    if (!puzzle || solved) return showPosition()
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
    solved = true
    if (!missed) {
      firstTry++
      known[puzzle.key] = (known[puzzle.key] ?? 0) + 1
      localStorage.setItem(KNOWN_KEY, JSON.stringify(known))
    }
    board.show(game.fen(), move)
    say(`Correct! ${describe(move)}`)
    $('puzzle-next').hidden = false
    $('puzzle-hint').hidden = true
  })

  const say = (text: string) => ($('puzzle-feedback').textContent = text)

  function gameFor(puzzle: Puzzle): Chess {
    const game = new Chess()
    for (const san of puzzle.before) game.move(san)
    return game
  }

  function showPosition(): void {
    const game = gameFor(queue[0])
    board.show(game.fen(), game.history({ verbose: true }).at(-1))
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

  function present(): void {
    const puzzle = queue[0]
    missed = false
    solved = false
    hints = 0
    $('puzzle-next').hidden = true
    $('puzzle-hint').hidden = !puzzle
    if (!puzzle) {
      $('puzzle-title').textContent = 'Round complete'
      $('puzzle-moves').textContent = `You got ${firstTry} of ${total} right first time.`
      $('puzzle-count').textContent = ''
      say('Press Start puzzles for another round.')
      return
    }
    board.orient(puzzle.side)
    showPosition()
    $('puzzle-title').textContent = `${puzzle.side === 'w' ? 'White' : 'Black'} to move: ${puzzle.line}`
    $('puzzle-moves').textContent = puzzle.before.length ? `So far: ${numbered(puzzle.before)}` : 'Make the first move.'
    $('puzzle-count').textContent = `${queue.length} left`
    say('Tap the move you would play.')
  }

  function startRound(): void {
    const all = chosen.flatMap((c) => {
      const opening = find(c.name)
      return opening
        ? buildPuzzles('side' in opening ? [opening] : linesFor(opening, book.openings), c.side).map((p) => ({ ...p, side: c.side }))
        : []
    })
    queue = pickRound(all, known) as typeof queue
    total = queue.length
    firstTry = 0
    $('puzzle').hidden = false
    if (!total) {
      $('puzzle-title').textContent = 'No puzzles'
      $('puzzle-moves').textContent = ''
      $('puzzle-count').textContent = ''
      $('puzzle-next').hidden = $('puzzle-hint').hidden = true
      say('These openings have no moves for the colour you picked. Change the colour.')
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
    ...STARTERS.filter((s) => find(s.name)).map((s) => item(s.name, s.side, `you play ${s.side === 'w' ? 'White' : 'Black'}`)),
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
    const answer = gameFor(puzzle).move(puzzle.answer)
    showPosition()
    if (++hints === 1) {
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
