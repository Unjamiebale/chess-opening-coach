// The Online tab: playing a real person, by matchmaking near your PT rating or in a private room,
// with clocks and (when both players have them on) a few hints each from a PT weaker than you.
import { Chess } from 'chess.js'
import { fromUci, moveForRating, type Engine } from '../coach/engine'
import { saveToHistory } from '../coach/history'
import { connectGame, createRoom, joinRoom, roomInfo, seek, serverUrl } from '../online/client'
import { AWAY_MS, cleanChat, HELPER_BELOW, HINTS_PER_GAME, isRoomCode, QUICK_CHAT, TIME_CONTROLS, type ChatMessage, type Color, type GameIn, type GameState, type Reason, type Seat, type TimeControl } from '../online/protocol'
import { Board } from './board'
import { $, h } from './dom'

const CURRENT = 'coach.online.current'
const HELPERS = 'coach.online.helpers'
const TIME = 'coach.online.time'

const REASONS: Record<Reason, string> = {
  checkmate: 'by checkmate', resign: 'by resignation', timeout: 'on time', stalemate: 'by stalemate', repetition: 'by repetition',
  insufficient: 'with too little material to mate', 'fifty-moves': 'by the 50-move rule', agreement: 'by agreement',
  abandoned: 'because a player left', 'no-first-move': 'because a first move was not made in time',
}

export function timeLabel(time: TimeControl): string {
  if (time === 'unlimited') return 'Unlimited time'
  const [minutes, seconds] = time.split('+')
  return `${minutes} min + ${seconds} sec a move`
}

export function clockText(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = String(total % 60).padStart(2, '0')
  return ms < 10_000 && ms > 0 ? `${minutes}:${seconds}.${Math.floor((ms % 1000) / 100)}` : `${minutes}:${seconds}`
}

/** Your result in words, and your score (1, 0.5 or 0), or no score if it was called off. */
export function resultText(state: GameState): { text: string; score?: number } {
  if (!state.result) return { text: '' }
  const how = state.reason ? ` ${REASONS[state.reason]}` : ''
  if (state.result === 'aborted') return { text: `The game was called off${how}. No rating change.` }
  if (state.result === '1/2-1/2') return { text: `Draw${how}.`, score: 0.5 }
  const won = (state.result === '1-0') === (state.you === 'w')
  return { text: `${won ? 'You won' : 'You lost'}${how}.`, score: won ? 1 : 0 }
}

