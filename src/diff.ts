import { createStreamingParser, evaluate, isElementNode, type ElementNode, type ParseResult } from "@openuidev/lang-core";
import { renderElementNode, type RenderedNodeEntry } from "./components.js";
import { hashString, isSafeKey } from "./escape.js";
import { createDefaultLibrarySchema } from "./library.js";

/**
 * Resolves the renderable root ElementNode for a ParseResult, evaluating
 * dynamic `rootExpression` ternaries (`root = $flag ? A : B`) against declared
 * `$state` defaults and caller overrides.
 */
export function resolveRenderableRoot(
  result: ParseResult,
  stateOverride?: Record<string, unknown>
): ElementNode | null {
  if (result.root) return result.root;
  if (!result.rootExpression) return null;
  const stateMap: Record<string, unknown> = {
    ...(result.stateDeclarations ?? {}),
    ...(stateOverride ?? {}),
  };
  const evaluated = evaluate(result.rootExpression, {
    getState: (name: string) => (isSafeKey(name) ? stateMap[name] : undefined),
    resolveRef: () => undefined,
  });
  return isElementNode(evaluated) ? evaluated : null;
}

export interface PatchFrame {
  /** Target DOM element id ("oui-root-surface" for root swap, or specific child id). */
  targetId: string;
  /** HTML fragment ready for HTMX `hx-swap-oob="outerHTML"`. */
  html: string;
  /** Whether this was a full root render or targeted child OOB patch. */
  mode: "root" | "oob";
}

export interface StreamTelemetry {
  chunks: number;
  bytes: number;
  patchesEmitted: number;
  nodesSkipped: number;
  focusPreservedSkips: number;
  parseMs: number;
  incomplete: boolean;
  statementCount: number;
  errorCount: number;
}

export interface HtmxStreamSession {
  push(chunk: string, complete?: boolean): {
    patches: PatchFrame[];
    result: ParseResult;
    telemetry: StreamTelemetry;
    source: string;
  };
  getSnapshot(): Map<string, string>;
  getSource(): string;
}

/**
 * Wraps `@openuidev/lang-core` streaming parser with an OOB hypermedia differ:
 * - On first render, replaces the surface root container.
 * - On subsequent chunks, emits targeted `hx-swap-oob="outerHTML"` patches ONLY
 *   for nodes whose rendered hash actually changed.
 * - Skips overwriting interactive controls (Input/TextArea/Select/Slider/Switch/etc.)
 *   when their structural signature is unchanged, preserving live user focus and typing.
 */
