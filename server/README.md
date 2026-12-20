# Online game server

This small server lets Chess Opening Coach players play each other: matchmaking near your PT rating,
private rooms with a 6-character code, clocks, and the PT helper setting. It runs on
[Cloudflare Workers](https://workers.cloudflare.com/) with Durable Objects, on Cloudflare's free plan.

It stores no names, emails, accounts or chat (chat messages are only passed between the two players). Each player is only a random seat token, and finished games
are deleted after a day. Every move is checked on the server.

## Deploy it (once)

You need a free Cloudflare account and Node.js (from https://nodejs.org, the LTS version).

1. Sign up at https://dash.cloudflare.com/sign-up and confirm your email.
2. In PowerShell:

   ```powershell
   cd C:\Users\<you>\Ches_open\server
   npm install
   npx wrangler login
   npx wrangler deploy
   ```

   `wrangler login` opens your browser: press **Allow**. The first deploy may ask you to choose a
   `workers.dev` subdomain; any name is fine.
3. The deploy prints the server's address, such as `https://chess-coach-online.<name>.workers.dev`.
   Put it in `ONLINE_SERVER` in `src/online/client.ts` (or ask Claude to), then push. Online play
   switches on with the next site update.

The address is not a secret. Never commit Cloudflare API tokens: `wrangler login` keeps its sign-in
on your computer, outside this repository.

## Update it

After changes to `server/` or `src/online/protocol.ts`, run `npx wrangler deploy` again from this folder.

## Run it locally

`npm run dev` starts it at http://127.0.0.1:8787. To point the site at it in one browser, run this in
the browser console: `localStorage.setItem('coach.online.server', 'http://127.0.0.1:8787')`.
The site's browser tests start it by themselves when `server/node_modules` is installed.

## Limits

- Ratings are the players' own PT ratings, which are not checked, so this is for friendly games.
- Cloudflare's free plan allows about 100,000 requests a day.
- Allowed sites are listed in `ALLOWED_ORIGINS` in `wrangler.toml`.
