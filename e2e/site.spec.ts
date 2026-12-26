import { expect, test, type Browser, type Page } from '@playwright/test'
import { ONLINE_SERVER_INSTALLED } from '../playwright.config'

test.beforeEach(async ({ page }) => {
  // The first-visit tutorial is tested on its own; elsewhere it is marked as seen.
  await page.addInitScript(() => localStorage.setItem('coach.tour.done', '1'))
  // Lichess is faked, so the tests do not depend on it.
  await page.route('https://explorer.lichess.org/**', (route) =>
    route.fulfill({ json: { moves: [{ san: 'Nf3', white: 500, draws: 200, black: 300 }] } }),
  )
})

/** Waits until the page stops scrolling (boards scroll smoothly into view), so taps land on the right square. */
const settle = async (page: Page) => {
  await expect.poll(async () => {
    const before = await page.evaluate(() => scrollY)
    await page.waitForTimeout(120)
    return before === (await page.evaluate(() => scrollY))
  }).toBe(true)
}

const tap = async (page: Page, board: string, from: string, to: string) => {
  await settle(page)
  // Tap the square itself: a piece still sliding into place would be drawn somewhere else.
  await page.locator(`#${board} rect.square[data-square="${from}"]`).click({ force: true })
  await page.locator(`#${board} rect.square[data-square="${to}"]`).click({ force: true })
}

/** The piece drawn on a square, once any animation has finished. */
const pieceOn = (page: Page, board: string, square: string) =>
  page.locator(`#${board} g[data-piece][data-square="${square}"]`)

test('a rejected move goes back', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-puzzles').click()
  await page.locator('#starter-list button', { hasText: 'Italian Game' }).click()
  await page.locator('#puzzle-start').click()
  await tap(page, 'puzzle-board', 'a2', 'a3')
  await expect(page.locator('#puzzle-feedback')).toContainText('not it')
  await page.waitForTimeout(1000)
  await expect(pieceOn(page, 'puzzle-board', 'a3')).toHaveCount(0)
  await expect(pieceOn(page, 'puzzle-board', 'a2')).toHaveCount(1)
  await tap(page, 'puzzle-board', 'e2', 'e4')
  await page.waitForTimeout(1000)
  await expect(pieceOn(page, 'puzzle-board', 'e4')).toHaveCount(1)
  await expect(pieceOn(page, 'puzzle-board', 'e2')).toHaveCount(0)
})

test('castling and capturing are drawn correctly', async ({ page }) => {
  await page.goto('./')
  for (const [from, to] of [['e2', 'e4'], ['d7', 'd5'], ['e4', 'd5'], ['g8', 'f6'], ['g1', 'f3'], ['f6', 'd5'], ['f1', 'c4'], ['b8', 'c6'], ['e1', 'g1']]) {
    await tap(page, 'play-board', from, to)
    await page.waitForTimeout(500)
  }
  for (const square of ['g1', 'f1', 'c4', 'd5']) await expect(pieceOn(page, 'play-board', square)).toHaveCount(1)
  for (const square of ['e1', 'h1', 'e4']) await expect(pieceOn(page, 'play-board', square)).toHaveCount(0)
})

test('tapping pieces names the opening and offers counters', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto('./')
  await tap(page, 'play-board', 'e2', 'e4')
  await expect(page.locator('#opening-name')).toHaveText("King's Pawn Game")
  await tap(page, 'play-board', 'c7', 'c5')
  await expect(page.locator('#opening-name')).toHaveText('Sicilian Defense')
  await expect(page.locator('#replies-title')).toHaveText('How White can counter')
  await expect(page.locator('#replies-list')).toContainText('played 100%')
  await expect(page.locator('#alternatives-list')).toContainText('French Defense')
  await page.locator('#back').click()
  await expect(page.locator('#opening-name')).toHaveText("King's Pawn Game")
  await page.screenshot({ path: 'test-results/board.png', fullPage: true })
  expect(errors).toEqual([])
})

test('loads a pasted game and a Lichess game', async ({ page }) => {
  await page.route('https://lichess.org/api/games/**', (route) =>
    route.fulfill({ body: JSON.stringify({ pgn: '[White "Ann"]\n[Black "Bob"]\n[Result "1-0"]\n\n1. d4 d5 2. c4 1-0' }) + '\n' }),
  )
  await page.goto('./')
  await page.getByText('Load a finished game').click()
  await page.locator('#pgn').fill('1. e4 e5 2. Nf3 Nc6 3. Bb5')
  await page.locator('#pgn-load').click()
  await expect(page.locator('#opening-name')).toHaveText('Ruy Lopez')
  await page.locator('#username').fill('ann')
  await page.getByRole('button', { name: 'Find games' }).click()
  await page.locator('#game-list button').click()
  await expect(page.locator('#opening-name')).toHaveText("Queen's Gambit")
})

test('practises an opening and remembers it', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-learn').click()
  await page.locator('#search').fill('Sicilian Defense')
  await page.locator('#search-list button').first().click()
  await page.locator('#mode-practise').click()
  await expect(page.locator('#lesson-progress')).toHaveText('1 of 2 moves')
  await tap(page, 'learn-board', 'e7', 'e5')
  await expect(page.locator('#lesson-feedback')).toContainText('not the move')
  await tap(page, 'learn-board', 'c7', 'c5')
  await expect(page.locator('#lesson-feedback')).toContainText('Line complete')
  await expect(page.locator('#due-list')).toContainText('Sicilian Defense')
})

