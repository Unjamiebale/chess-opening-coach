import { Chess, type Square } from 'chess.js'
import { $, h } from './dom'

/** localStorage key: set once the tutorial has been seen, so it only pops up on the first visit. */
export const TOUR_KEY = 'coach.tour.done'

type Tab = 'play' | 'learn' | 'puzzles' | 'pt' | 'online'

interface Diagram {
  fen: string
  /** Show the legal moves of the piece on this square as dots. */
  movesOf?: Square
  /** Coloured squares: green for good squares, red for a king in check. */
  green?: string[]
  red?: string[]
}

interface Step {
  part: 'Start' | 'The site' | 'Chess'
  title: string
  text: string[]
  tab?: Tab
  diagram?: Diagram
}

const START: Step = {
  part: 'Start',
  title: 'Welcome to Chess Opening Coach',
  text: [
    'This short guide shows you how to use the site. If you are new to chess, it can also teach you the rules.',
    'You can open it again at any time with the ? button at the top.',
  ],
}

const SITE: Step[] = [
  {
    part: 'The site', tab: 'play', title: 'Board: play out any game',
    text: [
      'Tap a piece, then tap one of the highlighted squares to move it. You can play both sides.',
      'As you play, the site names the opening, shows the most common replies and how the other side can answer, and suggests other openings you could have played.',
      'Undo, Redo, Flip and Reset are under the board. “Load a finished game” brings in your own games from Lichess or Chess.com, or a pasted game record (PGN).',
      'When a game ends, the kings light up: green with a crown for the winner, red with # for the loser, and grey with ½ for a draw.',
      'With a keyboard, press Tab until the board is selected, choose a square with the arrow keys and press Enter to pick up a piece, then again to put it down. Screen readers read each move out.',
    ],
  },
  {
    part: 'The site', tab: 'learn', title: 'Learn: study any opening',
    text: [
      'Pick an opening from the starters, the Opening library (sorted by first move and colour), the fun mates, traps and gambits, or search over 3,000 named openings.',
      'Each opening has a theory page: why every move is played, the plans for both sides, when to play it, and what to watch out for.',
      'Study mode steps through the moves. Practise mode asks you to play your side from memory, and the openings you practise come back for review when they are due.',
    ],
  },
  {
    part: 'The site', tab: 'puzzles', title: 'Puzzles: test yourself',
    text: [
      'Find the move: play the next move of an opening. Name the opening: say which opening is on the board. Name the counter: choose a good answer for the other side. Or mix all three.',
      'Choose the openings you want to practise, or let the puzzles cover everything.',
      'Daily puzzles: the puzzle of the day is the same for everyone, and PT picks a second one for you. Solve one a day to keep your streak.',
      'My repertoire: save the lines you play, from the openings book or move by move on the board, and train them. The trainer plays your opponent’s moves and brings each line back when it is due.',
    ],
  },
  {
    part: 'The site', tab: 'pt', title: 'PT: your personal trainer',
    text: [
      'Play games against PT, a chess engine (Stockfish) that adapts to your level. It can warn you right after a big mistake, and you can take moves back or ask for a hint.',
      'After each game PT reviews it: your accuracy, your mistakes and the better moves, and where you left opening theory.',
      'PT can also review your recent Lichess or Chess.com games, and its coach report recommends tactics puzzles and openings to learn.',
    ],
  },
  {
    part: 'The site', tab: 'online', title: 'Online: play a real person',
    text: [
      'Find a match with someone near your PT rating, or make a private room and send its code to a friend. Choose 3+2, 5+3, 10+5, 15+10 or unlimited time.',
      'With PT helpers on, both players get 3 hints from a PT weaker than them. Turn helpers off to play only people who also have them off.',
      'After the game PT reviews it, and the result changes your PT rating.',
    ],
  },
  {
    part: 'The site', title: 'Use it on your phone, even offline',
    text: [
      'On an iPhone, open the site in Safari, tap Share, then “Add to Home Screen”. It then opens like an app.',
      'After the first visit everything works offline, including PT and its puzzles. Only online things need the internet: online games, Lichess statistics and loading your Lichess or Chess.com games.',
    ],
  },
]

