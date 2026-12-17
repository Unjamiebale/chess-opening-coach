import { finishSignIn } from './explorer/auth'
import { Book } from './openings/book'
import { $ } from './ui/dom'
import { setUpLearn } from './ui/learn'
import { setUpPlay } from './ui/play'
import { setUpPuzzles } from './ui/puzzles'
import './style.css'

type View = 'play' | 'learn' | 'puzzles'

function select(view: View): void {
  for (const name of ['play', 'learn', 'puzzles'] as const) {
    $(`view-${name}`).hidden = name !== view
    $(`tab-${name}`).ariaPressed = String(name === view)
  }
  window.scrollTo(0, 0)
}

async function start(): Promise<void> {
  const signInProblem = await finishSignIn()
  const response = await fetch('./openings.json')
  if (!response.ok) throw new Error(String(response.status))
  const book = new Book(await response.json())

  const puzzles = setUpPuzzles(book)
  const learn = setUpLearn(
    book,
    (moves, ply) => {
      select('play')
      play.load(moves, ply)
    },
    (name, side) => {
      select('puzzles')
      puzzles.practise(name, side)
    },
  )
  const play = setUpPlay(book, (opening) => {
    select('learn')
    learn.open(opening)
  })

  $('tab-play').onclick = () => select('play')
  $('tab-learn').onclick = () => {
    learn.refresh()
    select('learn')
  }
  $('tab-puzzles').onclick = () => select('puzzles')
  $('loading').hidden = true
  $('app').hidden = false
  if (signInProblem) $('import-status').textContent = signInProblem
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
