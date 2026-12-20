import { Chess } from 'chess.js'
import { Engine, fromUci, moveForRating } from '../coach/engine'
import { addGame, advise, LEVELS, loadProfile, marginOf, marginWords, ratingAfter, record, saveProfile, summarise } from '../coach/profile'
import { describeMistake, explainCause, finalScore, forWhite, materialLead, reviewGame, type GameReview, type PositionEval } from '../coach/review'
import { pickTactic, solves, THEME_NAMES, toTactics, type Tactic, type TacticsData } from '../coach/tactics'
import { exampleStart, LESSONS } from '../coach/lessons'
import { newTalk, talkAboutMyMove, talkAboutYourMove, type TalkState } from '../coach/talk'
import { dayOf, finish as finishDaily, firstTry, loadDaily, ptPuzzle, saveDaily, universalPuzzle, weakTheme, type Daily } from '../coach/daily'
import { resultFor, saveToHistory } from '../coach/history'
import { chessComGames, lichessGames, type ImportedGame } from '../import/games'
import type { Book, Opening } from '../openings/book'
import { Board } from './board'
import { $, h } from './dom'

const CURRENT = 'coach.pt.current'
const WARN = 'coach.pt.warn'
const TALK = 'coach.pt.talk'

type Mode = 'game' | 'review' | 'tactic' | 'lesson'
interface Reviewed { review: GameReview; moves: string[]; evals: PositionEval[]; title: string }