test('signs in with Lichess using PKCE', async ({ page }) => {
  let asked: URL | undefined
  let body = ''
  await page.route('https://lichess.org/oauth**', (route) => {
    asked = new URL(route.request().url())
    const back = `${asked.searchParams.get('redirect_uri')}?code=abc&state=${asked.searchParams.get('state')}`
    return route.fulfill({ contentType: 'text/html', body: `<meta http-equiv="refresh" content="0;url=${back}">` })
  })
  await page.route('https://lichess.org/api/token', (route) => {
    body = route.request().postData() ?? ''
    return route.fulfill({ json: { access_token: 'test-only-value' } })
  })
  await page.goto('./')
  await page.locator('#account').click()
  await expect(page.locator('#account')).toHaveText('Sign out of Lichess')
  expect(asked?.searchParams.get('code_challenge_method')).toBe('S256')
  expect(asked?.searchParams.has('scope')).toBe(false)
  expect(body).toContain('code_verifier=')
  expect(page.url()).not.toContain('code=')
})

test('fits a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('./')
  await expect(page.locator('#app')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  // All the tabs, ? included, fit on one row, even on the smallest iPhone SE.
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 640 })
    const tops = await page.locator('nav button').evaluateAll((buttons) => buttons.map((b) => b.getBoundingClientRect().top))
    expect(new Set(tops).size, `${width}px`).toBe(1)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await page.setViewportSize({ width: 360, height: 740 })
  await page.screenshot({ path: 'test-results/phone.png' })
})

test('builds a repertoire from the book and on the board, then trains it', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-puzzles').click()
  await page.locator('#sub-repertoire').click()
  await expect(page.locator('#rep-summary')).toContainText('No lines as White yet')
  await page.locator('#rep-variations').uncheck()
  await page.locator('#rep-search').fill('Italian Game')
  await page.locator('#rep-results button', { hasText: /^C50Add Italian Game1\./ }).click()
  await expect(page.locator('#rep-add-status')).toHaveText('Line added.')
  await expect(page.locator('#rep-lines')).toContainText('1. e4 e5 2. Nf3 Nc6 3. Bc4')

  // A line made on the board: the opponent can branch…
  await page.locator('#rep-build').click()
  await tap(page, 'rep-board', 'e2', 'e4')
  await expect(page.locator('#rep-status')).toContainText('prepared for: e5')
  await tap(page, 'rep-board', 'c7', 'c5')
  await tap(page, 'rep-board', 'g1', 'f3')
  await page.locator('#rep-save').click()
  await expect(page.locator('#rep-status')).toHaveText('Line added.')
  await expect(page.locator('#rep-summary')).toContainText('2 lines as White. 2 to train now.')
  // …but you keep one move per position unless you choose to replace it (the dialog is dismissed here).
  await page.locator('#rep-clear').click()
  await expect(page.locator('#rep-moves')).toHaveText('')
  await tap(page, 'rep-board', 'e2', 'e4')
  await tap(page, 'rep-board', 'e7', 'e5')
  await expect(page.locator('#rep-status')).toContainText('You play Nf3 here')
  await tap(page, 'rep-board', 'f1', 'c4')
  await page.locator('#rep-save').click()
  await expect(page.locator('#rep-status')).toHaveText('Not added: you already play 2. Nf3 there.')

  // Training: the trainer plays the opponent's moves.
  await page.locator('#rep-train').click()
  await expect(page.locator('#rep-status')).toHaveText('You are White. Your first move?')
  await tap(page, 'rep-board', 'e2', 'e4')
  await expect(page.locator('#rep-status')).toHaveText('Your move.')
  await tap(page, 'rep-board', 'g1', 'f3')
  await expect(page.locator('#rep-status')).toHaveText('Your move.')
  await tap(page, 'rep-board', 'f1', 'c4')
  await expect(page.locator('#rep-status')).toHaveText('Line complete with no mistakes. It comes back in 1 day. 1 more to go.')
  await page.locator('#rep-next').click()
  await tap(page, 'rep-board', 'e2', 'e4')
  await expect(page.locator('#rep-status')).toHaveText('Your move.')
  await tap(page, 'rep-board', 'd2', 'd4')
  await expect(page.locator('#rep-status')).toContainText('d4 is not your repertoire move here')
  await page.locator('#rep-show').click()
  await expect(page.locator('#rep-status')).toHaveText('Your move here is Nf3. Play it on the board.')
  await tap(page, 'rep-board', 'g1', 'f3')
  await expect(page.locator('#rep-status')).toHaveText('Line complete. It stays on your list to train again.')
  await expect(page.locator('#rep-summary')).toContainText('2 lines as White. 1 to train now.')
})

