# Chess Opening Coach

A free website that names the opening in a chess game, shows other openings you could play and how your opponent can counter, and lets you practise any opening, with puzzles on the ones you choose.

**Site:** https://unjamiebale.github.io/chess-opening-coach/

Do not use it during an online game against someone else. That is against Lichess and Chess.com rules.

## Develop

Needs Node.js 24.

```sh
npm ci
npm run dev        # local site
npm test           # unit tests
npm run build      # output in dist/
npm run test:e2e   # browser tests (first: npx playwright install chromium)
```

Every push to `main` is tested and published by GitHub Actions.

See [plan.md](plan.md) for the plan.

## Credits

- Opening names: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0), copied into `data/`
- Board: [cm-chessboard](https://github.com/shaack/cm-chessboard) (MIT); pieces by Colin M.L. Burnett (CC BY-SA 3.0)
- Rules: [chess.js](https://github.com/jhlywa/chess.js) (BSD-2-Clause)
- Statistics: [Lichess](https://lichess.org)
