import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createParser } from "@openuidev/lang-core";
import {
  chunkOpenUiText,
  createDefaultLibrarySchema,
  createHtmxStreamSession,
  createOpenUiSseStream,
  diffNodeMaps,
  OPENUI_PRESETS,
  renderOpenUiToHtml,
} from "../src/index.js";

describe("openui-htmx streaming & OOB diffing", () => {
  const schema = createDefaultLibrarySchema();
  const parser = createParser(schema);

  for (const preset of Object.values(OPENUI_PRESETS)) {
    it(`preset '${preset.id}' parses cleanly with zero errors and renders rich HTML/SVG`, () => {
      const result = parser.parse(preset.source);
      assert.ok(result.root !== null, `preset ${preset.id} must produce a root node`);
      assert.equal(result.meta.errors.length, 0, `Errors in ${preset.id}: ${JSON.stringify(result.meta.errors)}`);
      const html = renderOpenUiToHtml(result.root);
      assert.ok(html.includes('data-oui-type="'), "must tag OpenUI component types");
      assert.ok(!/<script\b/i.test(html), "zero script tags");
      assert.ok(!/#[0-9a-f]{3,6}\b/i.test(html), "zero hardcoded hex colors in rendered HTML/SVG");
    });
  }

  for (const chunkSize of [1, 7, 32, 128]) {
    it(`chunk-size sweep (${chunkSize} chars/chunk) converges to identical root & emits zero errors`, () => {
      const src = OPENUI_PRESETS["incident"]!.source;
      const session = createHtmxStreamSession({ schema });
      let lastRes = null;
      for (let i = 0; i < src.length; i += chunkSize) {
        const out = session.push(src.slice(i, i + chunkSize), false);
        lastRes = out.result;
      }
      const fin = session.push("", true);
      assert.ok(lastRes !== null);
      assert.equal(fin.telemetry.errorCount, 0);
      assert.equal(fin.telemetry.incomplete, false);
      assert.ok(fin.telemetry.patchesEmitted > 0);
      assert.equal(
        renderOpenUiToHtml(fin.result.root),
        renderOpenUiToHtml(parser.parse(src).root),
        "Streamed final HTML must equal one-shot batch parse"
      );
    });
  }

  it("emits zero OOB patches for unchanged duplicate chunk and skips untouched interactive nodes", () => {
    const prog = [
      `root = Stack([hdr, inp], "col", "md")`,
      `hdr = Heading("Live Form", 2)`,
      `inp = Input("email", "Work Email", "you@corp.dev", "email")`,
    ].join("\n");

    const session = createHtmxStreamSession({ schema });
    const first = session.push(prog, false);
    assert.equal(first.patches.length, 1);
    assert.equal(first.patches[0]?.mode, "root");

    // Re-pushing empty delta with same complete program should emit 0 patches and increment skips
    const second = session.push("", false);
    assert.equal(second.patches.length, 0);
    assert.ok(second.telemetry.nodesSkipped >= 3);
  });

  it("emits valid SSE framing with patch, source, telemetry, and done events", async () => {
    const src = OPENUI_PRESETS["revenue"]!.source;
    const stream = createOpenUiSseStream(chunkOpenUiText(src, 80));
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let payload = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      payload += decoder.decode(value, { stream: true });
    }
    assert.ok(payload.includes("event: patch\n"));
    assert.ok(payload.includes("event: source\n"));
    assert.ok(payload.includes("event: telemetry\n"));
    assert.ok(payload.includes("event: done\n"));
    assert.ok(payload.includes("hx-swap-oob="));
    assert.ok(payload.includes("<svg"));
  });

  it("diffNodeMaps reports added, changed, unchanged, and removed nodes accurately", () => {
    const prev = new Map([["a", "1"], ["b", "2"], ["c", "3"]]);
    const next = new Map([["a", "1"], ["b", "22"], ["d", "4"]]);
    const diff = diffNodeMaps(prev, next);
    assert.deepEqual(diff.unchanged, ["a"]);
    assert.deepEqual(diff.changed, ["b"]);
    assert.deepEqual(diff.added, ["d"]);
    assert.deepEqual(diff.removed, ["c"]);
  });
});
