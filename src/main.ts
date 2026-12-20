import { finishSignIn } from './explorer/auth'
import { Book } from './openings/book'
import { $ } from './ui/dom'
import { setUpHistory } from './ui/history'
import { setUpLearn } from './ui/learn'
import { setUpOnline } from './ui/online'
import { setUpPlay } from './ui/play'
import { setUpPt } from './ui/pt'
import { setUpPuzzles } from './ui/puzzles'
import { setUpRepertoire } from './ui/repertoire'
import { setUpTutorial } from './ui/tutorial'
import './style.css'

type View = 'play' | 'learn' | 'puzzles' | 'pt' | 'online'

function select(view: View): void {
  for (const name of ['play', 'learn', 'puzzles', 'pt', 'online'] as const) {
    $(`view-${name}`).hidden = name !== view
    $(`tab-${name}`).ariaPressed = String(name === view)
  }
  window.scrollTo(0, 0)
}

/** The Puzzles tab shows either the opening puzzles or your repertoire. */
function puzzlesPart(part: 'puzzles' | 'repertoire'): void {
  $('puzzles-main').hidden = part !== 'puzzles'
  $('repertoire-main').hidden = part !== 'repertoire'
  $('sub-puzzles').ariaPressed = String(part === 'puzzles')
  $('sub-repertoire').ariaPressed = String(part === 'repertoire')
}

async function start(): Promise<void> {
  const signInProblem = await finishSignIn()
  const response = await fetch('./openings.json')
  if (!response.ok) throw new Error(String(response.status))
  const book = new Book(await response.json())

  const puzzles = setUpPuzzles(book)
  const repertoire = setUpRepertoire(book)
  $('sub-puzzles').onclick = () => puzzlesPart('puzzles')
  $('sub-repertoire').onclick = () => puzzlesPart('repertoire')
  const learn = setUpLearn(
    book,
    (moves, ply) => {
      select('play')
      play.load(moves, ply)
    },
    (name, side) => {
      select('puzzles')
      puzzlesPart('puzzles')
      puzzles.practise(name, side)
    },
    (opening, side) => repertoire.addFromLearn(opening, side),
  )
  const play = setUpPlay(book, (opening) => {
    select('learn')
    learn.open(opening)
  })

  const pt = setUpPt(
    book,
    (opening, side) => {
      select('learn')
      learn.open(opening, side)
    },
    (name, side) => {
      select('puzzles')
      puzzlesPart('puzzles')
      puzzles.practise(name, side)
    },
    () => {
      select('pt')
      pt.activate()
    },
  )

  const online = setUpOnline({
    engine: pt.engine,
    rating: pt.rating,
    focus: () => {
      if ($('view-online').hidden) $('tab-online').click()
    },
    review: pt.reviewLive,
    openReview: () => {
      select('pt')
      pt.activate()
      pt.showOnlineReview()
    },
  })

  setUpHistory((game) => {
    select('play')
    play.load(game.moves)
    play.orient(game.color)
  })

  $('tab-play').onclick = () => select('play')
  $('tab-pt').onclick = () => {
    select('pt')
    pt.activate()
  }
  $('tab-online').onclick = () => {
    select('online')
    online.activate()
  }
  $('tab-learn').onclick = () => {
    learn.refresh()
    select('learn')
  }
  $('tab-puzzles').onclick = () => select('puzzles')
  $('loading').hidden = true
  $('app').hidden = false
  if (signInProblem) $('import-status').textContent = signInProblem
  // Pops up on the first visit; the ? button opens it again.
  setUpTutorial((tab) => $(`tab-${tab}`).click())
  // Carries on an online game after the page was closed or reloaded.
  online.resume()
}

function watchConnection(): void {
  const update = () => ($('offline-banner').hidden = navigator.onLine)
  addEventListener('online', update)
  addEventListener('offline', update)
  update()
}

watchConnection()
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}

start().catch(() => {
  $('loading').textContent = 'The openings could not be loaded. Please reload the page.'
})
