import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import {
  createParser,
  createStreamingParser,
  mergeStatements,
  type LibraryJSONSchema,
} from "@openuidev/lang-core";
import { createHtmxStreamSession, renderOpenUiToHtml, resolveRenderableRoot } from "../src/index.js";

const FIXTURES_ROOT = resolve(process.cwd(), "tests/fixtures/openui-1.0");
const fixtureLib = JSON.parse(readFileSync(join(FIXTURES_ROOT, "library.json"), "utf8")) as {
  root: string;
  schema: LibraryJSONSchema;
};

interface CaseMeta {
  area: string;
  name: string;
  dir: string;
}

function collectCases(areas: string[]): CaseMeta[] {
  const out: CaseMeta[] = [];
  for (const area of areas) {
    const areaDir = join(FIXTURES_ROOT, area);
    if (!existsSync(areaDir)) continue;
    for (const name of readdirSync(areaDir).sort()) {
      const dir = join(areaDir, name);
      if (statSync(dir).isDirectory() && existsSync(join(dir, "expected.json"))) {
        out.push({ area, name, dir });
      }
    }
  }
  return out;
}

describe("Official OpenUI 1.0 conformance fixtures -> HTMX renderer", () => {
  const batchParser = createParser(fixtureLib.schema, fixtureLib.root);
  const areas = ["grammar", "streaming", "editing", "entry", "errors", "evaluation", "state", "actions"];
  const cases = collectCases(areas);

  it("loads official fixture corpus", () => {
    assert.ok(cases.length >= 40, `Expected >=40 conformance cases, got ${cases.length}`);
  });

  for (const c of cases) {
    it(`${c.area}/${c.name} parses, renders to safe HTML, and matches error/meta invariants`, () => {
      const expected = JSON.parse(readFileSync(join(c.dir, "expected.json"), "utf8")) as {
        root: unknown;
        incomplete?: boolean;
        errors?: Array<{ code: string; statementId?: string }>;
        unresolved?: string[];
        orphans?: string[];
      };

      const chunksPath = join(c.dir, "chunks.json");
      const inputPath = join(c.dir, "input.oui");
      const patchPath = join(c.dir, "patch.oui");
      if (!existsSync(chunksPath) && !existsSync(inputPath)) {
        // Validation-only fixture (validation.json) — handled separately
        return;
      }

      if (existsSync(chunksPath)) {
        const chunks = JSON.parse(readFileSync(chunksPath, "utf8")) as string[];
        const streamParser = createStreamingParser(fixtureLib.schema, fixtureLib.root);
        const session = createHtmxStreamSession({ schema: fixtureLib.schema });
        let lastStreamRes = streamParser.getResult(false);

        for (const chunk of chunks) {
          lastStreamRes = streamParser.push(chunk, false);
          const { telemetry } = session.push(chunk, false);
          assert.ok(Number.isFinite(telemetry.parseMs), "parseMs must be finite");
        }
        lastStreamRes = streamParser.push("", true);
        session.push("", true);

        const joined = chunks.join("");
        const batchRes = batchParser.parse(joined);
        assert.equal(
          lastStreamRes.meta.statementCount,
          batchRes.meta.statementCount,
          "Streaming statementCount must equal batch parse"
        );
        assert.equal(
          lastStreamRes.meta.incomplete,
          batchRes.meta.incomplete,
          "Streaming incomplete flag must equal batch parse"
        );

        const html = renderOpenUiToHtml(lastStreamRes.root);
        assert.ok(typeof html === "string" && html.length > 0);
        assert.ok(!/<script\b/i.test(html), "Rendered HTML must never emit <script>");
      } else {
        let source = readFileSync(inputPath, "utf8");
        if (existsSync(patchPath)) {
          const patch = readFileSync(patchPath, "utf8");
          source = mergeStatements(source, patch, "root");
        }
        const parsed = batchParser.parse(source);
        if (typeof expected.incomplete === "boolean") {
          assert.equal(parsed.meta.incomplete, expected.incomplete, "incomplete mismatch");
        }
        const activeRoot = resolveRenderableRoot(parsed);
        if (expected.root === null) {
          const html = renderOpenUiToHtml(activeRoot);
          assert.ok(typeof html === "string");
        } else {
          assert.ok(activeRoot !== null, `Expected non-null root for ${c.area}/${c.name}`);
          const html = renderOpenUiToHtml(activeRoot);
          assert.ok(html.length > 0);
          assert.ok(!/<script\b/i.test(html), "Rendered HTML must never emit <script>");
          assert.ok(!/\sonerror\s*=/i.test(html), "Rendered HTML must never emit inline event handlers");
        }

        if (expected.errors && expected.errors.length === 0) {
          assert.equal(
            parsed.meta.errors.length,
            0,
            `Unexpected parse errors: ${JSON.stringify(parsed.meta.errors)}`
          );
        }
      }
    });
  }
});