const colour = (side: 'w' | 'b') => (side === 'w' ? 'White' : 'Black')
const moveNumber = (ply: number) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '...' : '.'}`

function replay(moves: string[], count = moves.length): Chess {
  const game = new Chess()
  for (const san of moves.slice(0, count)) game.move(san)
  return game
}

export function setUpPt(
  book: Book,
  learn: (opening: Opening, side: 'w' | 'b') => void,
  openingPuzzles: (name: string, side: 'w' | 'b') => void,
  /** Brings the PT tab to the front (for the daily puzzles card in the Puzzles tab). */
  focus: () => void = () => {},
) {
  const engine = new Engine()
  const profile = loadProfile()
  let mode: Mode = 'game'

  // The game against PT.
  let color: 'w' | 'b' = 'w'
  let moves: string[] = []
  let evals: (Promise<PositionEval> | undefined)[] = []
  let over = true
  let busy = false
  let gameId = 0
  // What PT says during the game: its comments on your last move wait to be shown with its reply.
  let talk: TalkState = newTalk()
  let yourTalk: string[] = []
  const talking = () => $<HTMLInputElement>('pt-talk').checked

  // The game being reviewed, and the puzzle being solved.
  let reviewed: Reviewed | undefined
  let tactics: Tactic[] | undefined
  let tactic: { t: Tactic; step: number; theme: string; recorded: boolean; game: Chess; daily?: Daily } | undefined

  const board = new Board($('pt-board'), (from, to, promotion) => {
    const uci = from + to + (promotion ?? '')
    if (mode === 'game') playerMove(uci)
    else if (mode === 'tactic') tacticMove(uci)
    else if (mode === 'lesson') lessonMove(uci)
    else show()
  })

  const status = (text: string) => ($('pt-status').textContent = text)
  const say = (text: string) => ($('pt-say').textContent = text)

  function setMode(next: Mode): void {
    mode = next
    $('pt-game').hidden = next !== 'game'
    $('pt-review').hidden = next !== 'review'
    $('pt-tactic').hidden = next !== 'tactic'
    $('pt-lesson').hidden = next !== 'lesson'
  }

  function show(): void {
    if (mode === 'game') {
      const game = replay(moves)
      board.orient(color)
      board.show(game.fen(), game.history({ verbose: true }).at(-1), game)
      $<HTMLButtonElement>('pt-takeback').disabled = over || busy || !moves.some((_, i) => i % 2 === (color === 'w' ? 0 : 1))
      $<HTMLButtonElement>('pt-resign').disabled = over
      $<HTMLButtonElement>('pt-hint').disabled = over || busy
    } else if (mode === 'tactic' && tactic) {
      board.show(tactic.game.fen(), tactic.game.history({ verbose: true }).at(-1))
    } else if (mode === 'lesson' && lesson) {
      board.show(lesson.game.fen(), lesson.game.history({ verbose: true }).at(-1), lesson.game)
    }
  }

  // ---- Playing PT ----

  function evalAt(index: number): Promise<PositionEval> {
    const cached = evals[index]
    if (cached) return cached
    const position = replay(moves, index)
    const work = (async (): Promise<PositionEval> => {
      if (position.isGameOver()) return { score: finalScore(position) }
      const result = await engine.search(position.fen(), { movetime: 150 })
      const line = result.lines[0] ?? {}
      return { score: forWhite({ cp: line.cp, mate: line.mate }, position.turn()), best: result.best }
    })()
    evals[index] = work
    work.catch(() => {
      if (evals[index] === work) evals[index] = undefined
    })
    return work
  }

  function saveCurrent(): void {
    localStorage.setItem(CURRENT, JSON.stringify({ color, moves }))
  }

  function newGame(): void {
    const choice = $<HTMLSelectElement>('pt-colour').value
    color = choice === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : (choice as 'w' | 'b')
    moves = []
    evals = []
    over = false
    busy = false
    gameId++
    talk = newTalk()
    yourTalk = []
    profile.started = true
    saveProfile(profile)
    renderReport()
    saveCurrent()
    setMode('game')
    say(`New game. You play ${colour(color)}. PT plays at about ${profile.rating}.`)
    show()
    if (color === 'b') void ptMove(gameId)
    else {
      status('Your move.')
      void evalAt(0).catch(() => {})
    }
  }

  function playerMove(uci: string): void {
    const game = replay(moves)
    const move = over || busy || game.turn() !== color ? undefined : fromUci(game.fen(), uci)
    if (!move) return show()
    moves.push(move.san)
    saveCurrent()
    say('')
    show()
    void afterPlayer(gameId)
  }

  async function afterPlayer(id: number): Promise<void> {
    const ply = moves.length - 1
    yourTalk = []
    try {
      const warn = $<HTMLInputElement>('pt-warn').checked
      if (warn || talking()) {
        busy = true
        status('PT is thinking…')
        const known: PositionEval[] = []
        known[ply] = await evalAt(ply)
        known[ply + 1] = await evalAt(ply + 1)
        if (id !== gameId) return
        const last = reviewGame(moves.slice(0, ply + 1), known, color).moves.at(-1)
        const warned = warn && last?.kind === 'blunder' && !!last.cause
        if (warned) yourTalk.push(`Careful, ${last!.san} is a big mistake. ${explainCause(last!.cause!)} Press Take back to try another move.`)
        if (talking()) yourTalk.push(...talkAboutYourMove({ moves, color, book, state: talk, review: last, after: known[ply + 1], warned }))
        if (yourTalk.length) say(`PT: ${yourTalk.join(' ')}`)
      } else {
        void evalAt(ply).catch(() => {})
        void evalAt(ply + 1).catch(() => {})
      }
    } catch (error) {
      if (id === gameId) engineFailed(error)
      return
    }
    if (replay(moves).isGameOver()) return finish()
    await ptMove(id)
  }

  async function ptMove(id: number): Promise<void> {
    busy = true
    status('PT is thinking…')
    show()
    try {
      const fen = replay(moves).fen()
      const uci = await moveForRating(engine, fen, profile.rating)
      if (id !== gameId) return
      const move = fromUci(fen, uci)
      if (!move) throw new Error('The engine chose an illegal move.')
      moves.push(move.san)
      saveCurrent()
      busy = false
      show()
      if (replay(moves).isGameOver()) return finish()
      if (talking()) {
        const after = await evalAt(moves.length).catch(() => undefined)
        if (id !== gameId) return
        const mine = talkAboutMyMove({ moves, color, book, state: talk, after })
        // If both moves changed the opening's name, only the latest name is worth saying.
        const named = (line: string) => line.startsWith('This is the ')
        const yours = mine.some(named) ? yourTalk.filter((line) => !named(line)) : yourTalk
        say(`PT: ${[...yours, ...mine].join(' ')}`)
        yourTalk = []
      } else void evalAt(moves.length).catch(() => {})
      status('Your move.')
    } catch (error) {
      if (id === gameId) engineFailed(error)
    } finally {
      if (id === gameId) {
        busy = false
        show()
      }
    }
  }

  function engineFailed(error: unknown): void {
    busy = false
    status(error instanceof Error ? `${error.message} PT needs iOS 16 or later, or a recent browser.` : 'Something went wrong.')
  }

  function takeBack(): void {
    if (over || busy) return
    const lastIsPt = replay(moves).turn() === color
    moves = moves.slice(0, moves.length - (lastIsPt ? 2 : 1))
    evals = evals.slice(0, moves.length + 1)
    gameId++
    saveCurrent()
    say('Move taken back. Your move.')
    show()
    if (replay(moves).turn() !== color) void ptMove(gameId)
  }

  async function hint(): Promise<void> {
    if (over || busy) return
    status('Looking for the best move…')
    try {
      const best = (await evalAt(moves.length)).best
      const move = best ? fromUci(replay(moves).fen(), best) : undefined
      if (move) {
        board.hint(move.from, move.to)
        say(`PT suggests ${move.san}.`)
      }
      status('Your move.')
    } catch (error) {
      engineFailed(error)
    }
  }

  async function finish(resigned = false): Promise<void> {
    if (over) return
    over = true
    const id = ++gameId
    busy = false
    localStorage.removeItem(CURRENT)
    const game = replay(moves)
    const score = resigned ? 0 : game.isCheckmate() ? (game.turn() === color ? 0 : 1) : 0.5
    const result = resigned ? 'You resigned.' : game.isCheckmate() ? (score ? 'Checkmate. You won!' : 'Checkmate. PT won.') : 'The game is a draw.'
    show()
    saveToHistory({
      id: `pt-${Date.now()}`, date: Date.now(), kind: 'pt', color, result: resultFor(color, score), how: howEnded(game, resigned),
      you: profile.rating, opponent: profile.rating, moves: [...moves],
    })
    status(`${result} PT is reviewing the game…`)
    try {
      const all = await Promise.all(moves.map((_, i) => i).concat(moves.length).map(evalAt))
      if (id !== gameId) return
      const review = reviewGame(moves, all, color, book)
      const before = profile.rating
      const played = profile.games.filter((g) => g.source === 'pt').length
      // A crushing win or loss moves the rating more; a narrow one less.
      const margin = score === 0.5 ? 1 : decisiveMargin(moves, color, review, all, game, score === 1)
      profile.rating = ratingAfter(profile.rating, profile.rating, score, played, margin)
      addGame(profile, summarise(review, `pt-${Date.now()}`, 'pt', score))
      saveProfile(profile)
      const change = profile.rating - before
      const why = score === 0.5 ? '' : ` ${marginWords(margin, score === 1)}`
      showReview({ review, moves, evals: all, title: `${result} Your rating is now about ${profile.rating} (${change >= 0 ? '+' : ''}${change}).${why}` })
      renderReport()
    } catch (error) {
      engineFailed(error)
    }
  }

  function howEnded(game: Chess, resigned: boolean): string {
    if (resigned) return 'by resignation'
    if (game.isCheckmate()) return 'by checkmate'
    if (game.isStalemate()) return 'by stalemate'
    if (game.isThreefoldRepetition()) return 'by repetition'
    if (game.isInsufficientMaterial()) return 'with too little material to mate'
    return 'by the 50-move rule'
  }

  /** How one-sided a decisive game was. */
  function decisiveMargin(gameMoves: string[], side: 'w' | 'b', yours: GameReview, all: PositionEval[], end: Chess, won: boolean): number {
    const theirs = reviewGame(gameMoves, all, side === 'w' ? 'b' : 'w')
    const blunders = (r: GameReview) => r.moves.filter((m) => m.kind === 'blunder').length
    const winner = won ? side : side === 'w' ? 'b' : 'w'
    return marginOf({
      winnerAccuracy: (won ? yours : theirs).accuracy,
      loserBlunders: blunders(won ? theirs : yours),
      materialLead: materialLead(end, winner),
      moves: Math.ceil(gameMoves.length / 2),
    })
  }

  /** Engine scores for every position of a game, for a review. */
  async function evaluateAll(gameMoves: string[], progress: (ply: number) => void): Promise<PositionEval[]> {
    const all: PositionEval[] = []
    const position = new Chess()
    for (let ply = 0; ply <= gameMoves.length; ply++) {
      progress(ply)
      if (position.isGameOver()) all.push({ score: finalScore(position) })
      else {
        const result = await engine.search(position.fen(), { movetime: 100 })
        const line = result.lines[0] ?? {}
        all.push({ score: forWhite({ cp: line.cp, mate: line.mate }, position.turn()), best: result.best })
      }
      if (ply < gameMoves.length) position.move(gameMoves[ply])
    }
    return all
  }

  /** The last online game PT reviewed, shown when you ask to see it. */
  let lastOnline: Reviewed | undefined

  /** After an online game: PT reviews it, and the result changes your rating. Returns what to tell you. */
  async function reviewLive(gameMoves: string[], side: 'w' | 'b', score: number, opponent: number, title: string, progress: (text: string) => void): Promise<string> {
    const all = await evaluateAll(gameMoves, (ply) => progress(`${title} PT is reviewing the game: move ${Math.floor(ply / 2) + 1} of ${Math.ceil(gameMoves.length / 2)}…`))
    const review = reviewGame(gameMoves, all, side, book)
    const end = replay(gameMoves)
    const margin = score === 0.5 ? 1 : decisiveMargin(gameMoves, side, review, all, end, score === 1)
    const before = profile.rating
    const played = profile.games.filter((g) => g.source === 'pt' || g.source === 'online').length
    profile.rating = ratingAfter(profile.rating, opponent, score, played, margin)
    addGame(profile, summarise(review, `online-${Date.now()}`, 'online', score))
    saveProfile(profile)
    const change = profile.rating - before
    const why = score === 0.5 ? '' : ` ${marginWords(margin, score === 1)}`.trimEnd()
    const summary = `${title} Your rating is now about ${profile.rating} (${change >= 0 ? '+' : ''}${change}).${why}`
    lastOnline = { review, moves: gameMoves, evals: all, title: summary }
    renderReport()
    return summary
  }

  // ---- Reviewing a game ----

  function showReview(game: Reviewed): void {
    reviewed = game
    setMode('review')
    const { review } = game
    const count = (kind: string) => review.moves.filter((m) => m.kind === kind).length
    const parts = [
      game.title,
      `Accuracy ${review.accuracy}%: ${count('blunder')} blunders, ${count('mistake')} mistakes and ${count('inaccuracy')} inaccuracies.`,
      review.opening ? `Opening: ${review.opening}.` : '',
      review.leftBook ? `You left known theory at move ${moveNumber(review.leftBook.ply)} ${review.leftBook.played}; the usual moves were ${review.leftBook.book.join(', ')}.` : '',
    ]
    $('pt-review-summary').textContent = parts.filter(Boolean).join(' ')
    const opening = review.opening ? book.openings.find((o) => o.name === review.opening) : undefined
    $('pt-review-learn').hidden = !opening
    $('pt-review-learn').onclick = () => opening && learn(opening, review.color)
    const flagged = review.moves.filter((m) => m.kind)
    $('pt-mistakes').replaceChildren(...(flagged.length
      ? flagged.map((m) => h('li', { className: m.kind }, h('button', { type: 'button', onclick: () => showMistake(m.ply) },
        h('strong', {}, `${moveNumber(m.ply)} ${m.san}`), h('span', {}, describeMistake(m)), h('small', {}, `${m.phase}`))))
      : [h('li', { className: 'empty' }, 'No mistakes found. Well played!')]))
    board.orient(review.color)
    showFinal()
  }

  function showFinal(): void {
    if (!reviewed) return
    const game = replay(reviewed.moves)
    board.show(game.fen(), game.history({ verbose: true }).at(-1), game)
  }

  function showMistake(ply: number): void {
    if (!reviewed) return
    const entry = reviewed.review.moves.find((m) => m.ply === ply)!
    const game = replay(reviewed.moves, ply)
    board.show(game.fen(), game.history({ verbose: true }).at(-1), game)
    const best = reviewed.evals[ply]?.best
    const move = best ? fromUci(game.fen(), best) : undefined
    if (move) board.hint(move.from, move.to)
    $('pt-review-move').textContent = `Move ${moveNumber(ply)} ${describeMistake(entry)} The highlighted squares show the better move.`
    $('pt-board').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  // ---- Lessons: the idea behind a theme, with examples to try, before its puzzles ----

  let lesson: { theme: string; index: number; step: number; game: Chess; done: boolean } | undefined
  let lessonTimer: number | undefined

  function openLesson(theme: string): void {
    const data = LESSONS[theme]
    if (!data) return void startTactic(theme)
    setMode('lesson')
    $('pt-lesson-title').textContent = `Lesson: ${THEME_NAMES[theme] ?? theme}`
    $('pt-lesson-text').replaceChildren(
      ...data.idea.map((p) => h('p', {}, p)),
      h('h4', {}, 'How to spot it'),
      h('ul', {}, ...data.spot.map((p) => h('li', {}, p))),
    )
    loadExample(theme, 0)
    $('pt-board').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  function loadExample(theme: string, index: number): void {
    clearTimeout(lessonTimer)
    const examples = LESSONS[theme].examples
    const example = examples[index]
    const game = exampleStart(example)
    lesson = { theme, index, step: 0, game, done: false }
    board.orient(game.turn())
    show()
    $('pt-lesson-example').textContent = `Example ${index + 1} of ${examples.length}`
    $('pt-lesson-status').textContent = `${example.intro} Find the move on the board, or press Show me.`
    $<HTMLButtonElement>('pt-lesson-next').textContent = index < examples.length - 1 ? 'Next example' : 'First example'
    $<HTMLButtonElement>('pt-lesson-show').disabled = false
  }

  function lessonStep(): void {
    if (!lesson || lesson.done) return
    const example = LESSONS[lesson.theme].examples[lesson.index]
    lesson.game.move(example.moves[lesson.step])
    const caption = example.captions[lesson.step]
    lesson.step++
    show()
    const finished = lesson.step >= example.moves.length
    lesson.done = finished
    $<HTMLButtonElement>('pt-lesson-show').disabled = finished
    $('pt-lesson-status').textContent = finished ? `${caption} Press Next example, or Start puzzles.` : caption
    // The other side's replies play by themselves.
    if (!finished && lesson.step % 2 === 1) {
      const current = lesson
      lessonTimer = setTimeout(() => {
        if (lesson === current) lessonStep()
      }, 1200)
    }
  }

  function lessonMove(uci: string): void {
    if (!lesson || lesson.done || lesson.step % 2 === 1) return show()
    const example = LESSONS[lesson.theme].examples[lesson.index]
    const played = fromUci(lesson.game.fen(), uci)
    if (!played) return show()
    if (played.san === example.moves[lesson.step]) return lessonStep()
    if (lesson.step === 0 && example.accept?.includes(played.san)) {
      lesson.game.move(played.san)
      lesson.done = true
      show()
      $<HTMLButtonElement>('pt-lesson-show').disabled = true
      $('pt-lesson-status').textContent = `${played.san} works too. ${example.captions[0]} Press Next example, or Start puzzles.`
      return
    }
    show()
    $('pt-lesson-status').textContent = `${played.san} is not it. Try again, or press Show me.`
  }

  // ---- Tactics ----

  async function loadTactics(): Promise<Tactic[]> {
    if (tactics) return tactics
    const response = await fetch('./tactics.json')
    if (!response.ok) throw new Error('The puzzles could not be loaded.')
    tactics = toTactics((await response.json()) as TacticsData)
    return tactics
  }

  async function startTactic(theme: string, chosen?: Tactic, daily?: Daily): Promise<void> {
    let all: Tactic[]
    try {
      all = await loadTactics()
    } catch (error) {
      say(error instanceof Error ? error.message : 'The puzzles could not be loaded.')
      return
    }
    const t = chosen ?? pickTactic(all, theme, profile.puzzleRating, profile.seen)
    if (!t) return
    const game = new Chess(t.fen)
    // A daily puzzle counts for your rating only the first time you try it.
    const tried = daily ? !!loadDaily(dayOf(new Date()))[daily] : false
    tactic = { t, step: 0, theme, recorded: tried, game, daily }
    setMode('tactic')
    const name = daily === 'universal' ? 'Puzzle of the day' : daily === 'pt' ? `PT’s puzzle for you: ${THEME_NAMES[theme] ?? theme}` : THEME_NAMES[theme] ?? theme
    $('pt-tactic-title').textContent = `${name} · puzzle rated ${t.rating}${tried ? ' · already tried today' : ''}`
    board.orient(game.turn() === 'w' ? 'b' : 'w')
    show()
    $('pt-tactic-status').textContent = 'Watch your opponent’s move…'
    $('pt-board').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    const current = tactic
    setTimeout(() => {
      if (tactic !== current) return
      playTactic(t.moves[0])
      $('pt-tactic-status').textContent = `Your move: find the best move for ${colour(game.turn())}.`
    }, 700)
  }

  function playTactic(uci: string): void {
    tactic!.game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    tactic!.step++
    show()
  }

  function recordTactic(solved: boolean): void {
    if (!tactic || tactic.recorded) return
    tactic.recorded = true
    if (tactic.daily) {
      const state = loadDaily(dayOf(new Date()))
      firstTry(state, tactic.daily, solved)
      saveDaily(state)
    }
    const stats = (profile.tactics[tactic.theme] ??= { tried: 0, solved: 0 })
    stats.tried++
    if (solved) stats.solved++
    profile.puzzleRating = ratingAfter(profile.puzzleRating, tactic.t.rating, solved ? 1 : 0, 20)
    profile.seen = [tactic.t.id, ...profile.seen.filter((id) => id !== tactic!.t.id)].slice(0, 400)
    saveProfile(profile)
    renderThemes()
  }

  function tacticMove(uci: string): void {
    if (!tactic || tactic.step % 2 === 0 || tactic.step >= tactic.t.moves.length) return show()
    if (!solves(tactic.game.fen(), tactic.t.moves[tactic.step], uci)) {
      recordTactic(false)
      $('pt-tactic-status').textContent = 'Not that one. Try again, or press Hint.'
      return show()
    }
    playTactic(uci)
    if (tactic.step >= tactic.t.moves.length || tactic.game.isCheckmate()) {
      const clean = !tactic.recorded
      const before = profile.puzzleRating
      recordTactic(true)
      let streak = ''
      if (tactic.daily) {
        const state = loadDaily(dayOf(new Date()))
        finishDaily(state, tactic.daily)
        saveDaily(state)
        renderDaily()
        streak = ` Daily streak: ${state.streak} day${state.streak === 1 ? '' : 's'}.`
      }
      const change = profile.puzzleRating - before
      $('pt-tactic-status').textContent = clean
        ? `Solved! Your puzzle rating is ${profile.puzzleRating} (${change >= 0 ? '+' : ''}${change}).${streak}`
        : tactic.daily ? `Solved.${streak}` : 'Solved, with some help. It will come up again later.'
      return
    }
    $('pt-tactic-status').textContent = 'Correct. Keep going.'
    const current = tactic
    setTimeout(() => {
      if (tactic !== current) return
      playTactic(current.t.moves[current.step])
      $('pt-tactic-status').textContent = 'Your move again.'
    }, 500)
  }

  function tacticHint(): void {
    if (!tactic || tactic.step % 2 === 0 || tactic.step >= tactic.t.moves.length) return
    recordTactic(false)
    const uci = tactic.t.moves[tactic.step]
    board.hint(uci.slice(0, 2), uci.slice(2, 4))
  }

  // ---- Online games ----

  const onlineReviews: Reviewed[] = []

  async function reviewOnline(event: SubmitEvent): Promise<void> {
    event.preventDefault()
    const site = $<HTMLSelectElement>('pt-site').value as 'lichess' | 'chess.com'
    const username = $<HTMLInputElement>('pt-username').value.trim()
    const max = Number($<HTMLSelectElement>('pt-count').value)
    const say = (text: string): void => {
      $('pt-import-status').textContent = text
    }
    if (!username) return say('Enter your username.')
    const button = $<HTMLButtonElement>('pt-import-go')
    button.disabled = true
    try {
      say('Fetching your games…')
      const games: ImportedGame[] = site === 'lichess' ? await lichessGames(username, max) : await chessComGames(username, max)
      const mine = games.filter((g) => [g.white, g.black].some((n) => n.toLowerCase() === username.toLowerCase()) && g.moves.length >= 2)
      if (!mine.length) return say('No finished games were found for that username.')
      onlineReviews.length = 0
      for (const [i, g] of mine.entries()) {
        const side: 'w' | 'b' = g.white.toLowerCase() === username.toLowerCase() ? 'w' : 'b'
        const all: PositionEval[] = []
        const game = new Chess()
        for (let ply = 0; ply <= g.moves.length; ply++) {
          say(`Reviewing game ${i + 1} of ${mine.length}: move ${Math.floor(ply / 2) + 1} of ${Math.ceil(g.moves.length / 2)}…`)
          if (game.isGameOver()) all.push({ score: finalScore(game) })
          else {
            const result = await engine.search(game.fen(), { movetime: 100 })
            const line = result.lines[0] ?? {}
            all.push({ score: forWhite({ cp: line.cp, mate: line.mate }, game.turn()), best: result.best })
          }
          if (ply < g.moves.length) game.move(g.moves[ply])
        }
        const review = reviewGame(g.moves, all, side, book)
        const score = g.result === '1/2-1/2' ? 0.5 : (g.result === '1-0') === (side === 'w') ? 1 : 0
        const opponent = side === 'w' ? g.black : g.white
        addGame(profile, summarise(review, `${site}-${g.white}-${g.black}-${g.date}-${g.moves.length}`, site, score))
        const outcome = score === 1 ? 'Won' : score === 0.5 ? 'Drew' : 'Lost'
        onlineReviews.push({ review, moves: g.moves, evals: all, title: `${outcome} against ${opponent} (${g.date}) as ${colour(side)}.` })
      }
      saveProfile(profile)
      say(`Reviewed ${mine.length} game${mine.length === 1 ? '' : 's'}. Your report is updated. Tap a game to see your mistakes.`)
      renderOnline()
      renderReport()
    } catch (error) {
      say(error instanceof Error ? error.message : 'The games could not be reviewed.')
    } finally {
      button.disabled = false
    }
  }

  function renderOnline(): void {
    $('pt-online-list').replaceChildren(...onlineReviews.map((r) => h('li', {}, h('button', { type: 'button', onclick: () => showReview(r) },
      h('strong', {}, `${r.review.accuracy}%`), h('span', {}, r.title), h('small', {}, r.review.opening ?? '')))))
  }

  // ---- The report ----

  function renderReport(): void {
    $('pt-level-row').hidden = profile.started
    const played = profile.games.length
    $('pt-rating').textContent = played
      ? `Your playing level: about ${profile.rating}. Puzzle rating: ${profile.puzzleRating}. ${record(profile)}`
      : `PT will play at about ${profile.rating}. It gets stronger when you win and easier when you lose.`
    const advice = advise(profile)
    $('pt-advice').replaceChildren(...(advice.length
      ? advice.map((a) => {
        const opening = a.opening ? book.openings.find((o) => o.name === a.opening!.name) : undefined
        return h('div', { className: 'advice' },
          h('h4', {}, a.title),
          h('p', {}, a.text),
          h('div', { className: 'row' },
            a.theme && h('button', { type: 'button', onclick: () => openLesson(a.theme!) }, `Practise: ${THEME_NAMES[a.theme] ?? a.theme}`),
            opening && h('button', { type: 'button', onclick: () => learn(opening, a.opening!.side) }, 'Learn it'),
            opening && h('button', { type: 'button', onclick: () => openingPuzzles(opening.name, a.opening!.side) }, 'Opening puzzles')))
      })
      : [h('p', { className: 'muted' }, 'Play a game against PT, or review your online games, and PT will tell you what to work on.')]))
    renderThemes()
    renderDaily()
  }

  // ---- Daily puzzles ----

  async function startDaily(which: Daily): Promise<void> {
    let all: Tactic[]
    try {
      all = await loadTactics()
    } catch (error) {
      say(error instanceof Error ? error.message : 'The puzzles could not be loaded.')
      return
    }
    const day = dayOf(new Date())
    const state = loadDaily(day)
    if (which === 'universal') {
      const t = universalPuzzle(all, day)
      if (t) void startTactic(t.themes[0] ?? 'fork', t, 'universal')
      return
    }
    // PT's pick is kept for the day, so it doesn't change as your rating moves.
    let t = state.ptId ? all.find((x) => x.id === state.ptId) : undefined
    const theme = weakTheme(advise(profile).find((a) => a.theme)?.theme, profile.tactics, day)
    t ??= ptPuzzle(all, day, theme, profile.puzzleRating, profile.seen)
    if (!t) return
    state.ptId = t.id
    saveDaily(state)
    void startTactic(t.themes.includes(theme) ? theme : t.themes[0] ?? theme, t, 'pt')
  }

  /** The daily puzzles card, in the PT tab and in the Puzzles tab. */
  function renderDaily(): void {
    const state = loadDaily(dayOf(new Date()))
    const mark = (which: Daily) => (state.done.includes(which) ? ' ✓' : '')
    for (const id of ['pt-daily', 'puzzles-daily']) {
      const inPuzzles = id === 'puzzles-daily'
      const open = (which: Daily) => () => {
        if (inPuzzles) focus()
        void startDaily(which)
      }
      $(id).replaceChildren(
        h('p', {}, `Streak: ${state.streak} day${state.streak === 1 ? '' : 's'} (best ${state.best}). Puzzle rating: ${profile.puzzleRating}.`),
        h('div', { className: 'row' },
          h('button', { type: 'button', className: state.done.includes('universal') ? '' : 'primary', onclick: open('universal') }, `Puzzle of the day${mark('universal')}`),
          h('button', { type: 'button', className: state.done.includes('pt') ? '' : 'primary', onclick: open('pt') }, `PT’s puzzle for you${mark('pt')}`)),
        h('p', { className: 'muted' }, state.done.length === 2
          ? 'Both done today. Come back tomorrow to keep your streak going.'
          : 'The puzzle of the day is the same for everyone. PT’s puzzle is picked for what you need to practise. Solve either one each day to keep your streak.'),
      )
    }
  }

  function renderThemes(): void {
    const recommended = new Set(advise(profile).flatMap((a) => (a.theme ? [a.theme] : [])))
    const themes = Object.keys(THEME_NAMES).sort((a, b) => Number(recommended.has(b)) - Number(recommended.has(a)))
    $('pt-themes').replaceChildren(...themes.map((theme) => {
      const stats = profile.tactics[theme]
      return h('li', { className: recommended.has(theme) ? 'best' : '' }, h('button', { type: 'button', onclick: () => openLesson(theme) },
        h('strong', {}, recommended.has(theme) ? 'For you' : ''),
        h('span', {}, THEME_NAMES[theme]),
        h('small', {}, stats ? `${stats.solved} of ${stats.tried} solved first time` : 'Not tried yet')))
    }))
  }

  // ---- Wiring ----

  $('pt-level').replaceChildren(...LEVELS.map((l) => h('option', { value: String(l.rating), selected: l.rating === profile.rating }, `${l.label} (about ${l.rating})`)))
  $<HTMLSelectElement>('pt-level').onchange = () => {
    profile.rating = profile.puzzleRating = Number($<HTMLSelectElement>('pt-level').value)
    saveProfile(profile)
    renderReport()
  }
  const warn = $<HTMLInputElement>('pt-warn')
  warn.checked = localStorage.getItem(WARN) !== 'off'
  warn.onchange = () => localStorage.setItem(WARN, warn.checked ? 'on' : 'off')
  const talkBox = $<HTMLInputElement>('pt-talk')
  talkBox.checked = localStorage.getItem(TALK) !== 'off'
  talkBox.onchange = () => localStorage.setItem(TALK, talkBox.checked ? 'on' : 'off')
  $('pt-new').onclick = newGame
  $('pt-takeback').onclick = takeBack
  $('pt-hint').onclick = () => void hint()
  $('pt-resign').onclick = () => {
    if (!over && moves.length) void finish(true)
  }
  $('pt-review-final').onclick = () => {
    $('pt-review-move').textContent = ''
    showFinal()
  }
  $('pt-review-back').onclick = () => {
    setMode('game')
    show()
  }
  $('pt-tactic-hint').onclick = tacticHint
  $('pt-tactic-lesson').onclick = () => tactic && openLesson(tactic.theme)
  $('pt-lesson-show').onclick = lessonStep
  $('pt-lesson-next').onclick = () => lesson && loadExample(lesson.theme, (lesson.index + 1) % LESSONS[lesson.theme].examples.length)
  $('pt-lesson-start').onclick = () => lesson && void startTactic(lesson.theme)
  $('pt-lesson-back').onclick = () => {
    clearTimeout(lessonTimer)
    lesson = undefined
    setMode('game')
    show()
  }
  $('pt-tactic-next').onclick = () => tactic && void startTactic(tactic.theme)
  $('pt-tactic-back').onclick = () => {
    tactic = undefined
    setMode('game')
    show()
  }
  $<HTMLFormElement>('pt-import').onsubmit = (event) => void reviewOnline(event)

  // Carry on a game left unfinished.
  try {
    const saved = JSON.parse(localStorage.getItem(CURRENT) ?? 'null')
    if (saved && Array.isArray(saved.moves)) {
      replay(saved.moves)
      color = saved.color === 'b' ? 'b' : 'w'
      moves = saved.moves
      over = false
    }
  } catch {
    localStorage.removeItem(CURRENT)
  }
  setMode('game')
  status(over ? 'Press New game to play PT.' : 'Your game is ready to continue.')
  renderReport()
  show()

  let woken = false
  return {
    engine,
    rating: () => profile.rating,
    reviewLive,
    /** Opens PT's review of the last online game. */
    showOnlineReview(): void {
      if (lastOnline) showReview(lastOnline)
    },
    /** Called when the PT tab opens: loads the engine and carries on PT's turn if needed. */
    activate(): void {
      engine.warmUp()
      show()
      if (woken) return
      woken = true
      if (!over && replay(moves).turn() !== color && !replay(moves).isGameOver()) void ptMove(gameId)
      else if (!over) status('Your move.')
    },
  }
}