test('teaches a fun trap and spots it on the board', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-learn').click()
  await page.getByRole('button', { name: /Scholar's Mate/ }).click()
  await expect(page.locator('#lesson-note')).toContainText('f7')
  await page.locator('#lesson-analyse').click()
  await expect(page.locator('#opening-note')).toContainText("Scholar's Mate")
})

test('runs puzzles on a chosen opening', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-puzzles').click()
  await page.locator('#starter-list button', { hasText: 'Italian Game' }).click()
  await page.locator('#puzzle-start').click()
  await expect(page.locator('#puzzle-title')).toContainText('White to move')
  await tap(page, 'puzzle-board', 'a2', 'a3')
  await expect(page.locator('#puzzle-feedback')).toContainText('not it')
  await page.locator('#puzzle-hint').click()
  await page.locator('#puzzle-hint').click()
  await expect(page.locator('#puzzle-feedback')).toContainText('The move is e4')
  await tap(page, 'puzzle-board', 'e2', 'e4')
  await expect(page.locator('#puzzle-feedback')).toContainText('Correct')
  await page.locator('#puzzle-next').click()
  await expect(page.locator('#puzzle-moves')).toContainText('1. e4 e5')
  await page.waitForTimeout(2500)
  await expect(pieceOn(page, 'puzzle-board', 'a3')).toHaveCount(0)
  await expect(pieceOn(page, 'puzzle-board', 'e4')).toHaveCount(1)
  await expect(pieceOn(page, 'puzzle-board', 'e5')).toHaveCount(1)
  await page.screenshot({ path: 'test-results/puzzles.png', fullPage: true })
})

test('starts puzzles from a lesson', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-learn').click()
  await page.getByRole('button', { name: /Scholar's Mate/ }).click()
  await page.locator('#lesson-puzzles').click()
  await expect(page.locator('#puzzle-title')).toHaveText("White to move: Scholar's Mate")
  await expect(page.locator('#chosen-list')).toContainText("Scholar's Mate")
})

const answerUntilRight = async (page: Page) => {
  for (const button of await page.locator('#puzzle-options button').all()) {
    if (await button.isDisabled()) continue
    await button.click()
    if ((await page.locator('#puzzle-feedback').textContent())?.startsWith('Correct')) return
  }
}

test('name the opening puzzles', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-puzzles').click()
  await page.locator('#starter-list button', { hasText: 'Italian Game' }).click()
  await page.locator('#puzzle-mode').selectOption('name')
  await page.locator('#puzzle-start').click()
  await expect(page.locator('#puzzle-title')).toHaveText('Name the opening')
  await expect(page.locator('#puzzle-options button')).toHaveCount(4)
  await page.locator('#puzzle-hint').click()
  await expect(page.locator('#puzzle-options button:disabled')).toHaveCount(2)
  await answerUntilRight(page)
  await expect(page.locator('#puzzle-feedback')).toContainText('Correct')
  await expect(page.locator('#puzzle-next')).toBeVisible()
})

test('name the counter puzzles', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-puzzles').click()
  await page.locator('#starter-list button', { hasText: 'Sicilian Defense' }).click()
  await page.locator('#puzzle-mode').selectOption('counter')
  await page.locator('#puzzle-start').click()
  await expect(page.locator('#puzzle-title')).toHaveText('Name the counter to the Sicilian Defense')
  await expect(page.locator('#puzzle-feedback')).toContainText('White counters with 2.')
  await answerUntilRight(page)
  await expect(page.locator('#puzzle-feedback')).toContainText("Correct! White's counter is the")
  await page.screenshot({ path: 'test-results/counter.png', fullPage: true })
})

test('shows a full theory page with move notes', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-learn').click()
  await page.locator('#search').fill('Caro-Kann Defense')
  await page.locator('#search-list button').first().click()
  const theory = page.locator('#theory')
  await expect(theory).toBeVisible()
  await expect(theory.locator('h2')).toHaveText('About the Caro-Kann Defence')
  for (const heading of ['Move by move', 'The ideas', 'When to play it', 'Play it against (what your opponent does)', 'Watch out for', 'Why ...c6 first']) {
    await expect(theory.getByRole('heading', { name: heading })).toBeVisible()
  }
  await expect(theory.locator('.move-notes li')).toHaveCount(16)
  await theory.locator('.move-notes button').nth(7).click()
  await expect(page.locator('#lesson-feedback')).toContainText('outside the pawn chain')
  await page.locator('#mode-study').click()
  await page.locator('#lesson-next').click()
  await expect(page.locator('#lesson-feedback')).toContainText('Why:')
  await theory.getByRole('button', { name: 'Caro-Kann Defense: Advance Variation' }).click()
  await expect(page.locator('#lesson-name')).toHaveText('Caro-Kann Defense: Advance Variation')
  await expect(page.locator('#lesson-side')).toHaveValue('b')
  await page.setViewportSize({ width: 320, height: 568 })
  // The board resizes a moment after the screen does.
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await page.screenshot({ path: 'test-results/theory-phone.png', fullPage: true })
})

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('#app')).toBeVisible()
  await expect(page.locator('#offline-banner')).toBeVisible()
  await tap(page, 'play-board', 'e2', 'e4')
  await expect(page.locator('#opening-name')).toHaveText("King's Pawn Game")
  await expect(page.locator('#replies-status')).toContainText('offline')
  await page.locator('#tab-learn').click()
  await page.getByRole('button', { name: /Scholar's Mate/ }).click()
  await expect(page.locator('#theory')).toContainText('When to play it')
  // PT's engine and puzzles are saved for offline use too.
  await page.locator('#tab-pt').click()
  await page.locator('#pt-new').click()
  await tap(page, 'pt-board', 'e2', 'e4')
  await expect(page.locator('#pt-status')).toHaveText('Your move.', { timeout: 20_000 })
  await page.locator('#pt-themes button', { hasText: 'Pins' }).click()
  await page.locator('#pt-lesson-start').click()
  await expect(page.locator('#pt-tactic-status')).toContainText('find the best move', { timeout: 10_000 })
  await context.setOffline(false)
})

