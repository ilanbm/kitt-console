// kitt-console config. NO SECRETS HERE — this file ships in a public repo.
window.KITT_CONFIG = {
  // Worker repo shown by default (you can also type one on the login screen).
  defaultRepo: "ilanbm/kitt1",

  // OAuth "Sign in with GitHub" (optional). Leave blank to use paste-a-token only.
  // To enable: deploy auth/worker.js (see auth/README.md), register a GitHub OAuth App
  // with this site's URL as the callback, then set:
  oauthClientId: "",      // the OAuth App's Client ID — public, fine to commit here
  authExchangeUrl: "",    // your deployed worker, e.g. https://kitt-auth.you.workers.dev/exchange
};
