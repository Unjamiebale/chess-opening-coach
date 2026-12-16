import { finishSignIn } from './explorer/auth'
import { Book } from './openings/book'
import { $ } from './ui/dom'
import { setUpLearn } from './ui/learn'
import { setUpPlay } from './ui/play'
import './style.css'

type View = 'play' | 'learn'

function select(view: View): void {
  for (const name of ['play', 'learn'] as const) {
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

  const learn = setUpLearn(book, (moves, ply) => {
    select('play')
    play.load(moves, ply)
  })
  const play = setUpPlay(book, (opening) => {
    select('learn')
    learn.open(opening)
  })

  $('tab-play').onclick = () => select('play')
  $('tab-learn').onclick = () => {
    learn.refresh()
    select('learn')
  }
  $('loading').hidden = true
  $('app').hidden = false
  if (signInProblem) $('import-status').textContent = signInProblem
}

start().catch(() => {
  $('loading').textContent = 'The openings could not be loaded. Please reload the page.'
})