test('can be added to a home screen', async ({ page, request }) => {
  await page.goto('./')
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', './icons/apple-touch-icon.png')
  const manifest = await (await request.get('./manifest.webmanifest')).json()
  expect(manifest.display).toBe('standalone')
  for (const icon of manifest.icons) expect((await request.get(`./${icon.src}`)).ok()).toBe(true)
  expect((await request.get('./icons/apple-touch-icon.png')).ok()).toBe(true)
})

test('the opening library lists every theory page by group', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-learn').click()
  const groups = page.locator('#library summary')
  await expect(groups).toHaveCount(5)
  await expect(groups.first()).toContainText('1.e4')
  await page.locator('#library summary', { hasText: 'Against 1.e4' }).click()
  await page.locator('#library').getByRole('button', { name: /Berlin Defence/ }).click()
  await expect(page.locator('#lesson-name')).toHaveText('Ruy Lopez: Berlin Defense')
  await expect(page.locator('#lesson-side')).toHaveValue('b')
  await expect(page.locator('#theory h2')).toHaveText('About the Berlin Defence')
  await expect(page.locator('#theory')).toContainText('Berlin Wall')
  // All 66 theory pages found an opening to start from.
  expect(await page.locator('#library li').count()).toBeGreaterThanOrEqual(116)
})

test('library pages load when opened, from the library or a search', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-learn').click()
  // The library lists the pages that are loaded on demand, too.
  expect(await page.locator('#library li').count()).toBeGreaterThanOrEqual(170)
  await page.locator('#library summary', { hasText: 'Play after 1.e4' }).click()
  await page.locator('#library').getByRole('button', { name: /^C\d\d\s*Kieseritzky Gambit/ }).click()
  await expect(page.locator('#theory h2')).toHaveText('About the Kieseritzky Gambit')
  await expect(page.locator('#theory')).toContainText('The Kieseritzky: the knight goes to the centre')
  // A variation found by search gets its own page, not just its family's.
  await page.locator('#search').fill('Halloween Gambit')
  await page.locator('#search-list button', { hasText: 'Four Knights Game: Halloween Gambit' }).first().click()
  await expect(page.locator('#theory h2')).toHaveText('About the Four Knights: Halloween Gambit')
})

test('colours the kings after checkmate', async ({ page }) => {
  await page.goto('./')
  // Fool's Mate: 1.f3 e5 2.g4 Qh4#
  for (const [from, to] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) await tap(page, 'play-board', from, to)
  await expect(page.locator('#play-board g[data-square="e1"] use.marker-mate-lost')).toHaveCount(1)
  await expect(page.locator('#play-board g[data-square="e8"] use.marker-mate-won')).toHaveCount(1)
  await expect(page.locator('#play-board use.marker-badge')).toHaveCount(2)
  await page.screenshot({ path: 'test-results/checkmate.png' })
})

test('shows the tutorial on the first visit only, and again from the ? button', async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('visited')) localStorage.removeItem('coach.tour.done')
    sessionStorage.setItem('visited', '1')
  })
  await page.goto('./')
  const tour = page.locator('#tour')
  await expect(tour).toBeVisible()
  await expect(tour).toContainText('Welcome to Chess Opening Coach')
  await tour.getByRole('button', { name: 'Show me the site' }).click()
  await expect(tour.locator('h2')).toHaveText('Board: play out any game')
  await tour.getByRole('button', { name: 'Next' }).click()
  await expect(page.locator('#tab-learn')).toHaveAttribute('aria-pressed', 'true')
  for (let i = 0; i < 3; i++) await tour.getByRole('button', { name: 'Next' }).click()
  await expect(tour.locator('h2')).toHaveText('Online: play a real person')
  await expect(page.locator('#tab-online')).toHaveAttribute('aria-pressed', 'true')
  await tour.getByRole('button', { name: 'Next' }).click()
  await tour.getByRole('button', { name: 'Teach me chess' }).click()
  await expect(tour).toContainText('The board and the goal')
  await tour.getByRole('button', { name: 'Next' }).click()
  await expect(tour.locator('h2')).toHaveText('The pawn')
  await expect(tour.locator('.mini-board .dot')).toHaveCount(3)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.screenshot({ path: 'test-results/tutorial-phone.png' })
  await tour.getByRole('button', { name: 'Close' }).click()
  await expect(tour).toBeHidden()
  await page.reload()
  await expect(page.locator('#app')).toBeVisible()
  await expect(tour).toBeHidden()
  await page.locator('#tab-help').click()
  await expect(tour).toBeVisible()
  await tour.getByRole('button', { name: 'Skip' }).click()
  await expect(tour).toBeHidden()
})

