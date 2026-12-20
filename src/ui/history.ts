// "My games" in the PT tab: your finished games against PT and online, to replay or copy as PGN.
import { loadHistory, removeFromHistory, scoreOf, toPgn, type PlayedGame } from '../coach/history'
import { $, h } from './dom'

const SHOWN = 10

export function describeGame(g: PlayedGame): string {
  const score = scoreOf(g)
  const outcome = score === 1 ? 'Won' : score === 0 ? 'Lost' : 'Drew'
  const against = g.kind === 'pt' ? `PT (${g.opponent})` : `an online player (${g.opponent})`
  const date = new Date(g.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  const moves = Math.ceil(g.moves.length / 2)
  return `${outcome} against ${against}${g.how ? ` ${g.how}` : ''} as ${g.color === 'w' ? 'White' : 'Black'} · ${date} · ${moves} move${moves === 1 ? '' : 's'}`
}

export function setUpHistory(replay: (game: PlayedGame) => void) {
  let showAll = false
  const say = (text: string) => ($('history-status').textContent = text)

  async function copy(g: PlayedGame): Promise<void> {
    const pgn = toPgn(g)
    try {
      await navigator.clipboard.writeText(pgn)
      say('PGN copied. To analyse it on Lichess, choose Tools, then Import game, and paste it.')
    } catch {
      // No clipboard (an old browser, or permission refused): show the text to copy by hand.
      const box = $<HTMLTextAreaElement>('history-pgn')
      box.value = pgn
      box.hidden = false
      box.select()
      say('Copy the PGN below.')
    }
  }

  function render(): void {
    const all = loadHistory()
    const shown = showAll ? all : all.slice(0, SHOWN)
    $('history-empty').hidden = all.length > 0
    $('history-list').replaceChildren(...shown.map((g) => h('li', { className: 'history-game' },
      h('span', {}, describeGame(g)),
      h('span', { className: 'row' },
        h('button', { type: 'button', onclick: () => replay(g) }, 'Replay'),
        h('button', { type: 'button', onclick: () => void copy(g) }, 'Copy PGN'),
        h('button', { type: 'button', className: 'link', onclick: () => confirm('Remove this game from your list?') && removeFromHistory(g.id) }, 'Remove'),
      ),
    )))
    const more = $<HTMLButtonElement>('history-more')
    more.hidden = all.length <= SHOWN
    more.textContent = showAll ? 'Show fewer' : `Show all ${all.length} games`
  }

  $('history-more').onclick = () => {
    showAll = !showAll
    render()
  }
  addEventListener('coach-history', render)
  render()
}
