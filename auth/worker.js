// kitt-console — OAuth code→token exchange (Cloudflare Worker).
//
// Why this exists: the SPA is static and public, so it can't hold the GitHub OAuth
// App's *client secret*. This tiny Worker does — and only that: it takes the `code`
// the SPA got from GitHub's authorize redirect, exchanges it for an access token,
// and hands the token back to the SPA. The token then lives in the browser tab
// (sessionStorage) and is used only against api.github.com. The client secret never
// leaves this Worker; it's never in the public repo, never in the SPA.
//
// Deploy: see auth/README.md.

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return cors(new Response(null, { status: 204 }));
    const url = new URL(request.url);
    if (url.pathname !== "/exchange" || request.method !== "POST") {
      return cors(new Response("not found", { status: 404 }));
    }
    let code;
    try { code = (await request.json()).code; } catch { return cors(json({ error: "bad_request" }, 400)); }
    if (!code) return cors(json({ error: "missing_code" }, 400));
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
      return cors(json({ error: "server_not_configured", error_description: "set GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET as Worker secrets" }, 500));
    }
    const resp = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { "content-type": "application/json", "accept": "application/json" },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
      }),
    });
    const data = await resp.json();           // { access_token, scope, token_type } | { error, error_description, ... }
    return cors(json(data, data.access_token ? 200 : 400));
  },
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });
}
function cors(resp) {
  const h = new Headers(resp.headers);
  // For a personal console this is fine; tighten to your Pages origin if you like:
  //   h.set("access-control-allow-origin", "https://<you>.github.io");
  h.set("access-control-allow-origin", "*");
  h.set("access-control-allow-methods", "POST, OPTIONS");
  h.set("access-control-allow-headers", "content-type");
  return new Response(resp.body, { status: resp.status, headers: h });
}