test('the Würzburger and other new traps have pages', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-learn').click()
  await page.locator('#fun-list').getByRole('button', { name: /Würzburger Trap/ }).click()
  await expect(page.locator('#theory')).toContainText('Max Würzburger')
  await page.locator('#fun-list').getByRole('button', { name: /Halosar Trap/ }).click()
  await expect(page.locator('#theory')).toContainText('Nxc7, which is checkmate')
})

test('greys out both kings after a draw', async ({ page }) => {
  await page.goto('./')
  await page.getByText('Load a finished game').click()
  // Sam Loyd's 10-move stalemate.
  await page.locator('#pgn').fill('1. e3 a5 2. Qh5 Ra6 3. Qxa5 h5 4. h4 Rah6 5. Qxc7 f6 6. Qxd7+ Kf7 7. Qxb7 Qd3 8. Qxb8 Qh7 9. Qxc8 Kg6 10. Qe6')
  await page.locator('#pgn-load').click()
  await expect(page.locator('#play-board use.marker-draw')).toHaveCount(2)
  await expect(page.locator('#play-board g[data-square="g6"] use.marker-draw')).toHaveCount(1)
  await expect(page.locator('#play-board use.marker-mate-lost')).toHaveCount(0)
  // A draw by repetition: the knights go out and back twice.
  await page.locator('#pgn').fill('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8')
  await page.locator('#pgn-load').click()
  await expect(page.locator('#play-board g[data-square="e1"] use.marker-draw')).toHaveCount(1)
  await expect(page.locator('#play-board use.marker-badge')).toHaveCount(2)
  await page.screenshot({ path: 'test-results/draw.png' })
})

test('finds the Spanish and the new pages', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-learn').click()
  await page.locator('#search').fill('spanish')
  await expect(page.locator('#search-list li').first()).toContainText('Ruy Lopez')
  await expect(page.locator('#library')).toContainText('Spanish Opening (Ruy Lopez)')
  expect(await page.locator('#library li').count()).toBeGreaterThanOrEqual(116)
  await page.locator('#fun-list').getByRole('button', { name: /Noah’s Ark Trap/ }).click()
  await expect(page.locator('#theory')).toContainText('trap the bishop')
})

test('hides the moves in practice, folds cards and steps through variations', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-learn').click()
  await page.locator('#search').fill("King's Gambit")
  await page.locator('#search-list button').first().click()
  await expect(page.locator('#lesson-name')).toHaveText("King's Gambit")
  await expect(page.locator('#lesson-moves')).toBeVisible()
  await page.locator('#mode-practise').click()
  await expect(page.locator('#lesson-moves')).toBeHidden()
  await expect(page.locator('#theory')).toBeHidden()
  await expect(page.locator('#practise-note')).toBeVisible()
  await page.locator('#mode-study').click()
  await expect(page.locator('#theory')).toBeVisible()

  // Every named variation, one by one.
  await expect(page.locator('#variations-title')).toHaveText("Variations of the King's Gambit")
  await expect(page.locator('#variations-status')).toContainText('named variations')
  await page.locator('#variation-next').click()
  await expect(page.locator('#variations-status')).toContainText('Variation 1 of')
  const first = await page.locator('#lesson-name').textContent()
  await page.locator('#variation-next').click()
  await expect(page.locator('#variations-status')).toContainText('Variation 2 of')
  await expect(page.locator('#lesson-name')).not.toHaveText(first!)
  await page.locator('#variation-prev').click()
  await expect(page.locator('#lesson-name')).toHaveText(first!)
  expect(await page.locator('#variations-list li').count()).toBeGreaterThan(100)

  // The study page and the opening lists fold, and stay folded.
  await page.locator('#theory summary').click()
  await expect(page.locator('#theory .move-notes')).toBeHidden()
  await page.locator('#fold-fun summary').click()
  await expect(page.locator('#fun-list')).toBeHidden()
  await page.reload()
  await page.locator('#tab-learn').click()
  await expect(page.locator('#fun-list')).toBeHidden()
  await expect(page.locator('#library')).toBeVisible()
})

test('new fun traps are listed and explained', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-learn').click()
  await page.locator('#fun-list').getByRole('button', { name: /Siberian Trap/ }).click()
  await expect(page.locator('#lesson-side')).toHaveValue('b')
  await expect(page.locator('#theory')).toContainText('removes the defender of h2')
})