const CHESS: Step[] = [
  {
    part: 'Chess', title: 'The board and the goal',
    text: [
      'Chess is played on 8 × 8 squares by two players, White and Black. White always moves first, then the players take turns.',
      'The goal is to checkmate the other king: attack it so that it cannot escape.',
      'Set up the board with a light square in each player’s bottom-right corner. The queen starts on her own colour: the white queen on a light square, the black queen on a dark one.',
    ],
    diagram: { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' },
  },
  {
    part: 'Chess', title: 'The pawn',
    text: [
      'A pawn moves straight forward one square. On its first move it may go two squares.',
      'It captures differently: one square diagonally forward. Here the pawn on e2 can go to e3 or e4, or take the knight on d3.',
      'A pawn that reaches the far end is promoted: it becomes a queen, rook, bishop or knight (almost always a queen).',
    ],
    diagram: { fen: 'k7/8/8/8/8/3n4/4P3/7K w - - 0 1', movesOf: 'e2' },
  },
  {
    part: 'Chess', title: 'The knight',
    text: [
      'The knight moves in an L: two squares one way and one square to the side.',
      'It is the only piece that can jump over other pieces. A knight in the centre reaches eight squares; on the edge only a few, so knights belong in the middle.',
    ],
    diagram: { fen: 'k7/8/8/8/3N4/8/8/7K w - - 0 1', movesOf: 'd4' },
  },
  {
    part: 'Chess', title: 'The bishop',
    text: [
      'The bishop moves any number of squares diagonally, as long as nothing is in the way.',
      'Each bishop stays on one colour for the whole game, so the two bishops work well together.',
    ],
    diagram: { fen: 'k7/8/8/8/3B4/8/8/7K w - - 0 1', movesOf: 'd4' },
  },
  {
    part: 'Chess', title: 'The rook',
    text: [
      'The rook moves any number of squares in a straight line: up, down or sideways.',
      'Rooks are strongest on open files (columns with no pawns) and on the seventh rank, deep in enemy territory.',
    ],
    diagram: { fen: 'k7/8/8/8/3R4/8/8/7K w - - 0 1', movesOf: 'd4' },
  },
  {
    part: 'Chess', title: 'The queen',
    text: [
      'The queen moves like a rook and a bishop together: any number of squares in any straight line or diagonal.',
      'She is the strongest piece. Don’t bring her out too early, though: she gets chased around and you lose time.',
    ],
    diagram: { fen: 'k7/8/8/8/3Q4/8/8/7K w - - 0 1', movesOf: 'd4' },
  },
  {
    part: 'Chess', title: 'The king, check and checkmate',
    text: [
      'The king moves one square in any direction. It may never move onto a square where it could be taken.',
      'When a king is attacked, it is in check, and the player must get out of check at once: move the king, block the attack, or take the attacker.',
      'If there is no way out, it is checkmate and the game is over. This is Fool’s Mate, the quickest one: the black queen checkmates the white king.',
      'If a player is not in check but has no legal move, it is stalemate, and the game is a draw.',
    ],
    diagram: { fen: 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', red: ['e1'] },
  },
  {
    part: 'Chess', title: 'Special moves',
    text: [
      'Castling: the king moves two squares towards a rook, and the rook jumps to the other side of it. Castle kingside (O-O) or queenside (O-O-O). You can castle only if neither piece has moved, nothing is between them, and the king is not in check and doesn’t pass through or land on an attacked square.',
      'En passant: if a pawn moves two squares and lands beside an enemy pawn, that pawn may take it as if it had moved only one square. Only on the very next move.',
      'Here the white king can castle to g1 or c1.',
    ],
    diagram: { fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', movesOf: 'e1', green: ['g1', 'c1'] },
  },
  {
    part: 'Chess', title: 'Reading moves and counting material',
    text: [
      'Files (columns) are a to h and ranks (rows) are 1 to 8, so every square has a name, such as e4.',
      'A move is the piece’s letter and the square: K king, Q queen, R rook, B bishop, N knight, and no letter for a pawn. So 1.e4 means a pawn to e4, and 2.Nf3 a knight to f3. x means a capture, + check and # checkmate.',
      'Rough values help you decide on trades: pawn 1, knight 3, bishop 3, rook 5, queen 9. The king is priceless.',
    ],
    diagram: { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', green: ['e4', 'f3'] },
  },
  {
    part: 'Chess', title: 'How to start a game',
    text: [
      'Take the centre: pawns on e4 and d4 (or e5 and d5) give your pieces room.',
      'Develop: bring out the knights and bishops before moving the same piece twice or bringing out the queen.',
      'Castle early to keep your king safe and bring a rook into play.',
      'That is what every opening on this site is about. The Italian Game below shows all three ideas: centre, development, castling.',
    ],
    diagram: { fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1 b kq - 5 4', green: ['d4', 'e4', 'd5', 'e5'] },
  },
]

/** Every step, for tests. */
export const TOUR = { START, SITE, CHESS }

/** A small picture of a position. */
export function miniBoard(diagram: Diagram): HTMLElement {
  const game = new Chess(diagram.fen)
  const targets = new Set(diagram.movesOf ? game.moves({ square: diagram.movesOf, verbose: true }).map((m) => m.to) : [])
  const board = h('div', { className: 'mini-board', role: 'img' })
  board.setAttribute('aria-label', 'Chess diagram')
  game.board().forEach((row, r) => row.forEach((piece, f) => {
    const square = `${'abcdefgh'[f]}${8 - r}`
    const cell = h('div', { className: `sq ${(r + f) % 2 ? 'dark' : 'light'}` })
    if (diagram.green?.includes(square)) cell.classList.add('good')
    if (diagram.red?.includes(square)) cell.classList.add('check')
    if (diagram.movesOf === square) cell.classList.add('from')
    if (piece) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('viewBox', '0 0 40 40')
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
      use.setAttribute('href', `./pieces/standard.svg#${piece.color}${piece.type}`)
      svg.append(use)
      cell.append(svg)
    }
    if (targets.has(square as Square)) cell.append(h('span', { className: piece ? 'dot capture' : 'dot' }))
    if (f === 0) cell.append(h('span', { className: 'rank' }, String(8 - r)))
    if (r === 7) cell.append(h('span', { className: 'file' }, 'abcdefgh'[f]))
    board.append(cell)
  }))
  return board
}

/** The first-visit guide to the site and to the rules of chess. */
export function setUpTutorial(show: (tab: Tab) => void) {
  const dialog = $<HTMLDialogElement>('tour')
  let steps: Step[] = [START]
  let index = 0

  function close(): void {
    localStorage.setItem(TOUR_KEY, '1')
    if (dialog.open) dialog.close()
    dialog.hidden = true
  }

  function begin(part: Step[]): void {
    steps = part
    index = 0
    render()
  }

  const button = (text: string, onclick: () => void, primary = false) =>
    h('button', { type: 'button', className: primary ? 'primary' : '', onclick }, text)

  function render(): void {
    const step = steps[index]
    if (step.tab) show(step.tab)
    const last = index === steps.length - 1
    const controls = step.part === 'Start'
      ? [button('Show me the site', () => begin(SITE), true), button('Teach me chess', () => begin(CHESS)), button('Skip', close)]
      : [
          index > 0 && button('Back', () => { index--; render() }),
          !last && button('Next', () => { index++; render() }, true),
          last && step.part === 'The site' && button('Teach me chess', () => begin(CHESS), true),
          last && step.part === 'Chess' && button('Go to Learn', () => { close(); show('learn') }, true),
          last && step.part === 'Chess' && button('Play PT', () => { close(); show('pt') }),
          button(last ? 'Done' : 'Close', close),
        ]
    $('tour-body').replaceChildren(
      h('p', { className: 'tour-part' }, step.part === 'Start' ? 'Guide' : `${step.part} · ${index + 1} of ${steps.length}`),
      h('h2', { id: 'tour-title' }, step.title),
      ...(step.diagram ? [miniBoard(step.diagram)] : []),
      ...step.text.map((p) => h('p', {}, p)),
      h('div', { className: 'row tour-controls' }, ...controls.filter((c): c is HTMLButtonElement => !!c)),
    )
    const first = $('tour-body').querySelector<HTMLButtonElement>('.tour-controls .primary')
    first?.focus()
  }

  function open(): void {
    begin([START])
    dialog.hidden = false
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    }
  }

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    close()
  })
  $('tab-help').onclick = open
  if (!localStorage.getItem(TOUR_KEY)) open()
  return { open }
}
