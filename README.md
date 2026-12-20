# openui-htmx

**Stream OpenUI Lang 1.0/1.1 directly from the server as pure HTML5 & SVG over SSE — zero React, zero virtual DOM, zero client build step.**

- **Live Workbench:** https://openui-htmx.admin-null0.workers.dev
- **Demo Video (1080p narrated):** https://youtu.be/E5aqv8juN2w
- **Track:** Burn The Chat (OpenUI Buildathon) — **`01 Renderer` (`Firestarter`)**
- **License:** Apache-2.0

![openui-htmx Typeset Wire Press live workbench](docs/workbench.png)

## Why Hypermedia for OpenUI Lang?

Most generative UI apps ship hundreds of kilobytes of client-side framework runtime just to turn a streamed LLM answer into components. **`openui-htmx`** takes the opposite bet:

- **Server-side compilation:** Wraps `@openuidev/lang-core@1.3.0` (`createStreamingParser`, `evaluate`, `mergeStatements`) directly in TypeScript and compiles streamed tokens into semantic HTML5 + token-styled inline SVG.
- **Minimal `hx-swap-oob` diffing:** Tracks node-level hashes across stream chunks and emits targeted HTMX out-of-band SSE patches (`event: patch`) — skipping untouched nodes entirely.
- **Focus-safe mid-stream interaction:** Unchanged interactive controls (`Input`, `TextArea`, `Select`, `RadioGroup`, `Switch`, `Slider`, `DateInput`) are never clobbered mid-stream, and client-side `applyOobHtml` snapshots and restores active focus and typed values.
- **41 accessible components:** Layout (`Stack`, `Row`, `Grid`, `Card`, `Section`, `Divider`, `Tabs`, `Accordion`, `Callout`, `EmptyState`), Typography (`Heading`, `Text`, `Badge`, `Tag`, `CodeBlock`, `Link`, `KeyValue`, `List`), Data & Pure SVG Charts (`Metric`, `StatGroup`, `Table`, `Col`, `Progress`, `BarChart`, `LineChart`, `DonutChart`, `Sparkline`), and HTMX Forms (`Form`, `Input`, `TextArea`, `Select`, `SelectItem`, `Checkbox`, `RadioGroup`, `Switch`, `Slider`, `DateInput`, `Button`, `ButtonGroup`).
- **Dynamic ternary root support:** Evaluates `root = $flag ? A : B` expressions via `resolveRenderableRoot()`.
- **Strict security baseline:** Zero inline scripts, vendored `htmx.min.js` + `sse.js`, strict CSP (`script-src 'self'`), protocol allowlist (`http:`/`https:`/`mailto:` only), `DOMParser` + `replaceChildren` (zero `innerHTML`), and `HX-Request: true` + same-origin CSRF checks on `POST /api/action`.

## Conformance & Verification

| Check | Result |
| :--- | :--- |
| Automated tests (`npm test`) | **75 / 75 passing** (0 failed, 0 skipped, ~900 ms) |
| Official `spec/fixtures/1.0` cases | **58 / 58 passing** (`grammar`, `streaming`, `editing`, `entry`, `errors`, `evaluation`, `state`, `actions`) |
| Chunk-size sweep (1 / 7 / 32 / 128 chars) | Identical final HTML vs one-shot batch parse, 0 errors |
| Live Worker (`/health`) | `200 OK` · `41` components · `14 ms` startup · `162.71 KiB` gzip |
| Security / UI / Brand SVG strict audits | `0 / 0 / 0` findings (repo + live fetched HTML/CSS) |
| Responsive QA | Desktop `1440×900` (`overflow: false`), Mobile `390×844` (`overflow: false`) |

## Quickstart

```bash
git clone https://github.com/AdminNull0/openui-htmx.git
cd openui-htmx
npm ci
npm test
```

## Library Usage

```ts
import {
  chunkOpenUiText,
  createHtmxStreamSession,
  createOpenUiSseStream,
  createDefaultLibrarySchema,
} from "@openui-htmx/renderer";

// Stream any AsyncIterable<string> of OpenUI Lang tokens directly into an SSE Response
const stream = createOpenUiSseStream(chunkOpenUiText(openUiSource, 32), {
  surfaceId: "openui-surface",
  actionEndpoint: "/api/action",
  actionTarget: "#action-result",
});

return new Response(stream, {
  headers: {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
  },
});
```

For lower-level control, drive `createHtmxStreamSession({ schema: createDefaultLibrarySchema() })` chunk-by-chunk and emit the returned `patches` (`hx-swap-oob="outerHTML"`) and `telemetry` (`chunks`, `bytes`, `patchesEmitted`, `nodesSkipped`, `focusPreservedSkips`, `statementCount`).

## Architecture

```text
LLM / OpenUI Lang stream
  -> @openuidev/lang-core (createStreamingParser + evaluate)
  -> src/diff.ts (node-map hash diffing + focus-preserving skip)
  -> src/components.ts (41 semantic HTML5 + CSS-token SVG components)
  -> src/sse.ts (event: patch | source | telemetry | wire | done)
  -> Browser (HTMX 2.0 + DOMParser/replaceChildren, strict CSP, zero React)
  -> POST /api/action (HX-Request + same-origin CSRF verification)
```

## Project Layout

- `src/escape.ts` — HTML/attribute escaping, URL protocol allowlist, FNV-1a hashing, prototype-key guard.
- `src/library.ts` — Canonical 41-component OpenUI Lang JSON Schema definition.
- `src/components.ts` — Semantic HTML5 + pure SVG component renderers.
- `src/diff.ts` — Incremental `hx-swap-oob` diff engine + `resolveRenderableRoot()`.
- `src/sse.ts` — SSE event encoder & `ReadableStream` orchestrator.
- `src/presets.ts` — 4 real OpenUI Lang programs (Incident Triage, Q4 Telemetry, Plan Configurator, HITL Approval).
- `src/prompt.ts` — System prompt generator for live LLM generation.
- `src/worker.ts` — Cloudflare Worker serving the workbench, `/api/replay`, `/api/stream`, `/api/action`, and `/health`.
- `tests/` — Official OpenUI 1.0 conformance suite, streaming/OOB diff tests, and security/Worker tests.

## Live Workbench Endpoints

- `GET /` — Split-pane *Typeset Wire Press* workbench.
- `GET /api/replay?preset=incident|revenue|configurator|approval` — Streams real OpenUI Lang programs token-by-token over SSE.
- `GET /api/stream?prompt=...` — Streams live AI-generated OpenUI Lang through the Worker's configured gateway service binding (fails closed `503` if unset).
- `POST /api/action` — CSRF-verified (`HX-Request: true` + same-origin) HTMX form/button round-trip returning semantic HTML fragments.
- `GET /health` — Service readiness JSON.

## License

Apache-2.0