test.describe('PT, the personal trainer', () => {
  test('plays a game, warns about a blunder and takes it back', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('./')
    // Start from 1.e4 d5, where Qg4 drops the queen to ...Bxg4.
    await page.evaluate(() => localStorage.setItem('coach.pt.current', JSON.stringify({ color: 'w', moves: ['e4', 'd5'] })))
    await page.reload()
    await page.locator('#tab-pt').click()
    await expect(page.locator('#pt-status')).toHaveText('Your move.')
    await tap(page, 'pt-board', 'd1', 'g4')
    await expect(page.locator('#pt-say')).toContainText('Qg4 is a big mistake', { timeout: 20_000 })
    await expect(page.locator('#pt-status')).toHaveText('Your move.', { timeout: 20_000 })
    // PT talks about its own move too, and the warning is not repeated.
    await expect(page.locator('#pt-say')).toContainText('I play ')
    await expect(page.locator('#pt-say')).not.toContainText('Ouch')
    await page.locator('#pt-takeback').click()
    await page.waitForTimeout(800)
    await expect(pieceOn(page, 'pt-board', 'd1')).toHaveCount(1)
    await expect(pieceOn(page, 'pt-board', 'g4')).toHaveCount(0)

    await tap(page, 'pt-board', 'e4', 'd5')
    await expect(page.locator('#pt-status')).toHaveText('Your move.', { timeout: 20_000 })
    await page.locator('#pt-resign').click()
    await expect(page.locator('#pt-review')).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('#pt-review-summary')).toContainText(/You resigned\. Your rating is now about 8[5-9]\d \(-/)
    await expect(page.locator('#pt-review-summary')).toContainText('Accuracy')
    await expect(page.locator('#pt-rating')).toContainText('Last 1 game: 0 won, 0 drawn, 1 lost')

    // The game is in My games, to copy as PGN or replay on the Board tab.
    const saved = page.locator('#history-list li').first()
    await expect(saved).toContainText(/Lost against PT \(\d+\) by resignation as White/)
    await saved.getByRole('button', { name: 'Copy PGN' }).click()
    await expect(page.locator('#history-status')).toContainText(/PGN copied|Copy the PGN below/)
    await saved.getByRole('button', { name: 'Replay' }).click()
    await expect(page.locator('#view-play')).toBeVisible()
    await expect(pieceOn(page, 'play-board', 'd5')).toHaveCount(1)
    expect(errors).toEqual([])
  })

  test('can stay quiet during a game', async ({ page }) => {
    await page.goto('./')
    await page.locator('#tab-pt').click()
    await page.locator('#pt-talk').uncheck()
    await page.locator('#pt-new').click()
    await tap(page, 'pt-board', 'e2', 'e4')
    await expect(page.locator('#pt-status')).toHaveText('Your move.', { timeout: 20_000 })
    await expect(page.locator('#pt-say')).not.toContainText('I play')
    await page.reload()
    await page.locator('#tab-pt').click()
    await expect(page.locator('#pt-talk')).not.toBeChecked()
  })

  test('teaches a theme with examples before its puzzles', async ({ page }) => {
    await page.goto('./')
    await page.locator('#tab-pt').click()
    await page.locator('#pt-themes button', { hasText: 'Forks' }).click()
    await expect(page.locator('#pt-lesson-title')).toHaveText('Lesson: Forks')
    await expect(page.locator('#pt-lesson-text')).toContainText('How to spot it')
    await expect(page.locator('#pt-lesson-example')).toHaveText('Example 1 of 2')
    await tap(page, 'pt-board', 'b5', 'd6')
    await expect(page.locator('#pt-lesson-status')).toContainText('is not it')
    await tap(page, 'pt-board', 'b5', 'c7')
    await expect(page.locator('#pt-lesson-status')).toContainText('checks the king and attacks the rook')
    await expect(page.locator('#pt-lesson-status')).toContainText('The king has to move', { timeout: 5000 })
    await page.locator('#pt-lesson-show').click()
    await expect(page.locator('#pt-lesson-status')).toContainText('Now the knight takes the rook')
    await page.locator('#pt-lesson-next').click()
    await expect(page.locator('#pt-lesson-example')).toHaveText('Example 2 of 2')
    await expect(page.locator('#pt-lesson-status')).toContainText('Even a pawn can fork')
  })

  test('has an Online tab, which uses the deployed server', async ({ page }) => {
    await page.goto('./')
    await page.locator('#tab-online').click()
    await expect(page.locator('#online-setup')).toBeVisible()
    await expect(page.locator('#online-off')).toBeHidden()
  })

  test.describe('with a known puzzle', () => {
    // The offline cache would answer before the fake puzzle file could.
    test.use({ serviceWorkers: 'block' })

    test('solves a tactics puzzle', async ({ page }) => {
      // One known puzzle: after ...h6, Nc7+ forks king and rook.
      await page.route('**/tactics.json', (route) => route.fulfill({
        json: { source: 'test', themes: ['fork'], puzzles: [['t1', 'r3k3/7p/8/3N4/8/8/8/4K3 b - - 0 1', 'h7h6 d5c7 e8d7 c7a8', 900, [0]]] },
      }))
      await page.goto('./')
      await page.locator('#tab-pt').click()
      await page.locator('#pt-themes button', { hasText: 'Forks' }).click()
      await page.locator('#pt-lesson-start').click()
      await expect(page.locator('#pt-tactic-title')).toContainText('Forks')
      await expect(page.locator('#pt-tactic-status')).toContainText('find the best move for White')
      await tap(page, 'pt-board', 'd5', 'b4')
      await expect(page.locator('#pt-tactic-status')).toContainText('Not that one')
      await tap(page, 'pt-board', 'd5', 'c7')
      await expect(page.locator('#pt-tactic-status')).toContainText('Your move again')
      await tap(page, 'pt-board', 'c7', 'a8')
      await expect(page.locator('#pt-tactic-status')).toContainText('Solved, with some help')
      await expect(page.locator('#pt-themes')).toContainText('0 of 1 solved first time')
    })

    test('solves the daily puzzles and starts a streak', async ({ page }) => {
      await page.route('**/tactics.json', (route) => route.fulfill({
        json: { source: 'test', themes: ['fork'], puzzles: [
          ['t1', 'r3k3/7p/8/3N4/8/8/8/4K3 b - - 0 1', 'h7h6 d5c7 e8d7 c7a8', 1200, [0]],
          ['t2', 'r3k3/6p1/8/3N4/8/8/8/4K3 b - - 0 1', 'g7g6 d5c7 e8d7 c7a8', 900, [0]],
        ] },
      }))
      await page.goto('./')
      await page.locator('#tab-puzzles').click()
      await expect(page.locator('#puzzles-daily')).toContainText('Streak: 0 days')
      await page.locator('#puzzles-daily').getByRole('button', { name: 'Puzzle of the day' }).click()
      await expect(page.locator('#view-pt')).toBeVisible()
      await expect(page.locator('#pt-tactic-title')).toHaveText('Puzzle of the day · puzzle rated 1200')
      await expect(page.locator('#pt-tactic-status')).toContainText('find the best move for White')
      await tap(page, 'pt-board', 'd5', 'c7')
      await expect(page.locator('#pt-tactic-status')).toContainText('Your move again')
      await tap(page, 'pt-board', 'c7', 'a8')
      await expect(page.locator('#pt-tactic-status')).toContainText(/Solved! Your puzzle rating is \d+ \(\+\d+\)\. Daily streak: 1 day\./)
      await expect(page.locator('#pt-daily')).toContainText('Streak: 1 day (best 1)')
      await expect(page.locator('#pt-daily').getByRole('button', { name: 'Puzzle of the day ✓' })).toBeVisible()

      await page.locator('#pt-daily').getByRole('button', { name: 'PT’s puzzle for you' }).click()
      await expect(page.locator('#pt-tactic-title')).toContainText('PT’s puzzle for you')
      await expect(page.locator('#pt-tactic-title')).toContainText('rated 900')
      // Trying the puzzle of the day again doesn't change the rating.
      await page.locator('#pt-daily').getByRole('button', { name: 'Puzzle of the day ✓' }).click()
      await expect(page.locator('#pt-tactic-title')).toContainText('already tried today')
    })
  })

  test('reviews online games and gives advice', async ({ page }) => {
    await page.route('https://lichess.org/api/games/**', (route) =>
      route.fulfill({ body: JSON.stringify({ pgn: '[White "ann"]\n[Black "Bob"]\n[Result "0-1"]\n[Date "2026.12.01"]\n\n1. e4 d5 2. Qg4 Bxg4 0-1' }) + '\n' }),
    )
    await page.goto('./')
    await page.locator('#tab-pt').click()
    await page.locator('#pt-username').fill('ann')
    await page.locator('#pt-import-go').click()
    await expect(page.locator('#pt-import-status')).toContainText('Reviewed 1 game', { timeout: 30_000 })
    await expect(page.locator('#pt-advice')).toContainText('Keep your pieces protected')
    await expect(page.locator('#pt-themes li').first()).toContainText('For you')
    await page.locator('#pt-online-list button').click()
    await expect(page.locator('#pt-mistakes')).toContainText('Qg4')
    await page.locator('#pt-mistakes button').first().click()
    await expect(page.locator('#pt-review-move')).toContainText('Better was')
  })
})

