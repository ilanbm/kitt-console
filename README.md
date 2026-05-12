# kitt-console

A read-only web dashboard for [kitthub](https://github.com/ilanbm/kitthub) virtual
workers — see a worker's brain, conversations, workflow runs, and PRs (including the
nightly `dream:` PRs) on one page instead of clicking around GitHub.

Static page, no backend (except an optional ~50-line OAuth exchange Worker). It
lives in its own **public** repo because GitHub Pages doesn't serve private repos on
free/pro plans — but it reads your **private** worker repos just fine: the SPA runs
in *your* browser and uses *your* GitHub token, held only in this tab's
`sessionStorage`. Nothing about your private repos is in this repo, and a stranger
who loads the page sees an empty login screen.

## Use it

1. Open `https://ilanbm.github.io/kitt-console/` (once Pages is enabled) — or
   `…/kitt-console/?repo=owner/name` to jump straight to one worker (bookmark a URL
   per worker; the dashboard rewrites the URL to the worker you're viewing).
2. Paste a GitHub token with read access to your worker repo(s) —
   [fine-grained](https://github.com/settings/personal-access-tokens/new): Contents
   read · Issues read · Pull requests read · Actions read · Metadata read — and the
   `owner/repo` of a worker (defaults to whatever's in `config.js`).
3. Tabs: **Overview** (counts, recent runs, last dream PR) · **Brain** (IDENTITY /
   HEARTBEAT / AGENTS rendered, plus `skills/` `memory/` `projects/` `evals/` you can
   open) · **Conversations** (open issues) · **Runs** (workflow runs) · **PRs**.

Want a login button instead of pasting a token? Deploy the OAuth Worker — see
[`auth/README.md`](auth/README.md) — and fill in `config.js`.

## Files

- `index.html` · `style.css` · `app.js` — the SPA (vanilla, no build step)
- `config.js` — default repo + (optional) OAuth client ID & exchange URL. **No secrets.**
- `auth/worker.js` + `auth/README.md` — the optional OAuth `code → token` Worker
- `.nojekyll` — Pages serves the files as-is

## Status

First increment: read-only. Next, if it earns it — a "trigger a run" / "send a
message" action (via the GitHub API, as the logged-in user), then a service-Worker
PWA with push for "heartbeat found something" / "dream opened a PR". Markdown is
rendered with [marked](https://github.com/markedjs/marked) from a CDN and not yet
sanitized (it trusts your own repos' content) — add DOMPurify before pointing it at
anything you don't control.

## One rule

Never commit a token or secret into this repo. The OAuth design (exchange via a
serverless Worker, token stays browser-side, client secret on the Worker host) is
built so nothing sensitive is ever here.
