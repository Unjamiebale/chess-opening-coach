# Chess Opening Coach

A free chess opening website hosted on GitHub Pages.

The plan is in [plan.md](plan.md). Read it before starting any work, follow its milestones, and update it when decisions change.

## Ask questions

Ask any question that needs to be asked. If a requirement is unclear, a choice affects how the site behaves or looks, or something conflicts with the plan, ask before going ahead. Do not guess. The open questions are listed at the end of plan.md.

## Never push credentials

Never commit or push API keys, tokens, passwords or any other credentials to git. The repository is public.

- Keep secrets out of source files, tests, fixtures, logs and documentation.
- Lichess sign-in tokens exist only in the visitor's browser.
- Keep `.env` and key files listed in `.gitignore`.
- Before every commit, check the staged changes for credentials.
- If a credential is ever pushed, say so at once. It must be revoked, because removing it from git history is not enough.