test.describe('online play against another person', () => {
  test.skip(!ONLINE_SERVER_INSTALLED, 'needs the game server in server/ to be installed')
  test.describe.configure({ timeout: 120_000 })

  /** A second person, in their own browser, using the local game server. */
  async function player(browser: Browser): Promise<Page> {
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.addInitScript(() => {
      localStorage.setItem('coach.tour.done', '1')
      localStorage.setItem('coach.online.server', 'http://127.0.0.1:8787')
    })
    page.on('dialog', (dialog) => void dialog.accept())
    await page.goto('./')
    await page.locator('#tab-online').click()
    return page
  }

  /** Who plays White, from the status line. */
  async function whiteAndBlack(a: Page, b: Page): Promise<[Page, Page]> {
    await expect(a.locator('#online-game')).toBeVisible({ timeout: 15_000 })
    await expect(b.locator('#online-game')).toBeVisible({ timeout: 15_000 })
    await expect(a.locator('#online-status')).toContainText(/move/)
    // The page scrolls smoothly up to the board; let it finish before tapping squares.
    for (const page of [a, b]) {
      await expect.poll(async () => {
        const before = await page.evaluate(() => scrollY)
        await page.waitForTimeout(150)
        return before === (await page.evaluate(() => scrollY))
      }).toBe(true)
    }
    return (await a.locator('#online-status').textContent())!.startsWith('Your move') ? [a, b] : [b, a]
  }

  test('plays a private room game with PT helpers, ending in an agreed draw', async ({ browser }) => {
    const host = await player(browser)
    const friend = await player(browser)
    await expect(host.locator('#online-setup')).toBeVisible()
    await host.locator('#room-create').click()
    await expect(host.locator('#room-code-box')).toBeVisible()
    const code = (await host.locator('#room-code').textContent())!
    expect(code).toMatch(/^[A-Z2-9]{6}$/)

    await friend.locator('#room-join-code').fill(code.toLowerCase())
    await friend.locator('#room-join').click()
    await expect(friend.locator('#room-info')).toContainText('PT helpers on')
    await friend.locator('#room-join-confirm').click()

    const [white, black] = await whiteAndBlack(host, friend)
    await expect(white.locator('#online-clock-you')).toHaveText('You 10:00')
    await expect(white.locator('#online-info')).toContainText('PT helpers on')
    await tap(white, 'online-board', 'e2', 'e4')
    await expect(pieceOn(black, 'online-board', 'e4')).toHaveCount(1, { timeout: 10_000 })
    await expect(black.locator('#online-status')).toHaveText(/Your move/)
    await tap(black, 'online-board', 'e7', 'e5')
    await expect(white.locator('#online-status')).toHaveText('Your move.', { timeout: 10_000 })

    // The helper suggests a move, and counts down the hints.
    await white.locator('#online-hint').click()
    await expect(white.locator('#online-say')).toContainText('suggests', { timeout: 20_000 })
    await expect(white.locator('#online-hint')).toHaveText('Ask PT (2 left)')

    // Private rooms have typed chat, cleaned by the server, and quick messages.
    await white.locator('#chat-text').fill('Good shot, you bastard! see www.example.com')
    await white.locator('#chat-form button').click()
    await expect(black.locator('#chat-log')).toContainText('Opponent: Good shot, you b******! see [link removed]')
    await expect(white.locator('#chat-log')).toContainText('You: Good shot')
    await black.locator('#chat-mute').check()
    await white.getByRole('button', { name: 'Nice move!' }).click()
    await expect(black.locator('#chat-note')).toHaveText('1 message hidden while muted.')
    await expect(black.locator('#chat-log')).not.toContainText('Nice move!')

    await white.locator('#online-draw').click()
    await expect(black.locator('#online-draw')).toHaveText('Accept draw')
    await black.locator('#online-draw').click()
    await expect(white.locator('#online-status')).toContainText('Online game: Draw by agreement. Your rating is now about', { timeout: 60_000 })
    await expect(black.locator('#online-status')).toContainText('Your rating is now about', { timeout: 60_000 })
    // PT's full review opens in the PT tab.
    await white.locator('#online-review').click()
    await expect(white.locator('#view-pt')).toBeVisible()
    await expect(white.locator('#pt-review-summary')).toContainText('Online game: Draw by agreement.')
    // Back in the Online tab, the lobby is ready for another game.
    await white.locator('#tab-online').click()
    await white.locator('#online-leave').click()
    await expect(white.locator('#online-find')).toBeVisible()
    await expect(white.locator('#online-board')).toBeHidden()
  })

  test('finds a match with helpers off and plays it to a resignation', async ({ browser }) => {
    const a = await player(browser)
    const b = await player(browser)
    for (const page of [a, b]) {
      await page.locator('#online-time').selectOption('3+2')
      await page.locator('#online-helpers').uncheck()
      await page.locator('#online-find').click()
    }
    const [white, black] = await whiteAndBlack(a, b)
    await expect(white.locator('#online-hint')).toBeHidden()
    await expect(white.locator('#online-clock-opp')).toHaveText('Opponent 3:00')
    await tap(white, 'online-board', 'd2', 'd4')
    await expect(black.locator('#online-status')).toHaveText(/Your move/, { timeout: 10_000 })
    await tap(black, 'online-board', 'd7', 'd5')
    await expect(white.locator('#online-status')).toHaveText('Your move.', { timeout: 10_000 })
    await black.locator('#online-resign').click()
    await expect(white.locator('#online-status')).toContainText('You won by resignation.', { timeout: 10_000 })
    await expect(black.locator('#online-status')).toContainText('You lost by resignation.')
    await expect(white.locator('#online-status')).toContainText(/Your rating is now about \d+ \(\+/, { timeout: 60_000 })
    // Random matches have quick messages only, and they still work after the game.
    await expect(white.locator('#chat-form')).toBeHidden()
    await white.getByRole('button', { name: 'Good game!' }).click()
    await expect(black.locator('#chat-log')).toContainText('Opponent: Good game!')
    await expect(white.locator('#history-list li').first()).toContainText(/Won against an online player \(\d+\) by resignation/)
    await expect(white.locator('#online-status')).toContainText('Your rating is now about')
  })
})

test('can be played with the keyboard, and reads moves out', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('#app')).toBeVisible()
  const svg = page.locator('#play-board svg').first()
  await svg.focus()
  // The focus starts on a1: go right 4 files and up 1 rank to e2, pick up the pawn, go up 2 to e4 and put it down.
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowUp', 'Enter', 'ArrowUp', 'ArrowUp', 'Enter']) await page.keyboard.press(key)
  await expect(pieceOn(page, 'play-board', 'e4')).toHaveCount(1)
  await expect(page.locator('#play-board .sr-only')).toHaveText('White moves the pawn from e2 to e4.')
  await expect(page.locator('#play-board table')).toContainText(/pawn/i)
})
