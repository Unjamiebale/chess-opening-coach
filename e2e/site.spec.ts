import { expect, test, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  // Lichess is faked, so the tests do not depend on it.
  await page.route('https://explorer.lichess.org/**', (route) =>
    route.fulfill({ json: { moves: [{ san: 'Nf3', white: 500, draws: 200, black: 300 }] } }),
  )
})

const tap = async (page: Page, board: string, from: string, to: string) => {
  await page.locator(`#${board} [data-square="${from}"]`).last().click({ force: true })
  await page.locator(`#${board} [data-square="${to}"]`).last().click({ force: true })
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
  await page.screenshot({ path: 'test-results/phone.png' })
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
  expect(await page.locator('#library li').count()).toBeGreaterThanOrEqual(66)
})

test('new fun traps are listed and explained', async ({ page }) => {
  await page.goto('./')
  await page.locator('#tab-learn').click()
  await page.locator('#fun-list').getByRole('button', { name: /Siberian Trap/ }).click()
  await expect(page.locator('#lesson-side')).toHaveValue('b')
  await expect(page.locator('#theory')).toContainText('removes the defender of h2')
})
