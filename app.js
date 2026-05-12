(() => {
  const CFG = window.KITT_CONFIG || {};
  const SS = window.sessionStorage;
  const $ = (id) => document.getElementById(id);

  let token = SS.getItem("kc_token") || "";
  let repo = new URLSearchParams(location.search).get("repo") || SS.getItem("kc_repo") || CFG.defaultRepo || "";

  // --- GitHub API ---
  async function gh(path, opts = {}) {
    const r = await fetch("https://api.github.com" + path, {
      ...opts,
      headers: {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(token ? { "Authorization": "Bearer " + token } : {}),
        ...(opts.headers || {}),
      },
    });
    if (!r.ok) {
      const body = await r.text().catch(() => "");
      throw new Error(`${r.status} ${r.statusText} — ${path}${body ? " — " + body.slice(0, 200) : ""}`);
    }
    return r.status === 204 ? null : r.json();
  }
  function b64utf8(b64) {
    const bin = atob((b64 || "").replace(/\s/g, ""));
    return new TextDecoder("utf-8").decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  }
  async function getFile(path) {
    const j = await gh(`/repos/${repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}`);
    return j && j.content ? b64utf8(j.content) : "";
  }
  async function listDir(path) {
    try { return await gh(`/repos/${repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}`); }
    catch { return []; }
  }

  // --- rendering ---
  function esc(s) { const d = document.createElement("div"); d.textContent = s == null ? "" : String(s); return d.innerHTML; }
  // TODO: sanitize with DOMPurify before innerHTML — this trusts the worker repo's markdown.
  function md(text) { try { return window.marked ? marked.parse(text || "") : `<pre>${esc(text)}</pre>`; } catch { return `<pre>${esc(text)}</pre>`; } }
  function badge(status, concl) {
    if (status && status !== "completed") return `<span class="badge running">${esc(status)}</span>`;
    const cls = concl === "success" ? "ok" : (concl === "skipped" || concl === "neutral" || concl === "cancelled") ? "skip" : "fail";
    return `<span class="badge ${cls}">${esc(concl || "?")}</span>`;
  }
  function runsTable(runs) {
    if (!runs || !runs.length) return `<p class="muted">no runs yet</p>`;
    return `<table>${runs.map((w) => `<tr>
      <td>${badge(w.status, w.conclusion)}</td>
      <td>${esc(w.name)}</td>
      <td class="muted">${esc(w.event)}</td>
      <td class="muted">${new Date(w.run_started_at || w.created_at).toLocaleString()}</td>
      <td><a href="${w.html_url}" target="_blank" rel="noopener">↗</a></td>
    </tr>`).join("")}</table>`;
  }

  // --- tabs ---
  const TABS = {
    overview: tabOverview, brain: tabBrain, conversations: tabConversations, runs: tabRuns, prs: tabPRs,
  };
  function selectTab(name) {
    if (!TABS[name]) name = "overview";
    SS.setItem("kc_tab", name);
    document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    const panel = $("panel");
    panel.innerHTML = `<p class="muted">loading…</p>`;
    TABS[name]().then((html) => { panel.innerHTML = html; }).catch((e) => {
      panel.innerHTML = `<p class="error">${esc(e.message || e)}</p>`;
    });
  }

  async function tabOverview() {
    const r = await gh(`/repos/${repo}`);
    const issues = (await gh(`/repos/${repo}/issues?state=open&per_page=100`)).filter((i) => !i.pull_request);
    const openPRs = await gh(`/repos/${repo}/pulls?state=open&per_page=100`);
    const runs = (await gh(`/repos/${repo}/actions/runs?per_page=10`)).workflow_runs || [];
    const allPRs = await gh(`/repos/${repo}/pulls?state=all&per_page=20&sort=updated&direction=desc`);
    const lastDream = allPRs.find((p) => /^dream:/i.test(p.title));
    return `
      <h2>${esc(r.name)} <span class="muted small">${r.private ? "private" : "public"} · default <code>${esc(r.default_branch)}</code></span></h2>
      ${r.description ? `<p>${esc(r.description)}</p>` : ""}
      <ul class="cards">
        <li><b>${issues.length}</b> open conversations &nbsp;<a href="${r.html_url}/issues" target="_blank" rel="noopener">↗</a></li>
        <li><b>${openPRs.length}</b> open PRs &nbsp;<a href="${r.html_url}/pulls" target="_blank" rel="noopener">↗</a></li>
        <li>last dream:&nbsp;${lastDream ? `<a href="${lastDream.html_url}" target="_blank" rel="noopener">${esc(lastDream.title)}</a> <span class="badge ${lastDream.merged_at ? "ok" : lastDream.state === "open" ? "running" : "skip"}">${lastDream.merged_at ? "merged" : esc(lastDream.state)}</span>` : "—"}</li>
      </ul>
      <h3>Recent workflow runs</h3>
      ${runsTable(runs.slice(0, 8))}
    `;
  }

  async function tabBrain() {
    const top = ["IDENTITY.md", "HEARTBEAT.md", "AGENTS.md"];
    const parts = [];
    for (const f of top) {
      try { parts.push(`<details ${f === "IDENTITY.md" ? "open" : ""}><summary>${esc(f)}</summary><div class="md">${md(await getFile(f))}</div></details>`); }
      catch { parts.push(`<details><summary>${esc(f)}</summary><p class="muted">not found</p></details>`); }
    }
    for (const dir of ["skills", "memory", "projects", "evals"]) {
      const entries = await listDir(dir);
      const items = Array.isArray(entries)
        ? entries.map((e) => `<li><code>${esc(dir)}/${esc(e.name)}</code>${e.type === "file" ? ` &nbsp;<a href="#" data-file="${esc(dir + "/" + e.name)}">view</a>` : " <span class=\"muted small\">(folder)</span>"}</li>`).join("")
        : `<li class="muted">—</li>`;
      parts.push(`<details><summary>${esc(dir)}/</summary><ul class="files">${items}</ul></details>`);
    }
    return parts.join("");
  }

  async function tabConversations() {
    const issues = (await gh(`/repos/${repo}/issues?state=open&per_page=50&sort=updated`)).filter((i) => !i.pull_request);
    if (!issues.length) return `<p class="muted">no open conversations</p>`;
    return `<ul class="issues">${issues.map((i) => `<li>
      <a href="${i.html_url}" target="_blank" rel="noopener">#${i.number} ${esc(i.title)}</a>
      ${(i.labels || []).map((l) => `<span class="label">${esc(l.name)}</span>`).join("")}
      <span class="muted small">· updated ${new Date(i.updated_at).toLocaleDateString()} · ${i.comments} comments</span>
    </li>`).join("")}</ul>`;
  }

  async function tabRuns() {
    const runs = (await gh(`/repos/${repo}/actions/runs?per_page=30`)).workflow_runs || [];
    return `<h3>Workflow runs (recent)</h3>${runsTable(runs)}`;
  }

  async function tabPRs() {
    const prs = await gh(`/repos/${repo}/pulls?state=all&per_page=30&sort=updated&direction=desc`);
    if (!prs.length) return `<p class="muted">no PRs</p>`;
    return `<ul class="issues">${prs.map((p) => `<li>
      <span class="badge ${p.merged_at ? "ok" : p.state === "open" ? "running" : "skip"}">${p.merged_at ? "merged" : esc(p.state)}</span>
      <a href="${p.html_url}" target="_blank" rel="noopener">#${p.number} ${esc(p.title)}</a>
      ${/^dream:/i.test(p.title) ? `<span class="label">dream</span>` : ""}
      <span class="muted small">· ${new Date(p.updated_at).toLocaleDateString()}</span>
    </li>`).join("")}</ul>`;
  }

  // --- file viewer (the "view" links in Brain) ---
  document.addEventListener("click", async (e) => {
    const a = e.target.closest("a[data-file]");
    if (!a) return;
    e.preventDefault();
    const panel = $("panel");
    const prev = panel.innerHTML;
    panel.innerHTML = `<p><a href="#" id="kc-back">← back</a> &nbsp;<code>${esc(a.dataset.file)}</code></p><div class="md">loading…</div>`;
    $("kc-back").onclick = (ev) => { ev.preventDefault(); panel.innerHTML = prev; };
    try { panel.querySelector(".md").innerHTML = md(await getFile(a.dataset.file)); }
    catch (err) { panel.querySelector(".md").innerHTML = `<p class="error">${esc(err)}</p>`; }
  });

  // --- views ---
  function showAuth() {
    $("auth").hidden = false; $("dash").hidden = true; $("signout").hidden = true;
    $("who").textContent = "";
    const oauthOk = !!(CFG.authExchangeUrl && CFG.oauthClientId);
    $("oauth-btn").hidden = !oauthOk;
    const hint = $("oauth-hint"); if (hint) hint.hidden = oauthOk;
    if (repo) $("repo").value = repo;
  }
  async function showDash() {
    $("auth").hidden = true; $("dash").hidden = false; $("signout").hidden = false;
    // reflect the worker in the URL so it's bookmarkable: one URL per worker
    history.replaceState({}, "", location.pathname + "?repo=" + encodeURIComponent(repo));
    $("repo-line").innerHTML = `repo: <code>${esc(repo)}</code>`;
    try { const me = await gh("/user"); $("who").textContent = "@" + me.login; } catch { $("who").textContent = ""; }
    selectTab(SS.getItem("kc_tab") || "overview");
  }
  function signOut() { token = ""; SS.removeItem("kc_token"); showAuth(); }

  // --- OAuth callback (only if config has authExchangeUrl) ---
  async function handleOAuthCallback() {
    const code = new URLSearchParams(location.search).get("code");
    if (!code || !CFG.authExchangeUrl) return false;
    history.replaceState({}, "", location.pathname);
    try {
      const r = await fetch(CFG.authExchangeUrl, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }),
      });
      const data = await r.json();
      if (data.access_token) { token = data.access_token; SS.setItem("kc_token", token); return true; }
      $("auth-error").textContent = "OAuth exchange failed: " + (data.error_description || data.error || r.status);
      $("auth-error").hidden = false;
    } catch (err) {
      $("auth-error").textContent = "OAuth exchange failed: " + err;
      $("auth-error").hidden = false;
    }
    return false;
  }

  // --- wiring ---
  $("token-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const t = $("token").value.trim(), rp = $("repo").value.trim() || CFG.defaultRepo || "";
    if (!t) { $("auth-error").textContent = "Need a token."; $("auth-error").hidden = false; return; }
    if (!/^[\w.-]+\/[\w.-]+$/.test(rp)) { $("auth-error").textContent = "Repo must be owner/name."; $("auth-error").hidden = false; return; }
    token = t; repo = rp; SS.setItem("kc_token", token); SS.setItem("kc_repo", repo);
    $("token").value = ""; $("auth-error").hidden = true;
    showDash().catch((err) => { $("auth-error").textContent = String(err); $("auth-error").hidden = false; showAuth(); });
  });
  $("signout").addEventListener("click", signOut);
  document.querySelectorAll("#tabs button").forEach((b) => b.addEventListener("click", () => selectTab(b.dataset.tab)));
  $("oauth-btn").addEventListener("click", () => {
    const u = new URL("https://github.com/login/oauth/authorize");
    u.searchParams.set("client_id", CFG.oauthClientId);
    u.searchParams.set("scope", "repo");
    u.searchParams.set("redirect_uri", location.origin + location.pathname);
    location.href = u.toString();
  });
  $("make-token-btn").addEventListener("click", () => {
    window.open("https://github.com/settings/personal-access-tokens/new", "_blank", "noopener");
  });

  // --- boot ---
  (async () => {
    if (location.search.includes("code=")) await handleOAuthCallback();
    if (token && repo) { try { await showDash(); return; } catch { /* fall through to auth */ } }
    showAuth();
  })();
})();
