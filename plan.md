# Chess Opening Coach: project plan

A free website on GitHub Pages that names the opening in a game, shows other openings you could play, suggests how the opponent can counter, and lets you practise any opening.

## Features

1. **Play on the board:** tap a piece, then tap a highlighted square. One person can move both sides, or two people can share the screen. Includes undo, flip and reset.
2. **Identify:** play moves, paste a PGN, or import a finished game from Lichess or Chess.com by username, and see the opening name and ECO code, updating after every move. Transpositions are matched by position, not only by move order.
3. **Alternatives:** from the current position, list other named openings you can still reach, and the move that leads to each.
4. **Counters:** for the other side, list the best replies, with how often each is played and how it scores.
5. **Learn:** search any opening, step through it, then drill it from either colour. Missed lines come back sooner. Progress is saved in the browser.

6. **Theory pages:** each lesson shows a full page: what the opening is, why every move is played, both sides' plans, when to play it, what to play it against and why, and what to watch out for. 116 families are written by hand (the 5 starters and the fun lines in more depth); other moves get automatic notes, marked as such. An opening library on the Learn page lists every hand-written family in groups: 1.e4 and 1.d4 for each colour, and other first moves.
7. **Works offline:** can be added to an iPhone home screen and used without internet. Statistics, sign-in and game import need a connection.
9. **PT (personal trainer):** play games against Stockfish, which adapts to your level: it gets stronger when you win and easier when you lose, and keeps an estimated rating. PT can warn you after a big mistake (with take back and hint). After each game, and for your recent Lichess or Chess.com games, it reviews your moves: accuracy, blunders, mistakes and inaccuracies, what kind of mistake each was (hung a piece, missed a fork, missed or allowed a mate), the better move, and where you left opening theory. A coach report then recommends tactics themes, openings to learn and opening puzzles. Tactics come from an offline set of 2,812 Lichess puzzles in 13 themes, picked near your tactics rating.
8. **Puzzles:** choose openings (or a starter pick) and solve puzzles from them and their variations, with hints. Types: find the move, name the opening, name the counter (the name of the opponent's reply to your opening), or mixed. Missed puzzles come back.

**Players:** all levels, on phones and computers. A level selector sets the rating range for statistics, and includes a masters option. Explanations use plain language.

"Any opening" means every opening and variation in the Lichess opening dataset. A hand-picked list of fun mates, gambits and traps (Scholar's, Légal's, three ICBMs (White's after 1.e4 or 1.Nf3, and Black's), the Siberian, Fishing Pole and Kieninger traps, Noah's Ark, the Würzburger, Marshall, Rubinstein, Tarrasch, Magnus Smith and Halosar traps, the Opera Game, joke openings like the Double Bongcloud, and more; 58 in all) sits above the search. Search also knows common other names: "Spanish" finds the Ruy Lopez, "Russian" the Petrov.

## Constraints

- **Free:** GitHub Pages hosting, a public repository, no paid services.
- **Static only:** there is no server, so no secret key can be stored in the site.
- **Fair play:** using this during an online game against another person breaks Lichess and Chess.com rules and can get the account banned. The site is for study, review, and casual games where both players agree. It does not read moves from live games.

## Technology

| Part | Choice | Licence |
|---|---|---|
| Build | Vite + TypeScript | MIT / Apache-2.0 |
| Rules and PGN | chess.js | BSD-2-Clause |
| Board | cm-chessboard | MIT |
| Opening names | [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) | CC0 |
| Move statistics | Lichess Opening Explorer (`explorer.lichess.org`) | Free, needs sign-in |
| Engine | Stockfish 19 lite, single-threaded WASM (`stockfish` on npm), about 1.9 MB | GPL-3.0 |
| Tactics | [Lichess puzzle database](https://database.lichess.org/#puzzles), a 2,812-puzzle sample in `public/tactics.json` | CC0 |
| Tests | Vitest, Playwright | MIT / Apache-2.0 |
| Deploy | GitHub Actions to GitHub Pages | free for public repos |

Statistics by rating level need "Sign in with Lichess" (OAuth with PKCE, which works from a static site). The masters statistics answered without sign-in when tested on 16 December 2026, but the API spec lists sign-in for them too, so do not rely on it. Names, alternatives and drills must work without signing in. Without statistics, counters show known replies from the dataset, with no claim that they are best.

Game import reads finished games only, from the public Lichess and Chess.com APIs. In testing on 16 December 2026, Lichess returned "Not found" for game downloads without sign-in, so the site sends the sign-in token when there is one.

Because the site includes Stockfish, the project is licensed under GPL-3.0 (see `LICENSE`). The single-threaded engine needs no special server headers, so it runs on GitHub Pages. It needs iOS 16 or later on iPhones. `scripts/build-tactics.mjs` rebuilds the puzzle sample; it streams only the start of the database.

## Layout

```
src/
  data/       generated opening index
  openings/   identify, alternatives, counters
  explorer/   Lichess sign-in, requests, caching
  import/     Lichess and Chess.com game import
  trainer/    drills and review schedule
  coach/      PT: engine, game review, profile and advice, tactics
  ui/         board and pages
scripts/      build the index from the TSV files
tests/
.github/workflows/deploy.yml
```

## Milestones

Each one ends with something that runs and has passing tests.

- [x] 1. Project skeleton, tap-to-move board, deploy to GitHub Pages
- [x] 2. Build the opening index; identify openings from moves, PGN and imported games
- [x] 3. Alternatives panel
- [x] 4. Lichess sign-in and counters panel
- [x] 5. Opening search, lessons and drills
- [ ] 6. Mobile layout, accessibility, README

## Network access needed during development

| Host | Why |
|---|---|
| `github.com`, `api.github.com`, `raw.githubusercontent.com` | code and opening data (reachable now) |
| `registry.npmjs.org` | packages (reachable now) |
| `lichess.org` | sign-in and game import (approved; the home page shows a bot check to scripts) |
| `explorer.lichess.org` | move statistics (reachable now) |
| `api.chess.com` | game import (needs approval) |
| `unjamiebale.github.io` | checking the published site (needs approval) |

Node.js is not installed in the sandbox. Install it with `sudo apt-get install nodejs-24`.

## Decisions

- GitHub account `Unjamiebale`; public repository `chess-opening-coach`.
- Site address: `https://unjamiebale.github.io/chess-opening-coach/`
- Input: tapping the board, PGN, and import from Lichess or Chess.com.
- All skill levels; phones and computers.
- No preference for name or look; keep the working name.

- Sign in with Lichess: approved.
- PT: Stockfish (project becomes GPL-3.0); reviews games against PT and online games; offline Lichess tactics set; strength adapts to your results.
- Learn page: an opening library of all theory pages, 20 more families (66 in all) and 7 more fun lines (20 in all).
- 50 more theory families (116 in all) and 25 more fun lines (46 in all), in groups: quick mates, gambits and traps, famous games, just for laughs. The Ruy Lopez page is titled "Spanish Opening (Ruy Lopez)".
- Learn: practice hides the moves and the study page; the study page and the opening lists fold away (and stay folded); every opening has a "Variations" card that steps through all its named variations with Next and Previous (336 for the Sicilian, 177 for the King's Gambit, 255 for the Queen's Gambit). Variations without a hand-written page get automatic move notes.
- Online play (its own Online tab at the top, with its own board): matchmaking near your PT rating (the allowed gap widens from 100 to 400 the longer you wait), private rooms with a 6-character code, time controls 3+2, 5+3, 10+5, 15+10 or unlimited, draw offers, resigning, claiming the win if the opponent is gone for a minute. PT reviews every finished game, and the result changes your PT rating (with the margin rule); "See PT’s review" opens the full review in the PT tab.
- Online chat: private rooms have typed chat (up to 150 characters) plus quick messages; random matches with strangers have quick messages only ("Good luck!", "Good game!" and so on). The server stars out rude words, removes links, limits each player to 5 messages in 10 seconds, and never stores chat. Each player can mute the other. Chat still works after the game until you go back to the lobby.
- My games (PT tab): your finished PT and online games (the last 100, kept in this browser), each with Replay (opens it on the Board tab) and Copy PGN (to import into Lichess or any chess program).
- Daily puzzles (in PT and the Puzzles tab): the puzzle of the day (the same for everyone, chosen from the date, rated 1100 to 1900) and PT's puzzle for you (on the theme PT's advice or your weakest theme points to, near your puzzle rating, kept for the day). Only the first try counts for the puzzle rating (the separate tactics rating, not the PT playing rating). Finishing either keeps a streak of days going; a missed day resets it, and the best streak is kept.
- My repertoire (Puzzles tab, beside Opening puzzles): the lines you play as White and as Black, one move of yours per position (the opponent's replies can branch). Add an opening from the book (optionally with up to 60 of its named variations; ones that disagree with a move you already play are skipped), from Learn ("Add to my repertoire"), or move by move on the board (Edit a line to extend it or branch). Replacing a move you already play asks first. Training: the trainer plays the opponent's moves, you answer; Show me reveals the move. Each line has spaced repetition (a clean run: 1, 3, 7, 14 then 30 days; a mistake: due again now).
- Accessibility: every board can be played with the keyboard (Tab to the board, arrow keys, Enter to pick up and put down), each new move is read out in words to screen readers, the position is also given as a hidden table, buttons show a clear focus outline, and a skip link jumps to the content.
- PT's speech box is white text on black, framed with a white line.
- 500 more theory pages, in the opening library (src/theory/library/pages-01 to pages-10, about 50 each): first gambits and other fun openings from the book, then the book families that still had no page, then the variations with the most theory behind them, then rare gambits. 585 book names point to them; where two names reach the same position, one page covers both. Names that already sit on an existing page's main line were left to that page. Pages load only when opened (the app keeps them for offline use); scripts/build-shelf.ts writes the list the Learn page shows.
- PT helpers in online games: both players get 3 hints from a PT 300 below their own rating. A setting turns helpers off, and then you are only paired with players who also have them off; a private room's creator can switch them off for that room. Secret one-sided help is not offered: it would be cheating against an opponent who doesn't know.
- The online server is in server/ (Cloudflare Workers with Durable Objects, free plan), deployed by the owner with wrangler. Until its address is set in src/online/client.ts, the site says online play is not switched on.
- PT rating: a crushing win or loss changes it up to 1.5 times as much, a close one 0.75 times. The margin averages the winner's accuracy, the loser's blunders, the material lead at the end and how quickly it was over.
- PT talks during games, in text (no voice, as decided): it names the opening, says when the book ends, comments on your mistakes and good moves, castling and captures, says when someone is clearly better, and explains its own moves. A switch turns it off.
- Every PT tactics theme opens with a lesson first: the idea, how to spot it, and two worked examples to try on the board, then puzzles.
- A tutorial pops up on the first visit (a tour of the site, and the rules of chess with small diagrams). The ? button at the top opens it again.
- 12 more fun lines, checked against Wikipedia's articles on named chess traps and irregular openings (explanations in our own words).
- A draw (stalemate, repetition, too little material, 50-move rule) greys both kings' squares with a ½ badge.
- A knight-first ICBM (1.Nf3 d5 2.e4). Every board marks checkmate like chess.com: the mated king's square red with a # badge, the winner's green with a crown.

## Open questions

- None at present.

## Still to check
- Library pages: 1,335 of the 5,517 move notes are bare ("Takes.", "Develops."), mostly in the later batches and rare gambits; a pass to expand them is still to do.
- Online play: the server is deployed at https://chess-coach-online.unjamiebale.workers.dev; try a real game between two phones.
- PT on a real iPhone SE: engine speed, and that it loads in the home-screen app (needs iOS 16+).

- Real Lichess sign-in, level statistics and game import (tests use fakes).
- Real Chess.com import.
- A real phone.
- Accessibility: keyboard play and screen-reader move announcements are done; still to check with a real screen reader (VoiceOver on the iPhone).
