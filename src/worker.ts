import { escapeAttr, escapeHtml, isSafeKey } from "./escape.js";
import { COMPONENT_NAMES } from "./library.js";
import { OPENUI_PRESETS, PRESET_LIST } from "./presets.js";
import { buildOpenUiSystemPrompt } from "./prompt.js";
import { chunkOpenUiText, createOpenUiSseStream } from "./sse.js";

export interface Env {
  ASSETS: Fetcher;
  NULL_AI_GATEWAY?: Fetcher;
  GATEWAY_TOKEN?: string;
}

const GATEWAY_URL = "https://null-ai-gateway.admin-null0.workers.dev/v1/chat/completions";
const MAX_PROMPT_CHARS = 600;
const MAX_ACTION_BODY_BYTES = 16_384;

const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

function withSecurityHeaders(res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

function isSameOriginPost(req: Request, url: URL): boolean {
  const secFetch = req.headers.get("sec-fetch-site");
  if (secFetch && secFetch !== "same-origin" && secFetch !== "none") {
    return false;
  }
  const origin = req.headers.get("origin");
  if (origin) {
    try {
      const originUrl = new URL(origin);
      if (originUrl.host !== url.host) return false;
    } catch {
      return false;
    }
  }
  return req.headers.get("hx-request") === "true";
}

function renderWorkbenchHtml(): string {
  const presetButtons = PRESET_LIST.map(
    (p, idx) =>
      `<button type="button" class="preset-btn${idx === 0 ? " is-active" : ""}" data-preset="${escapeAttr(p.id)}" aria-pressed="${idx === 0 ? "true" : "false"}"><span class="preset-idx">0${idx + 1}</span><span>${escapeHtml(p.label)}</span></button>`
  ).join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <meta name="description" content="openui-htmx: zero-client-framework HTMX + SSE hypermedia streaming renderer for OpenUI Lang 1.0/1.1."/>
  <meta name="htmx-config" content='{"includeIndicatorStyles":false,"allowEval":false,"selfRequestsOnly":true,"historyCacheSize":0}'/>
  <title>openui-htmx — Hypermedia Streaming Renderer for OpenUI Lang</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg"/>
  <link rel="stylesheet" href="/app.css"/>
</head>
<body>
  <a class="skip-link" href="#openui-surface">Skip to rendered surface</a>

  <header class="masthead">
    <div class="masthead-inner">
      <div class="brand">
        <svg class="brand-mark" viewBox="0 0 32 32" role="img" aria-label="openui-htmx mark">
          <title>openui-htmx mark</title>
          <rect x="2" y="2" width="28" height="28" rx="4" class="mark-frame"/>
          <path d="M9 11h14M9 16h9M9 21h12" class="mark-lines"/>
          <circle cx="22.5" cy="16" r="2.5" class="mark-pulse"/>
        </svg>
        <div class="brand-copy">
          <span class="brand-name">openui-htmx</span>
          <span class="brand-sub">OpenUI Lang 1.0 · Hypermedia Renderer</span>
        </div>
      </div>

      <nav class="masthead-nav" aria-label="Resources">
        <span class="nav-pill" title="Components in default schema">${COMPONENT_NAMES.length} components</span>
        <span class="nav-pill">0 React · 0 build step</span>
        <a class="nav-link" href="https://github.com/AdminNull0/openui-htmx" target="_blank" rel="noopener noreferrer">GitHub</a>
        <a class="nav-link" href="/health" target="_blank" rel="noopener noreferrer">Health</a>
      </nav>
    </div>
  </header>

  <main class="shell">
    <section class="hero-strip" aria-labelledby="hero-title">
      <div class="hero-lead">
        <p class="hero-kicker">Burn The Chat · Renderer Track</p>
        <h1 id="hero-title">Stream OpenUI Lang as <em>pure HTML5.</em></h1>
        <p class="hero-desc">Zero virtual DOM. Zero client framework. Every streamed LLM token compiles server-side into minimal <code>hx-swap-oob</code> fragments while preserving live input focus.</p>
      </div>
      <dl class="spec-strip" aria-label="Architecture guarantees">
        <div class="spec-cell">
          <dt>01 / Spec</dt>
          <dd><code>@openuidev/lang-core</code> 1.3.0</dd>
        </div>
        <div class="spec-cell">
          <dt>02 / Transport</dt>
          <dd>SSE + <code>hx-swap-oob</code></dd>
        </div>
        <div class="spec-cell">
          <dt>03 / Client JS</dt>
          <dd>HTMX 2.0 + SSE ext</dd>
        </div>
        <div class="spec-cell">
          <dt>04 / Security</dt>
          <dd>Strict CSP · No inline JS</dd>
        </div>
      </dl>
    </section>

    <section class="control-bar" aria-label="Stream controls">
      <div class="presets-group" role="group" aria-label="OpenUI Lang programs">
        ${presetButtons}
      </div>

      <form id="prompt-form" class="prompt-form" novalidate>
        <label class="sr-only" for="prompt-input">Describe a UI to generate live with AI</label>
        <input id="prompt-input" name="prompt" type="text" maxlength="${MAX_PROMPT_CHARS}" placeholder="Describe any UI to stream live from AI…" autocomplete="off"/>
        <button id="prompt-submit" type="submit" class="oui-btn oui-btn--primary">Generate Live</button>
      </form>
    </section>

    <section class="telemetry-bar" aria-live="polite" aria-label="Live stream telemetry">
      <div class="telemetry-left">
        <span id="stream-status" class="status-chip status-chip--idle">Idle · ready</span>
        <div id="stream-telemetry" class="tel-list">
          <span class="tel-pill"><strong>0</strong> chunks</span>
          <span class="tel-pill"><strong>0</strong> B</span>
          <span class="tel-pill"><strong>0</strong> OOB patches</span>
          <span class="tel-pill"><strong>0</strong> skipped</span>
          <span class="tel-pill"><strong>0</strong> stmts</span>
        </div>
      </div>
      <div class="telemetry-right">
        <button id="replay-btn" type="button" class="oui-btn oui-btn--ghost">Replay Stream</button>
        <button id="stop-btn" type="button" class="oui-btn oui-btn--ghost" disabled>Stop</button>
      </div>
    </section>

    <section class="workbench" aria-label="Split-pane hypermedia workbench">
      <div class="pane pane--surface">
        <div class="pane-head">
          <span class="pane-title">Rendered Hypermedia Surface</span>
          <span class="pane-meta">Semantic HTML5 + Token-Styled SVG</span>
        </div>
        <div id="openui-surface" class="surface-body" aria-live="polite">
          <div class="oui-empty-inline">Select a program above or enter a prompt to stream live OpenUI Lang into pure HTML5.</div>
        </div>
        <div id="action-result" class="action-tray" aria-live="polite">
          <span class="action-tray-k">Action Round-Trip</span>
          <span class="action-tray-v">Submit any streamed form or button to inspect the CSRF-verified HTMX response.</span>
        </div>
      </div>

      <aside class="pane pane--wire" aria-label="OpenUI Lang source and SSE wire inspector">
        <div class="pane-head pane-head--wire">
          <span class="pane-title">OpenUI Lang Source</span>
          <span class="pane-meta">Streaming line buffer</span>
        </div>
        <pre id="openui-source" class="wire-source">Waiting for stream…</pre>

        <details class="wire-disclosure" open>
          <summary class="wire-summary">
            <span>SSE <code>hx-swap-oob</code> Wire Frames</span>
            <span class="wire-meta">Live protocol trace</span>
          </summary>
          <div id="sse-wire-log" class="wire-log" role="log" aria-live="off"></div>
        </details>
      </aside>
    </section>
  </main>

  <footer class="footer">
    <div class="footer-inner">
      <span>Built for <strong>Burn The Chat</strong> (OpenUI Buildathon · Renderer Track)</span>
      <span>MIT / Apache-2.0 · Zero client framework · Strict ASVS CSP</span>
    </div>
  </footer>

  <script src="/vendor/htmx.min.js" defer></script>
  <script src="/vendor/sse.js" defer></script>
  <script src="/app.js" defer></script>
</body>
</html>`;
}

async function* streamFromGateway(prompt: string, env: Env): AsyncGenerator<string> {
  if (!env.GATEWAY_TOKEN) {
    throw new Error("Live AI gateway token is not configured on this Worker.");
  }

  const reqInit: RequestInit = {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GATEWAY_TOKEN}`,
      "Content-Type": "application/json",
      "User-Agent": "openui-htmx/1.0",
      "x-null-task": "code",
      "x-null-fallback": "true",
    },
    body: JSON.stringify({
      model: "code",
      temperature: 0.2,
      max_tokens: 1400,
      messages: [
        { role: "system", content: buildOpenUiSystemPrompt() },
        { role: "user", content: prompt },
      ],
    }),
  };

  // Prefer Cloudflare Service Binding inside same-account Workers (avoids workers.dev loop 404).
  const upstream = env.NULL_AI_GATEWAY
    ? await env.NULL_AI_GATEWAY.fetch(new Request(GATEWAY_URL, reqInit))
    : await fetch(GATEWAY_URL, reqInit);

  if (!upstream.ok || !upstream.body) {
    throw new Error(`AI gateway returned HTTP ${upstream.status}`);
  }

  const contentType = upstream.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream")) {
    const data = (await upstream.json()) as {
      choices?: Array<{ message?: { content?: string }; text?: string }>;
    };
    const raw = data.choices?.[0]?.message?.content ?? data.choices?.[0]?.text ?? "";
    const cleaned = raw.replace(/```[a-z]*\r?\n?/gi, "").replace(/```/g, "").trim();
    if (!cleaned) {
      throw new Error("Upstream model returned an empty completion.");
    }
    for (let i = 0; i < cleaned.length; i += 28) {
      yield cleaned.slice(i, i + 28);
      await new Promise((r) => setTimeout(r, 22));
    }
    return;
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let emittedAny = false;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      const lines = pending.split(/\r?\n/);
      pending = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
          };
          const chunk =
            parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content ?? "";
          if (chunk) {
            emittedAny = true;
            // Strip accidental markdown fences emitted by models
            const cleaned = chunk.replace(/```[a-z]*\n?/gi, "");
            if (cleaned) yield cleaned;
          }
        } catch {
          // Ignore malformed keep-alive fragments
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  if (!emittedAny) {
    throw new Error("Upstream model returned an empty completion.");
  }
}

async function handleAction(req: Request, url: URL): Promise<Response> {
  if (!isSameOriginPost(req, url)) {
    return withSecurityHeaders(
      new Response(
        `<div class="action-err" role="alert"><strong>Forbidden:</strong> Cross-origin or non-HTMX action request rejected (CSRF guard).</div>`,
        { status: 403, headers: { "Content-Type": "text/html; charset=utf-8" } }
      )
    );
  }

  const contentLen = Number(req.headers.get("content-length") ?? "0");
  if (contentLen > MAX_ACTION_BODY_BYTES) {
    return withSecurityHeaders(
      new Response(
        `<div class="action-err" role="alert">Payload exceeds ${MAX_ACTION_BODY_BYTES} byte cap.</div>`,
        { status: 413, headers: { "Content-Type": "text/html; charset=utf-8" } }
      )
    );
  }

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return withSecurityHeaders(
      new Response(`<div class="action-err" role="alert">Invalid form payload.</div>`, {
        status: 400,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      })
    );
  }

  const entries: Array<[string, string]> = [];
  let formName = "openui-form";
  let actionName = "submit";

  for (const [key, rawVal] of Array.from(formData as unknown as Iterable<[string, unknown]>)) {
    if (!isSafeKey(key)) continue;
    const val = typeof rawVal === "string" ? rawVal.slice(0, 400) : "";
    if (key === "__oui_form") {
      formName = val || formName;
    } else if (key === "__oui_action") {
      actionName = val || actionName;
    } else if (entries.length < 24) {
      entries.push([key, val]);
    }
  }

  const timestamp = new Date().toISOString();
  const rows = entries
    .map(
      ([k, v]) =>
        `<span class="action-kv"><code>${escapeHtml(k)}</code> = <span>${escapeHtml(v || "—")}</span></span>`
    )
    .join("");

  const html = [
    `<div class="action-ok" role="status">`,
    `<span class="action-tray-k">Verified HTMX Round-Trip · ${escapeHtml(formName)} → ${escapeHtml(actionName)}</span>`,
    `<span class="action-time">${escapeHtml(timestamp)}</span>`,
    `<div class="action-kv-list">${rows || `<span class="oui-muted">No fields submitted.</span>`}</div>`,
    `</div>`,
  ].join("");

  return withSecurityHeaders(
    new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } })
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return withSecurityHeaders(
        new Response(
          JSON.stringify({
            ok: true,
            service: "openui-htmx",
            components: COMPONENT_NAMES.length,
            aiGatewayConfigured: Boolean(env.GATEWAY_TOKEN),
          }),
          { status: 200, headers: { "Content-Type": "application/json; charset=utf-8" } }
        )
      );
    }

    if (request.method === "GET" && url.pathname === "/") {
      return withSecurityHeaders(
        new Response(renderWorkbenchHtml(), {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-cache",
          },
        })
      );
    }

    if (request.method === "GET" && url.pathname === "/api/replay") {
      const presetId = url.searchParams.get("preset") ?? "incident";
      const preset = isSafeKey(presetId) ? OPENUI_PRESETS[presetId] : undefined;
      if (!preset) {
        return withSecurityHeaders(
          new Response(JSON.stringify({ error: "Unknown preset" }), {
            status: 404,
            headers: { "Content-Type": "application/json; charset=utf-8" },
          })
        );
      }

      const stream = createOpenUiSseStream(chunkOpenUiText(preset.source, 32), {
        delayMs: 32,
      });
      return withSecurityHeaders(
        new Response(stream, {
          status: 200,
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
          },
        })
      );
    }

    if (request.method === "GET" && url.pathname === "/api/stream") {
      const prompt = (url.searchParams.get("prompt") ?? "").trim();
      if (!prompt || prompt.length > MAX_PROMPT_CHARS) {
        return withSecurityHeaders(
          new Response(JSON.stringify({ error: `Prompt must be 1–${MAX_PROMPT_CHARS} chars.` }), {
            status: 400,
            headers: { "Content-Type": "application/json; charset=utf-8" },
          })
        );
      }
      if (!env.GATEWAY_TOKEN) {
        return withSecurityHeaders(
          new Response(JSON.stringify({ error: "Live AI gateway token is not configured." }), {
            status: 503,
            headers: { "Content-Type": "application/json; charset=utf-8" },
          })
        );
      }

      const stream = createOpenUiSseStream(streamFromGateway(prompt, env));
      return withSecurityHeaders(
        new Response(stream, {
          status: 200,
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
          },
        })
      );
    }

    if (request.method === "POST" && url.pathname === "/api/action") {
      return handleAction(request, url);
    }

    if (url.pathname.startsWith("/api/")) {
      return withSecurityHeaders(
        new Response(JSON.stringify({ error: "Not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        })
      );
    }

    const assetRes = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetRes);
  },
};
