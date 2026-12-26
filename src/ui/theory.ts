import { Chess } from 'chess.js'
import type { Book, Opening } from '../openings/book'
import { lessonLine, noteFor, plain, theoryFor } from '../theory'
import { $, h } from './dom'

const colour = (side: 'w' | 'b') => (side === 'w' ? 'White' : 'Black')
const label = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'} ${san}`

/** Fills the theory page for an opening. */
const STUDY = 'coach.learn.study'

export function renderTheory(
  book: Book,
  opening: Opening,
  preview: (moves: string[], text: string) => void,
  open: (opening: Opening) => void,
): void {
  const theory = theoryFor(opening.name)
  const line = lessonLine(opening, theory)
  const page = $('theory')
  page.hidden = false

  const section = (title: string, ...body: (Node | string | false)[]) => h('section', {}, h('h3', {}, title), ...body)
  const list = (items: string[]) => h('ul', {}, ...items.map((text) => h('li', {}, text)))

  const moves = h('ol', { className: 'move-notes' },
    ...line.map((san, i) => {
      const note = noteFor(line, i, theory)
      const game = new Chess()
      for (const m of line.slice(0, i + 1)) game.move(m)
      return h('li', { className: i >= opening.moves.length ? 'beyond' : '' },
        h('button', { type: 'button', onclick: () => preview(line.slice(0, i + 1), `${label(i, san)}: ${note.text}`) }, label(i, san)),
        h('span', {}, note.text),
        note.auto && h('small', {}, ' (automatic note)'))
    }))

  // A name the book only has with more after a comma links to its shortest line.
  const linked = (name: string) => book.openings.find((o) => plain(o.name) === plain(name))
    ?? book.openings.filter((o) => plain(o.name).startsWith(`${plain(name)},`)).sort((a, b) => a.moves.length - b.moves.length)[0]

  const parts: (Node | string | false | undefined)[] = [
    h('h2', {}, theory ? `About the ${theory.title}` : opening.name),
    theory !== undefined && h('p', { className: 'tags' }, `${theory.style} · chosen by ${colour(theory.side)}`),
    h('p', {}, theory?.summary ?? 'There is no written guide for this opening yet. The move notes below are worked out automatically from the position.'),
    theory !== undefined && opening.name !== theory.title && h('p', { className: 'muted' }, `${opening.name} is a version of the ${theory.title}, so this page covers the whole family.`),
    section('Move by move',
      h('p', { className: 'muted' }, line.length > opening.moves.length
        ? `The first ${opening.moves.length} moves are the ${opening.name}; the rest show a typical way the game continues. Tap a move to see it on the board.`
        : 'Tap a move to see it on the board.'),
      moves),
    !!theory && section('The ideas',
      h('h4', {}, 'White’s plans'), list(theory.white),
      h('h4', {}, 'Black’s plans'), list(theory.black)),
    !!theory && section('When to play it', h('p', {}, theory.when)),
    !!theory && section(theory.side === 'w' ? 'Play it against' : 'Play it against (what your opponent does)',
      h('ul', { className: 'against' }, ...theory.against.map((a) => {
        const target = linked(a.name)
        return h('li', {},
          target ? h('button', { type: 'button', className: 'link', onclick: () => open(target) }, a.name) : h('strong', {}, a.name),
          h('span', {}, ` — ${a.why}`))
      }))),
    !!theory && section('Watch out for', list(theory.watch)),
    ...(theory?.depth ?? []).map((d) => section(d.title, h('p', {}, d.text))),
  ]
  // The study page can be folded away; it stays folded for the next opening too.
  const [title, ...body] = parts.filter((part): part is Node | string => !!part)
  const fold = h('details', { className: 'study', open: localStorage.getItem(STUDY) !== 'closed' },
    h('summary', {}, title), ...body)
  fold.addEventListener('toggle', () => localStorage.setItem(STUDY, fold.open ? 'open' : 'closed'))
  page.replaceChildren(fold)
}
