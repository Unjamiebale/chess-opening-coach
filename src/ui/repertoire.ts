// My repertoire (Puzzles tab): build the lines you play from the openings book or move by move,
// then train them. The trainer plays your opponent's moves; you answer with your repertoire move.
import { Chess } from 'chess.js'
import type { Book, Opening } from '../openings/book'
import {
  addLine, addMany, dueLines, lineKey, loadLineProgress, loadRepertoire, movesAfter, recordLine, removeLine, saveRepertoire,
  sorted, type Conflict, type Side,
} from '../trainer/repertoire'
import { Board } from './board'
import { numbered } from './describe'
import { $, h } from './dom'

const SIDE_KEY = 'coach.repertoire.side'
const MAX_VARIATIONS = 60
const DAY = 24 * 60 * 60 * 1000

const colour = (side: Side) => (side === 'w' ? 'White' : 'Black')
const moveName = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'} ${san}`

export function setUpRepertoire(book: Book) {
  const rep = loadRepertoire()
  let side: Side = localStorage.getItem(SIDE_KEY) === 'b' ? 'b' : 'w'
  let mode: 'idle' | 'build' | 'drill' = 'idle'
  // Building: the moves on the board. Training: the line, how far you are, and whether it was clean.
  let moves: string[] = []
  let queue: string[][] = []
  let drill: { line: string[]; ply: number; clean: boolean; done: boolean } | undefined
  let timer: number | undefined

  const status = (text: string) => ($('rep-status').textContent = text)
  const replay = (line: string[]) => {
    const game = new Chess()
    for (const san of line) game.move(san)
    return game
  }

  const board = new Board($('rep-board'), (from, to, promotion) => {
    const game = replay(mode === 'drill' && drill ? drill.line.slice(0, drill.ply) : moves)
    let san: string
    try {
      san = game.move({ from, to, promotion }).san
    } catch {
      return show()
    }
    if (mode === 'build') buildMove(san)
    else if (mode === 'drill') drillMove(san)
    else {
      // Tapping a move with nothing started begins a new line.
      setMode('build')
      moves = []
      buildMove(san)
    }
  })

  function show(): void {
    const line = mode === 'drill' && drill ? drill.line.slice(0, drill.ply) : moves
    const game = replay(line)
    board.show(game.fen(), game.history({ verbose: true }).at(-1), game)
    $('rep-moves').textContent = line.length ? numbered(line) : ''
  }

  function setMode(next: typeof mode): void {
    mode = next
    clearTimeout(timer)
    $('rep-build-buttons').hidden = next !== 'build'
    $('rep-drill-buttons').hidden = next !== 'drill'
    $('rep-title').textContent = next === 'build' ? `Add a line as ${colour(side)}` : next === 'drill' ? `Training your ${colour(side)} lines` : 'My repertoire'
    board.orient(side)
  }

  // ---- The list ----

  function nameOf(line: string[]): string {
    return book.identify(line).opening?.name ?? 'Unnamed line'
  }

  function render(): void {
    $<HTMLSelectElement>('rep-side').value = side
    const lines = sorted(rep[side])
    const progress = new Map(loadLineProgress().map((p) => [p.name, p]))
    const now = Date.now()
    const due = dueLines(rep, side, loadLineProgress(), now).length
    $('rep-summary').textContent = lines.length
      ? `${lines.length} line${lines.length === 1 ? '' : 's'} as ${colour(side)}. ${due ? `${due} to train now.` : 'All trained for now.'}`
      : `No lines as ${colour(side)} yet. Add an opening from the book below, or add a line on the board.`
    $<HTMLButtonElement>('rep-train').disabled = !lines.length
    $('rep-lines').replaceChildren(...lines.map((line) => {
      const p = progress.get(lineKey(side, line))
      const when = !p ? 'New' : p.due <= now ? 'Due now' : `Due in ${Math.max(1, Math.round((p.due - now) / DAY))} day${Math.round((p.due - now) / DAY) > 1 ? 's' : ''}`
      return h('li', {},
        h('span', {}, h('strong', {}, nameOf(line)), h('br'), numbered(line)),
        h('span', { className: 'row' },
          h('button', { type: 'button', onclick: () => edit(line) }, 'Edit'),
          h('button', { type: 'button', className: 'link', onclick: () => {
            if (!confirm(`Remove ${nameOf(line)} (${numbered(line)}) from your repertoire?`)) return
            removeLine(rep, side, line)
            saveRepertoire(rep)
            render()
          } }, 'Remove')),
        h('small', {}, when))
    }))
  }

  // ---- Adding lines ----

  /** Adds one line, asking before it replaces a move you already play. Returns what happened. */
  function addOne(line: string[], lineSide: Side): string {
    let result = addLine(rep, lineSide, line)
    if (result.conflict) {
      const c: Conflict = result.conflict
      const ok = confirm(`You already play ${moveName(c.ply, c.yours)} in this position. Replace it with ${moveName(c.ply, c.theirs)}? The lines with ${c.yours} will be removed.`)
      if (!ok) return `Not added: you already play ${moveName(c.ply, c.yours)} there.`
      result = addLine(rep, lineSide, line, true)
    }
    saveRepertoire(rep)
    render()
    if (!result.added) return 'That line is already in your repertoire.'
    return result.removed ? `Line added. ${result.removed} line${result.removed === 1 ? '' : 's'} with your old move removed.` : 'Line added.'
  }

  /** Adds an opening (and its named variations) for one side. Used from the book search and from Learn. */
  function addOpening(opening: Opening, openingSide: Side, variations: boolean): string {
    if (!variations) return addOne(opening.moves, openingSide)
    const lines = [opening.moves, ...book.variations(opening).sort((a, b) => a.moves.length - b.moves.length).slice(0, MAX_VARIATIONS).map((v) => v.moves)]
    const { added, skipped } = addMany(rep, openingSide, lines)
    saveRepertoire(rep)
    render()
    const note = skipped ? ` ${skipped} variation${skipped === 1 ? '' : 's'} skipped because ${skipped === 1 ? 'it plays' : 'they play'} a different move of yours from one you already have; add ${skipped === 1 ? 'it' : 'them'} on the board to choose.` : ''
    return added ? `Added ${added} line${added === 1 ? '' : 's'} of the ${opening.name} as ${colour(openingSide)}.${note}` : `Nothing new to add from the ${opening.name}.${note}`
  }

  function search(): void {
    const query = $<HTMLInputElement>('rep-search').value.trim()
    const seen = new Set<string>()
    const found = query.length < 2 ? [] : book.search(query, 80).filter((o) => !seen.has(o.name) && !!seen.add(o.name)).slice(0, 15)
    $('rep-results').replaceChildren(...found.map((o) => h('li', {}, h('button', {
      type: 'button',
      onclick: () => ($('rep-add-status').textContent = addOpening(o, side, $<HTMLInputElement>('rep-variations').checked)),
    }, h('span', { className: 'eco' }, o.eco), h('span', {}, `Add ${o.name}`), h('small', {}, numbered(o.moves))))))
  }

  // ---- Building on the board ----

  function startBuild(start: string[] = []): void {
    stopDrill()
    setMode('build')
    moves = [...start]
    show()
    guide()
    $('rep-board').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  function edit(line: string[]): void {
    startBuild(line)
    status('Play on from here, or press Undo to go back and try a different move. Then press Save this line.')
  }

  function guide(): void {
    const yours = moves.length % 2 === (side === 'w' ? 0 : 1)
    const known = movesAfter(rep, side, moves)
    if (yours) status(known.length ? `You play ${known[0]} here. Play it, or a different move to replace it.` : `Your move as ${colour(side)}: play the move you want in your repertoire.`)
    else status(known.length ? `Your opponent's moves you have prepared for: ${known.join(', ')}. Play one of them, or a new one.` : 'Now play a move for your opponent.')
  }

  function buildMove(san: string): void {
    moves.push(san)
    show()
    guide()
  }

  // ---- Training ----

  function train(): void {
    stopDrill()
    const now = Date.now()
    queue = dueLines(rep, side, loadLineProgress(), now)
    if (!queue.length) {
      // Nothing due: train everything, soonest due first.
      const due = new Map(loadLineProgress().map((p) => [p.name, p.due]))
      queue = [...rep[side]].sort((a, b) => (due.get(lineKey(side, a)) ?? 0) - (due.get(lineKey(side, b)) ?? 0))
      if (!queue.length) return
    }
    setMode('drill')
    $('rep-board').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    nextLine()
  }

  function nextLine(): void {
    const line = queue.shift()
    if (!line) {
      drill = undefined
      setMode('idle')
      show()
      status('All your lines are trained for now. Well done!')
      render()
      return
    }
    drill = { line, ply: 0, clean: true, done: false }
    $<HTMLButtonElement>('rep-show').disabled = false
    show()
    $('rep-title').textContent = `Training: ${nameOf(line)}`
    opponentTurn()
  }

  function opponentTurn(): void {
    const d = drill!
    if (d.ply % 2 === (side === 'w' ? 0 : 1)) {
      status(d.ply === 0 ? `You are ${colour(side)}. Your first move?` : 'Your move.')
      return
    }
    status('Your opponent is moving…')
    timer = setTimeout(() => {
      if (drill !== d) return
      d.ply++
      show()
      status('Your move.')
    }, 500)
  }

  function drillMove(san: string): void {
    const d = drill
    if (!d || d.done) return show()
    if (d.ply % 2 !== (side === 'w' ? 0 : 1)) return show()
    if (san !== d.line[d.ply]) {
      d.clean = false
      show()
      status(`${san} is not your repertoire move here. Try again, or press Show me.`)
      return
    }
    d.ply++
    show()
    if (d.ply >= d.line.length) {
      d.done = true
      $<HTMLButtonElement>('rep-show').disabled = true
      const next = recordLine(side, d.line, d.clean)
      const days = Math.round((next.due - Date.now()) / DAY)
      status(d.clean
        ? `Line complete with no mistakes. It comes back in ${days} day${days === 1 ? '' : 's'}.${queue.length ? ` ${queue.length} more to go.` : ''}`
        : `Line complete. It stays on your list to train again.${queue.length ? ` ${queue.length} more to go.` : ''}`)
      render()
      return
    }
    opponentTurn()
  }

  function showMe(): void {
    const d = drill
    if (!d || d.done || d.ply % 2 !== (side === 'w' ? 0 : 1)) return
    d.clean = false
    const game = replay(d.line.slice(0, d.ply))
    const move = game.move(d.line[d.ply])
    board.hint(move.from, move.to)
    status(`Your move here is ${move.san}. Play it on the board.`)
  }

  function stopDrill(): void {
    clearTimeout(timer)
    drill = undefined
    queue = []
  }

  // ---- Wiring ----

  $<HTMLSelectElement>('rep-side').onchange = () => {
    side = $<HTMLSelectElement>('rep-side').value === 'b' ? 'b' : 'w'
    localStorage.setItem(SIDE_KEY, side)
    stopDrill()
    setMode('idle')
    moves = []
    show()
    status('')
    render()
  }
  $('rep-train').onclick = train
  $('rep-build').onclick = () => startBuild()
  $('rep-undo').onclick = () => {
    moves.pop()
    show()
    guide()
  }
  $('rep-clear').onclick = () => startBuild()
  $('rep-save').onclick = () => status(addOne(moves, side))
  $('rep-done').onclick = () => {
    setMode('idle')
    status('')
  }
  $('rep-show').onclick = showMe
  $('rep-next').onclick = nextLine
  $('rep-stop').onclick = () => {
    stopDrill()
    setMode('idle')
    show()
    status('Training stopped.')
    render()
  }
  $('rep-search').oninput = search

  setMode('idle')
  show()
  render()
  status('Press Train my lines, or add lines from the book below or by playing moves on the board.')

  return {
    /** Adds an opening from Learn, for the side being studied, with its named variations. */
    addFromLearn(opening: Opening, openingSide: Side): string {
      const message = addOpening(opening, openingSide, true)
      if (openingSide === side) render()
      return message
    },
  }
}