export function setUpOnline(deps: {
  engine: Engine
  rating: () => number
  /** Brings the Online tab to the front when a game starts. */
  focus: () => void
  /** PT reviews a finished game, updates the rating and says what changed. */
  review: (moves: string[], color: Color, score: number, opponent: number, title: string, progress: (text: string) => void) => Promise<string>
  /** Opens PT's full review of that game in the PT tab. */
  openReview: () => void
}) {
  const { engine } = deps
  const board = new Board($('online-board'), (from, to, promotion) => move(from + to + (promotion ?? '')))
  let state: GameState | undefined
  let seat: Seat | undefined
  let game: ReturnType<typeof connectGame> | undefined
  let search: { cancel: () => void } | undefined
  let offset = 0
  let ticker: number | undefined
  let reviewed = false

  const lobby = (text: string): void => {
    $('online-lobby-status').textContent = text
  }
  const status = (text: string) => ($('online-status').textContent = text)
  const say = (text: string) => ($('online-say').textContent = text)
  const hintsKey = () => `coach.online.hints.${seat?.game}`
  const hintsLeft = () => Number(localStorage.getItem(hintsKey()) ?? HINTS_PER_GAME)

  if (!serverUrl()) {
    $('online-setup').hidden = true
    $('online-off').hidden = false
  }

  $('online-time').replaceChildren(...TIME_CONTROLS.map((t) => h('option', { value: t }, timeLabel(t))))
  $<HTMLSelectElement>('online-time').value = localStorage.getItem(TIME) ?? '10+5'
  $<HTMLSelectElement>('online-time').onchange = () => localStorage.setItem(TIME, $<HTMLSelectElement>('online-time').value)
  const helpers = $<HTMLInputElement>('online-helpers')
  helpers.checked = localStorage.getItem(HELPERS) !== 'off'
  $<HTMLInputElement>('room-helpers').checked = helpers.checked
  helpers.onchange = () => {
    localStorage.setItem(HELPERS, helpers.checked ? 'on' : 'off')
    $<HTMLInputElement>('room-helpers').checked = helpers.checked
  }
  const time = () => $<HTMLSelectElement>('online-time').value as TimeControl

  // ---- Chat: quick messages everywhere, typing in private rooms only. Nothing is kept. ----

  const mute = $<HTMLInputElement>('chat-mute')
  let hiddenWhileMuted = 0

  function addChat(message: ChatMessage): void {
    const mine = message.from === state?.you
    if (!mine && mute.checked) {
      hiddenWhileMuted++
      $('chat-note').textContent = `${hiddenWhileMuted} message${hiddenWhileMuted === 1 ? '' : 's'} hidden while muted.`
      return
    }
    const log = $('chat-log')
    log.append(h('li', { className: mine ? 'you' : '' }, `${mine ? 'You' : 'Opponent'}: ${message.text}`))
    while (log.children.length > 50) log.firstElementChild?.remove()
    log.scrollTop = log.scrollHeight
  }

  function resetChat(): void {
    $('chat-log').replaceChildren()
    mute.checked = false
    hiddenWhileMuted = 0
    $<HTMLInputElement>('chat-text').value = ''
  }

  function renderChat(s: GameState): void {
    const free = s.chat === 'free'
    $('chat-form').hidden = !free
    if (!hiddenWhileMuted) {
      $('chat-note').textContent = free
        ? 'Chat is not saved. Rude words are starred out and links are removed.'
        : 'Random matches have quick messages only. Chat is not saved.'
    }
  }

  function sendChat(text: string): void {
    if (!state || state.waiting) return
    const clean = cleanChat(text, state.chat === 'free')
    if (!clean) return
    send({ t: 'chat', text })
  }

  $('chat-quick').replaceChildren(...QUICK_CHAT.map((text) => h('button', { type: 'button', onclick: () => sendChat(text) }, text)))
  $('chat-form').onsubmit = (event) => {
    event.preventDefault()
    const input = $<HTMLInputElement>('chat-text')
    sendChat(input.value)
    input.value = ''
  }
  mute.onchange = () => {
    if (!mute.checked) hiddenWhileMuted = 0
    if (state) renderChat(state)
  }

  /** The lobby, or the board and game card. */
  function inGame(playing: boolean): void {
    $('online-play').hidden = !playing
    $('online-card').hidden = playing
    $('online-review').hidden = true
  }
  inGame(false)

  function busy(searching: boolean): void {
    $('online-find').hidden = searching
    $('online-cancel').hidden = !searching
  }

  function find(): void {
    if (search || game) return
    busy(true)
    lobby(`Looking for a player near ${deps.rating()}…`)
    search = seek({ rating: deps.rating(), time: time(), helpers: helpers.checked }, {
      waiting: (window, players) => lobby(`Looking for a player within ${window} of your rating ${deps.rating()} (${timeLabel(time())}, helpers ${helpers.checked ? 'on' : 'off'}). ${players === 1 ? 'Nobody else is searching yet.' : `${players} players searching.`}`),
      matched: (found, opponent) => {
        search = undefined
        busy(false)
        lobby(`Found a player rated ${opponent}.`)
        play(found)
      },
      failed: (message) => {
        search = undefined
        busy(false)
        lobby(message)
      },
    })
  }

  function stopSearching(): void {
    search?.cancel()
    search = undefined
    busy(false)
    lobby('Search stopped.')
  }

  async function create(): Promise<void> {
    if (game) return
    try {
      const room = await createRoom(time(), $<HTMLInputElement>('room-helpers').checked, deps.rating())
      $('room-code').textContent = room.game
      $('room-code-box').hidden = false
      lobby('')
      play(room)
    } catch (error) {
      lobby(error instanceof Error ? error.message : 'Could not make a room.')
    }
  }

  async function lookUp(): Promise<void> {
    const code = $<HTMLInputElement>('room-join-code').value.trim().toUpperCase()
    $('room-join-confirm').hidden = true
    if (!isRoomCode(code)) return lobby('A room code is 6 letters and numbers.')
    try {
      const info = await roomInfo(code)
      if (!info.open) return lobby('That room is full or the game is over.')
      $('room-info').textContent = `Room ${code}: made by a player rated ${info.host}. ${timeLabel(info.time)}. PT helpers ${info.helpers ? 'on (3 hints each)' : 'off'}.`
      $('room-join-confirm').hidden = false
      $('room-join-confirm').onclick = async () => {
        try {
          play(await joinRoom(code, deps.rating()))
          $('room-join-confirm').hidden = true
        } catch (error) {
          lobby(error instanceof Error ? error.message : 'Could not join.')
        }
      }
    } catch (error) {
      lobby(error instanceof Error ? error.message : 'Could not find that room.')
    }
  }

  function play(found: Seat): void {
    seat = found
    state = undefined
    reviewed = false
    localStorage.setItem(CURRENT, JSON.stringify(found))
    say('')
    resetChat()
    game = connectGame(found, {
      state: (next) => {
        offset = next.now - Date.now()
        const starting = !state || (state.waiting && !next.waiting)
        state = next
        if (next.waiting) {
          $('room-code').textContent = found.game
          $('room-code-box').hidden = false
        }
        if (starting && !next.waiting) {
          $('room-code-box').hidden = true
          inGame(true)
          deps.focus()
          $('online-board').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        }
        render()
      },
      chat: addChat,
      error: (message, about) => {
        if (about === 'chat') return void ($('chat-note').textContent = message)
        status(message)
        render(false)
      },
      connection: (connected) => {
        $('online-connection').textContent = connected ? '' : 'Connection lost. Reconnecting…'
      },
    })
    clearInterval(ticker)
    ticker = setInterval(renderClocks, 200)
  }

  const send = (message: GameIn) => game?.send(message)
  const replay = (moves: string[]) => {
    const position = new Chess()
    for (const san of moves) position.move(san)
    return position
  }
  const opponentOf = (s: GameState) => (s.you === 'w' ? s.black : s.white)

  /** The board and buttons for the current state. */
  function render(updateStatus = true): void {
    const s = state
    if (!s || s.waiting) return
    const position = replay(s.moves)
    board.orient(s.you)
    board.show(position.fen(), position.history({ verbose: true }).at(-1), position)
    const opponent = opponentOf(s)
    const yourTurn = !s.result && position.turn() === s.you
    $('online-opponent').textContent = `Opponent rated ${opponent.rating}${opponent.connected ? '' : ' · disconnected'}`
    $('online-info').textContent = `${timeLabel(s.time)} · PT helpers ${s.helpers ? 'on' : 'off'}`
    const { text, score } = resultText(s)
    // Once a finished game is handed to PT, the status line shows PT's review instead.
    if (updateStatus && !(s.result && reviewed)) {
      status(s.result ? text : yourTurn ? (s.moves.length < 2 ? 'Your move. Make your first move within a minute.' : 'Your move.') : 'Waiting for your opponent’s move…')
    }
    const drawButton = $<HTMLButtonElement>('online-draw')
    drawButton.textContent = s.drawOffer && s.drawOffer !== s.you ? 'Accept draw' : s.drawOffer === s.you ? 'Draw offered' : 'Offer draw'
    drawButton.disabled = !!s.result || s.drawOffer === s.you || s.moves.length < 2
    if (s.drawOffer && s.drawOffer !== s.you && !s.result) say('Your opponent offers a draw.')
    $<HTMLButtonElement>('online-resign').disabled = !!s.result
    const hint = $<HTMLButtonElement>('online-hint')
    hint.hidden = !s.helpers
    hint.textContent = `Ask PT (${hintsLeft()} left)`
    hint.disabled = !yourTurn || hintsLeft() <= 0
    $('online-leave').hidden = !s.result
    renderChat(s)
    renderClocks()
    if (s.result) over(s, score, text)
  }

  function renderClocks(): void {
    const s = state
    if (!s || s.waiting) return
    const now = Date.now() + offset
    const left = (color: Color) => {
      if (!s.clock) return '∞'
      const ms = s.clock[color] - (s.clock.running === color ? now - s.clock.since : 0)
      return clockText(ms)
    }
    const them: Color = s.you === 'w' ? 'b' : 'w'
    $('online-clock-opp').textContent = `Opponent ${left(them)}`
    $('online-clock-you').textContent = `You ${left(s.you)}`
    $('online-clock-opp').classList.toggle('running', s.clock?.running === them)
    $('online-clock-you').classList.toggle('running', s.clock?.running === s.you)
    const away = s.awaySince?.[them]
    $('online-claim').hidden = !!s.result || away === undefined || opponentOf(s).connected || now - away < AWAY_MS
  }

  function over(s: GameState, score: number | undefined, text: string): void {
    localStorage.removeItem(CURRENT)
    localStorage.removeItem(hintsKey())
    clearInterval(ticker)
    // The connection stays open until you go back to the lobby, so you can still say “Good game!”.
    if (reviewed) return
    reviewed = true
    if (score === undefined || s.moves.length < 2 || !s.result || s.result === 'aborted') return
    saveToHistory({
      id: `online-${seat?.game}-${Date.now()}`, date: Date.now(), kind: 'online', color: s.you, result: s.result,
      how: s.reason ? REASONS[s.reason] : '', you: deps.rating(), opponent: opponentOf(s).rating, moves: [...s.moves], time: s.time,
    })
    deps.review(s.moves, s.you, score, opponentOf(s).rating, `Online game: ${text}`, status).then(
      (summary) => {
        status(summary)
        $('online-review').hidden = false
      },
      (error: unknown) => status(error instanceof Error ? `${text} ${error.message}` : text),
    )
  }

  function move(uci: string): void {
    const s = state
    if (!s || s.result || s.waiting) return render()
    const position = replay(s.moves)
    if (position.turn() !== s.you) return render()
    const played = fromUci(position.fen(), uci)
    if (!played) return render()
    // Show the move at once; the server's answer confirms it.
    position.move(played.san)
    board.show(position.fen(), position.history({ verbose: true }).at(-1), position)
    say('')
    send({ t: 'move', uci, ply: s.moves.length })
  }

  async function askPt(): Promise<void> {
    const s = state
    if (!s?.helpers || hintsLeft() <= 0) return
    const position = replay(s.moves)
    if (position.turn() !== s.you) return
    const strength = Math.max(400, deps.rating() - HELPER_BELOW)
    $<HTMLButtonElement>('online-hint').disabled = true
    say(`Your PT helper (about ${strength}) is thinking…`)
    try {
      const uci = await moveForRating(engine, position.fen(), strength)
      const suggestion = fromUci(position.fen(), uci)
      if (!suggestion || state !== s) return
      localStorage.setItem(hintsKey(), String(hintsLeft() - 1))
      board.hint(suggestion.from, suggestion.to)
      say(`Your PT helper (about ${strength}) suggests ${suggestion.san}. It plays below your level, so check it yourself.`)
    } catch {
      say('The PT helper could not run on this device.')
    }
    render(false)
  }

  function leave(): void {
    clearInterval(ticker)
    game?.close()
    game = undefined
    state = undefined
    $('room-code-box').hidden = true
    inGame(false)
  }

  $('online-find').onclick = find
  $('online-cancel').onclick = stopSearching
  $('room-create').onclick = () => void create()
  $('room-copy').onclick = () => void navigator.clipboard?.writeText($('room-code').textContent ?? '')
  $('room-join').onclick = () => void lookUp()
  $('online-hint').onclick = () => void askPt()
  $('online-draw').onclick = () => send({ t: 'draw' })
  $('online-resign').onclick = () => {
    if (state && !state.result && confirm('Resign this game?')) send({ t: 'resign' })
  }
  $('online-claim').onclick = () => send({ t: 'claim' })
  $('online-leave').onclick = leave
  $('online-review').onclick = deps.openReview

  /** Carries on a game after the page was closed or reloaded. */
  function resume(): void {
    try {
      const saved = JSON.parse(localStorage.getItem(CURRENT) ?? 'null') as Seat | null
      if (saved && serverUrl()) play(saved)
    } catch {
      localStorage.removeItem(CURRENT)
    }
  }

  return {
    resume,
    /** Called when the Online tab opens: loads the engine for hints and reviews. */
    activate(): void {
      engine.warmUp()
      render(false)
    },
  }
}
