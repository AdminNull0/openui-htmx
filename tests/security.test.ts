import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createParser } from "@openuidev/lang-core";
import {
  createDefaultLibrarySchema,
  escapeAttr,
  escapeHtml,
  isSafeKey,
  renderOpenUiToHtml,
  sanitizeUrl,
} from "../src/index.js";
import worker from "../src/worker.js";

describe("openui-htmx security & Worker guardrails", () => {
  it("escapes HTML and attribute injection vectors strictly", () => {
    const xss = `<img src=x onerror="alert('xss')">`;
    const out = escapeHtml(xss);
    assert.ok(!out.includes("<img"));
    assert.ok(out.includes("&lt;img"));
    assert.ok(!escapeAttr(`a\nb"c'd`).includes("\n"));
  });

  it("blocks unsafe URL protocols and allows only http/https/mailto/relative paths", () => {
    assert.equal(sanitizeUrl("javascript:alert(1)"), null);
    assert.equal(sanitizeUrl("data:text/html,<script>alert(1)</script>"), null);
    assert.equal(sanitizeUrl("vbscript:msgbox(1)"), null);
    assert.equal(sanitizeUrl("//evil.example/steal"), null);
    assert.equal(sanitizeUrl("https://openui.com/docs"), "https://openui.com/docs");
    assert.equal(sanitizeUrl("mailto:team@example.com"), "mailto:team@example.com");
    assert.equal(sanitizeUrl("/api/replay?preset=incident"), "/api/replay?preset=incident");
  });

  it("blocks prototype pollution keys", () => {
    assert.equal(isSafeKey("__proto__"), false);
    assert.equal(isSafeKey("constructor"), false);
    assert.equal(isSafeKey("prototype"), false);
    assert.equal(isSafeKey("preset"), true);
  });

  it("neutralizes malicious OpenUI Lang payloads during rendering", () => {
    const parser = createParser(createDefaultLibrarySchema());
    const evil = [
      `root = Stack([t, l], "col", "sm")`,
      `t = Text("<script>alert(1)</script>")`,
      `l = Link("Click me", "javascript:alert(2)")`,
    ].join("\n");
    const res = parser.parse(evil);
    const html = renderOpenUiToHtml(res.root);
    assert.ok(!/<script\b/i.test(html), "must escape script tag");
    assert.ok(!/href\s*=\s*["']?javascript:/i.test(html), "must strip javascript: href");
    assert.ok(html.includes("&lt;script&gt;"));
    assert.ok(html.includes("oui-link-blocked"));
  });

  it("Worker rejects cross-origin / non-HTMX POST /api/action (CSRF) and fails closed 503 when GATEWAY_TOKEN is unset", async () => {
    const mockAssets = {
      fetch: async () => new Response("not found", { status: 404 }),
    } as unknown as Fetcher;

    const csrfReq = new Request("https://openui-htmx.admin-null0.workers.dev/api/action", {
      method: "POST",
      headers: { Origin: "https://evil.example", "HX-Request": "true" },
      body: new FormData(),
    });
    const csrfRes = await worker.fetch(csrfReq, { ASSETS: mockAssets });
    assert.equal(csrfRes.status, 403);

    const noHtmxReq = new Request("https://openui-htmx.admin-null0.workers.dev/api/action", {
      method: "POST",
      headers: { Origin: "https://openui-htmx.admin-null0.workers.dev" },
      body: new FormData(),
    });
    const noHtmxRes = await worker.fetch(noHtmxReq, { ASSETS: mockAssets });
    assert.equal(noHtmxRes.status, 403);

    const aiReq = new Request(
      "https://openui-htmx.admin-null0.workers.dev/api/stream?prompt=Build%20a%20KPI%20card"
    );
    const aiRes = await worker.fetch(aiReq, { ASSETS: mockAssets });
    assert.equal(aiRes.status, 503);

    const fd = new FormData();
    fd.set("__oui_form", "incident-response");
    fd.set("__oui_action", "acknowledge");
    fd.set("responder", "oncall@acme.dev");
    const okReq = new Request("https://openui-htmx.admin-null0.workers.dev/api/action", {
      method: "POST",
      headers: {
        Origin: "https://openui-htmx.admin-null0.workers.dev",
        "HX-Request": "true",
      },
      body: fd,
    });
    const okRes = await worker.fetch(okReq, { ASSETS: mockAssets });
    assert.equal(okRes.status, 200);
    const body = await okRes.text();
    assert.ok(body.includes("Verified HTMX Round-Trip"));
    assert.ok(body.includes("oncall@acme.dev"));
    assert.equal(okRes.headers.get("X-Content-Type-Options"), "nosniff");
    assert.ok(okRes.headers.get("Content-Security-Policy")?.includes("script-src 'self'"));
  });
});
