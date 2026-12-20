import { createHtmxStreamSession, type StreamTelemetry } from "./diff.js";
import { escapeHtml } from "./escape.js";

/**
 * Formats an SSE event with strict multi-line `data:` framing.
 */
export function formatSseEvent(event: string, data: string): string {
  const safeEvent = event.replace(/[^a-z0-9_-]/gi, "");
  const lines = data.replace(/\r\n/g, "\n").split("\n");
  return `event: ${safeEvent}\n${lines.map((l) => `data: ${l}`).join("\n")}\n\n`;
}

export function formatTelemetryHtml(t: StreamTelemetry): string {
  return [
    `<span class="tel-pill"><strong>${t.chunks}</strong> chunks</span>`,
    `<span class="tel-pill"><strong>${t.bytes.toLocaleString("en-US")}</strong> B</span>`,
    `<span class="tel-pill"><strong>${t.patchesEmitted}</strong> OOB patches</span>`,
    `<span class="tel-pill"><strong>${t.nodesSkipped}</strong> skipped</span>`,
    `<span class="tel-pill"><strong>${t.statementCount}</strong> stmts</span>`,
  ].join("");
}

/**
 * Streams an async iterable of OpenUI Lang text deltas into an SSE `ReadableStream`
 * emitting `patch`, `source`, `telemetry`, and `done` events compatible with `htmx-ext-sse`.
 */
export function createOpenUiSseStream(
  tokenSource: AsyncIterable<string>,
  options?: {
    surfaceId?: string;
    sourceTargetId?: string;
    telemetryTargetId?: string;
    actionEndpoint?: string;
    actionTarget?: string;
    wireLogId?: string;
    delayMs?: number;
  }
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const session = createHtmxStreamSession({
    ...(options?.surfaceId ? { surfaceId: options.surfaceId } : {}),
    ...(options?.actionEndpoint ? { actionEndpoint: options.actionEndpoint } : {}),
    ...(options?.actionTarget ? { actionTarget: options.actionTarget } : {}),
  });
  const sourceTargetId = options?.sourceTargetId ?? "openui-source";
  const telemetryTargetId = options?.telemetryTargetId ?? "stream-telemetry";
  const wireLogId = options?.wireLogId ?? "sse-wire-log";
  const delayMs = options?.delayMs ?? 0;

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let frameSeq = 0;
      const send = (event: string, data: string) => {
        controller.enqueue(encoder.encode(formatSseEvent(event, data)));
      };

      try {
        for await (const delta of tokenSource) {
          if (!delta) continue;
          const { patches, telemetry, source } = session.push(delta, false);
          for (const patch of patches) {
            frameSeq += 1;
            send("patch", patch.html);
            // Send a compact escaped wire preview to the inspector
            const preview = patch.html.length > 160 ? `${patch.html.slice(0, 160)}…` : patch.html;
            send(
              "wire",
              `<div id="${wireLogId}" hx-swap-oob="beforeend"><div class="wire-line"><span class="wire-tag">#${frameSeq} ${patch.mode.toUpperCase()}</span> <code>${escapeHtml(preview)}</code></div></div>`
            );
          }
          send(
            "source",
            `<pre id="${sourceTargetId}" hx-swap-oob="innerHTML">${escapeHtml(source)}</pre>`
          );
          send(
            "telemetry",
            `<div id="${telemetryTargetId}" hx-swap-oob="innerHTML">${formatTelemetryHtml(telemetry)}</div>`
          );
          if (delayMs > 0) {
            await new Promise((r) => setTimeout(r, delayMs));
          }
        }

        const final = session.push("", true);
        for (const patch of final.patches) {
          frameSeq += 1;
          send("patch", patch.html);
        }
        send(
          "source",
          `<pre id="${sourceTargetId}" hx-swap-oob="innerHTML">${escapeHtml(final.source)}</pre>`
        );
        send(
          "telemetry",
          `<div id="${telemetryTargetId}" hx-swap-oob="innerHTML">${formatTelemetryHtml(final.telemetry)}</div>`
        );
        send(
          "done",
          `<span id="stream-status" hx-swap-oob="outerHTML" class="status-chip status-chip--ok">Complete · ${final.telemetry.statementCount} statements</span>`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Stream interrupted";
        send(
          "error",
          `<span id="stream-status" hx-swap-oob="outerHTML" class="status-chip status-chip--err">Error: ${escapeHtml(msg)}</span>`
        );
      } finally {
        controller.close();
      }
    },
  });
}

/**
 * Splits a complete OpenUI Lang program into realistic token chunks for streaming replay.
 */
export async function* chunkOpenUiText(text: string, chunkSize = 24): AsyncGenerator<string> {
  for (let i = 0; i < text.length; i += chunkSize) {
    yield text.slice(i, i + chunkSize);
  }
}
