# auth/ — the OAuth exchange Worker

The console works fine without this — just paste a fine-grained GitHub token on the
login screen. This adds a "Sign in with GitHub" button instead, so you don't paste
tokens. It's a ~50-line Cloudflare Worker that does *only* the OAuth `code → token`
exchange (because the SPA, being static and public, can't hold the OAuth client
secret). The secret lives in the Worker, never in this repo.

## Deploy (one-time)

1. **Register a GitHub OAuth App** — github.com/settings/developers → *New OAuth App*:
   - **Homepage URL**: your console's URL (e.g. `https://<you>.github.io/kitt-console/`)
   - **Authorization callback URL**: the *same* console URL (the SPA reads `?code=` off it)
   - Create it → note the **Client ID**; generate a **Client Secret**.
2. **Deploy `worker.js`** to Cloudflare Workers — run these from this `auth/`
   directory (the `wrangler.toml` here already points `main` at `worker.js`):
   ```
   npm i -g wrangler          # or: npx wrangler ...
   wrangler login             # one-time browser auth to Cloudflare
   wrangler secret put GITHUB_CLIENT_ID        # paste the Client ID
   wrangler secret put GITHUB_CLIENT_SECRET    # paste the Client Secret
   wrangler deploy
   ```
   You'll get a URL like `https://kitt-auth.<you>.workers.dev`. The endpoint is
   `POST /exchange`.
   (Any small serverless host works — Vercel/Netlify function, Deno Deploy — the
   logic is the same: read `{code}`, POST to `github.com/login/oauth/access_token`
   with your `client_id`+`client_secret`, return the JSON.)
3. **Wire it into the console** — edit `../config.js`:
   ```js
   oauthClientId: "<your OAuth App Client ID>",
   authExchangeUrl: "https://kitt-auth.<you>.workers.dev/exchange",
   ```
   Commit and push. The "Sign in with GitHub" button now appears.

## Notes

- The Worker holds the **client secret** — guard it like any secret. It's a Worker
  secret (`wrangler secret put`), not in this repo, not in the SPA.
- `access-control-allow-origin` is `*` in the stub — fine for a personal console;
  tighten it to your Pages origin in `worker.js` if you want.
- The token the user gets is a normal GitHub OAuth token with `repo` scope (read +
  write); the console only *reads*. If you'd rather it be read-only, you can't
  narrow an OAuth token's scope after the fact — use the paste-a-token path with a
  read-only fine-grained PAT instead.