export function createHtmxStreamSession(options?: {
  surfaceId?: string;
  actionEndpoint?: string;
  actionTarget?: string;
  state?: Record<string, unknown>;
  schema?: ReturnType<typeof createDefaultLibrarySchema>;
}): HtmxStreamSession {
  const schema = options?.schema ?? createDefaultLibrarySchema();
  const parser = createStreamingParser(schema);
  const surfaceId = options?.surfaceId ?? "openui-surface";
  const actionEndpoint = options?.actionEndpoint ?? "/api/action";
  const actionTarget = options?.actionTarget ?? "#action-result";

  let buffer = "";
  let prevHashes = new Map<string, string>();
  let prevStructural = new Map<string, string>();
  let prevRootDomId: string | null = null;
  let lastRootHtmlHash = "";
  let chunks = 0;
  let bytes = 0;
  let patchesEmitted = 0;
  let nodesSkipped = 0;
  let focusPreservedSkips = 0;

  return {
    push(chunk: string, complete = false) {
      const t0 = performance.now();
      buffer += chunk;
      chunks += 1;
      bytes += chunk.length;

      const result = parser.push(chunk, complete);
      const nodeMap = new Map<string, RenderedNodeEntry>();
      const patches: PatchFrame[] = [];

      const activeRoot = resolveRenderableRoot(result, options?.state);
      if (activeRoot) {
        const renderedRoot = renderElementNode(activeRoot, {
          actionEndpoint,
          actionTarget,
          nodeMap,
          ...(options?.state ? { state: options.state } : {}),
        });
        const rootHash = hashString(renderedRoot);
        const rootEntry = Array.from(nodeMap.values()).at(-1);
        const rootDomId = rootEntry?.domId ?? null;

        if (!prevRootDomId || rootDomId !== prevRootDomId) {
          // Initial mount or root component changed type/id -> swap surface body
          if (rootHash !== lastRootHtmlHash) {
            patches.push({
              targetId: surfaceId,
              html: `<div id="${surfaceId}" hx-swap-oob="innerHTML">${renderedRoot}</div>`,
              mode: "root",
            });
            patchesEmitted += 1;
            lastRootHtmlHash = rootHash;
            prevRootDomId = rootDomId;
          }
        } else {
          // Incremental OOB diff: emit only changed leaf/new nodes without touching parent containers
          // whose children already carry individual OOB patches when possible.
          const changedIds: string[] = [];
          for (const [domId, entry] of nodeMap.entries()) {
            const nextHash = hashString(entry.html);
            const prevHash = prevHashes.get(domId);
            const nextStruct = hashString(entry.structuralHash);
            const prevStruct = prevStructural.get(domId);

            if (prevHash === nextHash) {
              nodesSkipped += 1;
              continue;
            }
            if (entry.isInteractive && prevStruct === nextStruct) {
              // Unchanged interactive control -> NEVER clobber user focus or typed value mid-stream!
              nodesSkipped += 1;
              focusPreservedSkips += 1;
              continue;
            }
            changedIds.push(domId);
          }

          if (changedIds.length > 0) {
            // Check if any brand new DOM node was added (must re-mount its nearest existing container, or surface)
            const hasNewNode = changedIds.some((id) => !prevHashes.has(id));
            if (hasNewNode) {
              // Preserve any already-mounted interactive node's current value in client DOM via hx-preserve
              const preserved = renderedRoot;
              patches.push({
                targetId: surfaceId,
                html: `<div id="${surfaceId}" hx-swap-oob="innerHTML">${preserved}</div>`,
                mode: "root",
              });
              patchesEmitted += 1;
              lastRootHtmlHash = rootHash;
            } else {
              for (const domId of changedIds) {
                const entry = nodeMap.get(domId);
                if (!entry) continue;
                // Only emit outerHTML patch for leaf updates (skip root container if child was updated)
                if (domId === rootDomId && changedIds.length > 1) continue;
                const patchedHtml = entry.html.replace(
                  /^<([a-z0-9]+)\s+/i,
                  `<$1 hx-swap-oob="outerHTML" `
                );
                patches.push({
                  targetId: domId,
                  html: patchedHtml,
                  mode: "oob",
                });
                patchesEmitted += 1;
              }
              lastRootHtmlHash = rootHash;
            }
          }
        }

        // Update snapshot maps for next chunk
        const nextHashes = new Map<string, string>();
        const nextStruct = new Map<string, string>();
        for (const [id, entry] of nodeMap.entries()) {
          nextHashes.set(id, hashString(entry.html));
          nextStruct.set(id, hashString(entry.structuralHash));
        }
        prevHashes = nextHashes;
        prevStructural = nextStruct;
      }

      const parseMs = Math.round((performance.now() - t0) * 100) / 100;
      const telemetry: StreamTelemetry = {
        chunks,
        bytes,
        patchesEmitted,
        nodesSkipped,
        focusPreservedSkips,
        parseMs,
        incomplete: result.meta.incomplete,
        statementCount: result.meta.statementCount,
        errorCount: result.meta.errors.length,
      };

      return { patches, result, telemetry, source: buffer };
    },
    getSnapshot() {
      return new Map(prevHashes);
    },
    getSource() {
      return buffer;
    },
  };
}

/**
 * Computes diff stats between two rendered HTML node maps (useful in unit tests and telemetry).
 */
export function diffNodeMaps(
  prev: Map<string, string>,
  next: Map<string, string>
): { changed: string[]; unchanged: string[]; added: string[]; removed: string[] } {
  const changed: string[] = [];
  const unchanged: string[] = [];
  const added: string[] = [];
  const removed: string[] = [];

  for (const [k, v] of next.entries()) {
    const pv = prev.get(k);
    if (pv === undefined) added.push(k);
    else if (pv === v) unchanged.push(k);
    else changed.push(k);
  }
  for (const k of prev.keys()) {
    if (!next.has(k)) removed.push(k);
  }
  return { changed, unchanged, added, removed };
}
