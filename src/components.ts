import type { ElementNode } from "@openuidev/lang-core";
import { isElementNode } from "@openuidev/lang-core";
import { clamp, escapeAttr, escapeHtml, isSafeKey, sanitizeUrl, toDomId, toFiniteNumber } from "./escape.js";

export interface RenderContext {
  /** Target endpoint for HTMX form/button round-trips. */
  actionEndpoint: string;
  /** CSS selector receiving HTMX action response HTML. */
  actionTarget: string;
  /** Current state values for $variables and form defaults. */
  state?: Record<string, unknown>;
  /** Tracks interactive element IDs -> structural signature (to prevent wiping mid-stream edits). */
  interactiveIds?: Set<string>;
  /** Optional rendered node map populated during traversal for OOB diffing. */
  nodeMap?: Map<string, RenderedNodeEntry>;
  /** Fallback counter for inline nodes missing componentId. */
  seq?: number;
}

export interface RenderedNodeEntry {
  domId: string;
  typeName: string;
  html: string;
  /** True for inputs/textareas/selects/radios/sliders/forms that hold live user focus/value. */
  isInteractive: boolean;
  /** Signature excluding transient streaming partial state so focus isn't clobbered. */
  structuralHash: string;
}

const INTERACTIVE_TYPES = new Set([
  "Input",
  "TextArea",
  "Select",
  "Checkbox",
  "RadioGroup",
  "Switch",
  "Slider",
  "DateInput",
]);

function nextDomId(node: ElementNode, ctx: RenderContext): string {
  if (node.componentId && typeof node.componentId === "string") {
    return toDomId(node.componentId);
  }
  if (node.statementId && typeof node.statementId === "string") {
    return toDomId(node.statementId);
  }
  const n = (ctx.seq = (ctx.seq ?? 0) + 1);
  return toDomId(`${node.typeName}-${n}`);
}

function asArray(val: unknown): unknown[] {
  return Array.isArray(val) ? val : val != null ? [val] : [];
}

function str(val: unknown, fallback = ""): string {
  if (val == null) return fallback;
  if (typeof val === "object") {
    // Handle {$binding: "$name"} or ReactiveAssign shapes gracefully
    const rec = val as Record<string, unknown>;
    if (typeof rec["$binding"] === "string") return rec["$binding"];
    if ("value" in rec && rec["value"] != null) return String(rec["value"]);
    return fallback;
  }
  return String(val);
}

function renderBadgeClass(variant: string): string {
  switch (variant.toLowerCase()) {
    case "success":
    case "healthy":
    case "closed":
    case "ok":
      return "oui-badge--success";
    case "warning":
    case "warn":
    case "draining":
    case "negotiating":
    case "pilot":
      return "oui-badge--warning";
    case "danger":
    case "error":
    case "degraded":
    case "critical":
      return "oui-badge--danger";
    case "accent":
      return "oui-badge--accent";
    default:
      return "oui-badge--neutral";
  }
}

function renderChild(item: unknown, ctx: RenderContext): string {
  if (item == null) return "";
  if (isElementNode(item)) {
    return renderElementNode(item, ctx);
  }
  if (Array.isArray(item)) {
    return item.map((sub) => renderChild(sub, ctx)).join("");
  }
  return `<span class="oui-text">${escapeHtml(item)}</span>`;
}

function resolvePropValue(raw: unknown, ctx: RenderContext): string {
  if (typeof raw === "string" && raw.startsWith("$") && ctx.state && isSafeKey(raw)) {
    const bound = ctx.state[raw];
    if (bound != null) return String(bound);
  }
  return str(raw);
}

function renderSvgBarChart(title: string, labels: string[], values: number[], unit: string): string {
  const safeLabels = labels.slice(0, 16);
  const safeValues = values.slice(0, safeLabels.length).map((v) => Math.max(0, toFiniteNumber(v, 0)));
  const maxVal = Math.max(1, ...safeValues);
  const vbW = 480;
  const vbH = 210;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;
  const count = Math.max(1, safeValues.length);
  const slot = plotW / count;
  const barW = Math.max(10, Math.min(44, slot * 0.58));

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map((frac) => {
      const y = (padT + plotH * (1 - frac)).toFixed(1);
      const tick = Math.round(maxVal * frac);
      return `<line x1="${padL}" y1="${y}" x2="${vbW - padR}" y2="${y}" class="oui-chart-grid"/><text x="${padL - 8}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="end" class="oui-chart-tick">${escapeHtml(tick)}</text>`;
    })
    .join("");

  const bars = safeValues
    .map((v, i) => {
      const h = (v / maxVal) * plotH;
      const x = padL + i * slot + (slot - barW) / 2;
      const y = padT + plotH - h;
      const lbl = safeLabels[i] ?? `${i + 1}`;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, h).toFixed(1)}" rx="2" class="oui-chart-bar"><title>${escapeHtml(lbl)}: ${escapeHtml(v)} ${escapeHtml(unit)}</title></rect><text x="${(x + barW / 2).toFixed(1)}" y="${vbH - 12}" text-anchor="middle" class="oui-chart-label">${escapeHtml(lbl)}</text>`;
    })
    .join("");

  const heading = title ? `<figcaption class="oui-chart-title"><span>${escapeHtml(title)}</span>${unit ? `<span class="oui-chart-unit">${escapeHtml(unit)}</span>` : ""}</figcaption>` : "";
  return `<figure class="oui-chart">${heading}<svg class="oui-svg" viewBox="0 0 ${vbW} ${vbH}" role="img" aria-label="${escapeAttr(title || "Bar chart")}"><title>${escapeHtml(title || "Bar chart")}</title>${gridLines}${bars}</svg></figure>`;
}

function renderSvgLineChart(title: string, labels: string[], values: number[], unit: string): string {
  const safeLabels = labels.slice(0, 24);
  const safeValues = values.slice(0, safeLabels.length).map((v) => toFiniteNumber(v, 0));
  if (safeValues.length === 0) {
    return `<div class="oui-empty-inline">Awaiting chart points…</div>`;
  }
  const minVal = Math.min(0, ...safeValues);
  const maxVal = Math.max(minVal + 1, ...safeValues);
  const span = maxVal - minVal;
  const vbW = 480;
  const vbH = 210;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;
  const denom = Math.max(1, safeValues.length - 1);

  const pts = safeValues.map((v, i) => ({
    x: padL + (i / denom) * plotW,
    y: padT + plotH - ((v - minVal) / span) * plotH,
    v,
    lbl: safeLabels[i] ?? `${i + 1}`,
  }));

  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const firstPt = pts[0]!;
  const lastPt = pts[pts.length - 1]!;
  const areaPath = `${linePath} L${lastPt.x.toFixed(1)},${(padT + plotH).toFixed(1)} L${firstPt.x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  const gridLines = [0, 0.5, 1]
    .map((frac) => {
      const y = (padT + plotH * (1 - frac)).toFixed(1);
      const tick = Math.round(minVal + span * frac);
      return `<line x1="${padL}" y1="${y}" x2="${vbW - padR}" y2="${y}" class="oui-chart-grid"/><text x="${padL - 8}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="end" class="oui-chart-tick">${escapeHtml(tick)}</text>`;
    })
    .join("");

  const dots = pts
    .map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" class="oui-chart-dot"><title>${escapeHtml(p.lbl)}: ${escapeHtml(p.v)} ${escapeHtml(unit)}</title></circle><text x="${p.x.toFixed(1)}" y="${vbH - 12}" text-anchor="middle" class="oui-chart-label">${escapeHtml(p.lbl)}</text>`)
    .join("");

  const heading = title ? `<figcaption class="oui-chart-title"><span>${escapeHtml(title)}</span>${unit ? `<span class="oui-chart-unit">${escapeHtml(unit)}</span>` : ""}</figcaption>` : "";
  return `<figure class="oui-chart">${heading}<svg class="oui-svg" viewBox="0 0 ${vbW} ${vbH}" role="img" aria-label="${escapeAttr(title || "Line chart")}"><title>${escapeHtml(title || "Line chart")}</title>${gridLines}<path d="${areaPath}" class="oui-chart-area"/><path d="${linePath}" class="oui-chart-line"/>${dots}</svg></figure>`;
}

function renderSvgDonutChart(title: string, labels: string[], values: number[], unit: string): string {
  const safeValues = values.slice(0, 6).map((v) => Math.max(0, toFiniteNumber(v, 0)));
  const total = Math.max(1, safeValues.reduce((a, b) => a + b, 0));
  const r = 64;
  const cx = 96;
  const cy = 96;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  const segClasses = ["oui-donut-0", "oui-donut-1", "oui-donut-2", "oui-donut-3", "oui-donut-4", "oui-donut-5"];
  const arcs = safeValues
    .map((v, i) => {
      const len = (v / total) * circ;
      const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke-width="24" stroke-dasharray="${len.toFixed(2)} ${(circ - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" class="${segClasses[i % segClasses.length]}"><title>${escapeHtml(labels[i] ?? `Slice ${i + 1}`)}: ${escapeHtml(v)} ${escapeHtml(unit)}</title></circle>`;
      offset += len;
      return seg;
    })
    .join("");

  const legend = safeValues
    .map((v, i) => {
      const pct = ((v / total) * 100).toFixed(1);
      return `<li class="oui-legend-item"><span class="oui-legend-swatch ${segClasses[i % segClasses.length]}"></span><span class="oui-legend-name">${escapeHtml(labels[i] ?? `Slice ${i + 1}`)}</span><span class="oui-legend-val">${escapeHtml(pct)}%</span></li>`;
    })
    .join("");

  const heading = title ? `<figcaption class="oui-chart-title"><span>${escapeHtml(title)}</span>${unit ? `<span class="oui-chart-unit">${escapeHtml(unit)}</span>` : ""}</figcaption>` : "";
  return `<figure class="oui-chart">${heading}<div class="oui-donut-wrap"><svg class="oui-svg oui-svg--donut" viewBox="0 0 192 192" role="img" aria-label="${escapeAttr(title || "Donut chart")}"><title>${escapeHtml(title || "Donut chart")}</title>${arcs}<text x="${cx}" y="${cy + 5}" text-anchor="middle" class="oui-donut-total">${escapeHtml(total.toLocaleString("en-US"))}</text></svg><ul class="oui-legend">${legend}</ul></div></figure>`;
}

function renderSvgSparkline(values: number[], label: string): string {
  const safe = values.slice(0, 32).map((v) => toFiniteNumber(v, 0));
  if (safe.length < 2) return `<span class="oui-muted">—</span>`;
  const min = Math.min(...safe);
  const max = Math.max(min + 1, ...safe);
  const span = max - min;
  const vbW = 120;
  const vbH = 30;
  const d = safe
    .map((v, i) => {
      const x = (i / (safe.length - 1)) * (vbW - 4) + 2;
      const y = vbH - 3 - ((v - min) / span) * (vbH - 6);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return `<svg class="oui-sparkline" viewBox="0 0 ${vbW} ${vbH}" role="img" aria-label="${escapeAttr(label || "Trend sparkline")}"><title>${escapeHtml(label || "Trend sparkline")}</title><path d="${d}" class="oui-chart-line"/></svg>`;
}

function renderComponentInner(node: ElementNode, domId: string, ctx: RenderContext): string {
  const p = node.props ?? {};
  const partialAttr = node.partial ? ` data-oui-partial="true"` : "";
  const idAttr = `id="${escapeAttr(domId)}" data-oui-type="${escapeAttr(node.typeName)}"${partialAttr}`;

  switch (node.typeName) {
    case "Stack": {
      const dir = str(p["direction"], "col") === "row" ? "oui-stack--row" : "oui-stack--col";
      const gap = `oui-gap--${["none", "sm", "md", "lg"].includes(str(p["gap"], "md")) ? str(p["gap"], "md") : "md"}`;
      const align = str(p["align"], "stretch");
      const alignCls = ["start", "center", "end", "stretch"].includes(align) ? `oui-align--${align}` : "";
      const inner = asArray(p["children"]).map((c) => renderChild(c, ctx)).join("");
      return `<div ${idAttr} class="oui-stack ${dir} ${gap} ${alignCls}">${inner}</div>`;
    }
    case "Row": {
      const gap = `oui-gap--${["sm", "md", "lg"].includes(str(p["gap"], "md")) ? str(p["gap"], "md") : "md"}`;
      const justify = str(p["justify"], "start");
      const justCls = ["start", "between", "end", "center"].includes(justify) ? `oui-justify--${justify}` : "oui-justify--start";
      const inner = asArray(p["children"]).map((c) => renderChild(c, ctx)).join("");
      return `<div ${idAttr} class="oui-row ${gap} ${justCls}">${inner}</div>`;
    }
    case "Grid": {
      const cols = clamp(Math.round(toFiniteNumber(p["columns"], 2)), 1, 4);
      const gap = `oui-gap--${["sm", "md", "lg"].includes(str(p["gap"], "md")) ? str(p["gap"], "md") : "md"}`;
      const inner = asArray(p["children"]).map((c) => renderChild(c, ctx)).join("");
      return `<div ${idAttr} class="oui-grid oui-cols--${cols} ${gap}">${inner}</div>`;
    }
    case "Card": {
      const title = str(p["title"]);
      const eyebrow = str(p["eyebrow"]);
      const tone = ["default", "subtle", "accent", "danger"].includes(str(p["tone"], "default"))
        ? str(p["tone"], "default")
        : "default";
      const header = title || eyebrow
        ? `<header class="oui-card-head">${eyebrow ? `<span class="oui-eyebrow">${escapeHtml(eyebrow)}</span>` : ""}${title ? `<h3 class="oui-card-title">${escapeHtml(title)}</h3>` : ""}</header>`
        : "";
      const inner = asArray(p["children"]).map((c) => renderChild(c, ctx)).join("");
      return `<section ${idAttr} class="oui-card oui-card--${tone}">${header}<div class="oui-card-body">${inner}</div></section>`;
    }
    case "Section": {
      const title = str(p["title"]);
      const subtitle = str(p["subtitle"]);
      const inner = asArray(p["children"]).map((c) => renderChild(c, ctx)).join("");
      return `<section ${idAttr} class="oui-section"><div class="oui-section-head"><h3>${escapeHtml(title)}</h3>${subtitle ? `<p class="oui-muted">${escapeHtml(subtitle)}</p>` : ""}</div>${inner}</section>`;
    }
    case "Divider": {
      const label = str(p["label"]);
      return label
        ? `<div ${idAttr} class="oui-divider" role="separator"><span>${escapeHtml(label)}</span></div>`
        : `<hr ${idAttr} class="oui-hr"/>`;
    }
    case "Tabs": {
      const items = asArray(p["items"]).filter(isElementNode);
      const groupName = `${domId}-tab`;
      const labels = items
        .map((it, i) => {
          const checked = i === 0 ? " checked" : "";
          const tid = `${domId}-t-${i}`;
          const lbl = str(it.props["label"], `Tab ${i + 1}`);
          const panel = asArray(it.props["children"]).map((c) => renderChild(c, ctx)).join("");
          return `<input class="oui-tab-radio" type="radio" name="${escapeAttr(groupName)}" id="${escapeAttr(tid)}"${checked}/><label class="oui-tab-label" for="${escapeAttr(tid)}">${escapeHtml(lbl)}</label><div class="oui-tab-panel">${panel}</div>`;
        })
        .join("");
      return `<div ${idAttr} class="oui-tabs">${labels}</div>`;
    }
    case "TabItem": {
      const inner = asArray(p["children"]).map((c) => renderChild(c, ctx)).join("");
      return `<div ${idAttr} class="oui-tab-panel">${inner}</div>`;
    }
    case "Accordion": {
      const items = asArray(p["items"]).map((c) => renderChild(c, ctx)).join("");
      return `<div ${idAttr} class="oui-accordion">${items}</div>`;
    }
    case "AccordionItem": {
      const title = str(p["title"]);
      const content = str(p["content"]);
      const openAttr = p["open"] === true ? " open" : "";
      return `<details ${idAttr} class="oui-acc-item"${openAttr}><summary class="oui-acc-summary">${escapeHtml(title)}</summary><p class="oui-acc-body">${escapeHtml(content)}</p></details>`;
    }
    case "Callout": {
      const title = str(p["title"]);
      const message = str(p["message"]);
      const v = ["info", "success", "warning", "error"].includes(str(p["variant"], "info"))
        ? str(p["variant"], "info")
        : "info";
      return `<aside ${idAttr} class="oui-callout oui-callout--${v}" role="status"><strong class="oui-callout-title">${escapeHtml(title)}</strong><p class="oui-callout-msg">${escapeHtml(message)}</p></aside>`;
    }
    case "EmptyState": {
      const title = str(p["title"], "No items");
      const desc = str(p["description"]);
      const act = str(p["actionLabel"]);
      const btn = act
        ? `<button type="button" class="oui-btn oui-btn--secondary" hx-post="${escapeAttr(ctx.actionEndpoint)}" hx-vals='${escapeAttr(JSON.stringify({ action: "empty_cta", label: act }))}' hx-target="${escapeAttr(ctx.actionTarget)}" hx-swap="innerHTML">${escapeHtml(act)}</button>`
        : "";
      return `<div ${idAttr} class="oui-empty"><h4>${escapeHtml(title)}</h4>${desc ? `<p class="oui-muted">${escapeHtml(desc)}</p>` : ""}${btn}</div>`;
    }
    case "Heading": {
      const level = clamp(Math.round(toFiniteNumber(p["level"], 2)), 1, 4);
      const tag = `h${level}`;
      return `<${tag} ${idAttr} class="oui-heading oui-h${level}">${escapeHtml(str(p["text"]))}</${tag}>`;
    }
    case "Text": {
      const variant = ["body", "muted", "lead", "mono", "caption"].includes(str(p["variant"], "body"))
        ? str(p["variant"], "body")
        : "body";
      return `<p ${idAttr} class="oui-text oui-text--${variant}">${escapeHtml(str(p["content"]))}</p>`;
    }
    case "Badge": {
      const label = str(p["label"]);
      const cls = renderBadgeClass(str(p["variant"], "neutral"));
      return `<span ${idAttr} class="oui-badge ${cls}">${escapeHtml(label)}</span>`;
    }
    case "Tag": {
      const text = str(p["text"]);
      const cls = renderBadgeClass(str(p["variant"], "neutral"));
      return `<span ${idAttr} class="oui-tag ${cls}">${escapeHtml(text)}</span>`;
    }
    case "CodeBlock": {
      const code = str(p["code"]);
      const lang = str(p["language"], "text");
      return `<div ${idAttr} class="oui-codeblock"><div class="oui-codeblock-lang">${escapeHtml(lang)}</div><pre class="oui-codeblock-pre"><code>${escapeHtml(code)}</code></pre></div>`;
    }
    case "Link": {
      const label = str(p["label"]);
      const safeHref = sanitizeUrl(p["href"]);
      if (!safeHref) {
        return `<span ${idAttr} class="oui-link-blocked" title="Unsafe URL blocked">${escapeHtml(label)}</span>`;
      }
      const external = safeHref.startsWith("http://") || safeHref.startsWith("https://");
      const rel = external ? ` target="_blank" rel="noopener noreferrer"` : "";
      return `<a ${idAttr} class="oui-link" href="${escapeAttr(safeHref)}"${rel}>${escapeHtml(label)}</a>`;
    }
    case "KeyValue": {
      return `<div ${idAttr} class="oui-kv"><dt class="oui-kv-k">${escapeHtml(str(p["label"]))}</dt><dd class="oui-kv-v">${escapeHtml(str(p["value"]))}</dd></div>`;
    }
    case "List": {
      const ordered = p["ordered"] === true;
      const tag = ordered ? "ol" : "ul";
      const items = asArray(p["items"])
        .map((it) => `<li>${isElementNode(it) ? renderElementNode(it, ctx) : escapeHtml(str(it))}</li>`)
        .join("");
      return `<${tag} ${idAttr} class="oui-list">${items}</${tag}>`;
    }
    case "Metric": {
      const label = str(p["label"]);
      const value = str(p["value"]);
      const delta = str(p["delta"]);
      const trend = ["up", "down", "flat"].includes(str(p["trend"], "flat")) ? str(p["trend"], "flat") : "flat";
      const deltaHtml = delta ? `<span class="oui-metric-delta oui-trend--${trend}">${escapeHtml(delta)}</span>` : "";
      return `<div ${idAttr} class="oui-metric"><span class="oui-metric-label">${escapeHtml(label)}</span><strong class="oui-metric-value">${escapeHtml(value)}</strong>${deltaHtml}</div>`;
    }
    case "StatGroup": {
      const metrics = asArray(p["metrics"]).map((c) => renderChild(c, ctx)).join("");
      return `<div ${idAttr} class="oui-stat-group">${metrics}</div>`;
    }
    case "Table": {
      const rawCols = asArray(p["columns"]);
      const cols = rawCols.map((c) => {
        if (isElementNode(c)) {
          return { label: str(c.props["label"]), type: str(c.props["type"], "string") };
        }
        return { label: str(c), type: "string" };
      });
      const rows = asArray(p["rows"]);
      const caption = str(p["caption"]);
      const ths = cols
        .map((c) => `<th scope="col" class="${c.type === "number" ? "oui-num" : ""}">${escapeHtml(c.label)}</th>`)
        .join("");
      const trs = rows
        .map((r) => {
          const cells = asArray(r);
          const tds = cols
            .map((c, idx) => {
              const cell = cells[idx];
              if (c.type === "status") {
                const statusText = str(cell);
                return `<td><span class="oui-badge ${renderBadgeClass(statusText)}">${escapeHtml(statusText)}</span></td>`;
              }
              if (c.type === "number") {
                const numVal = toFiniteNumber(cell, NaN);
                const formatted = Number.isFinite(numVal) ? numVal.toLocaleString("en-US") : escapeHtml(str(cell));
                return `<td class="oui-num">${formatted}</td>`;
              }
              return `<td class="oui-cell-wrap">${isElementNode(cell) ? renderElementNode(cell, ctx) : escapeHtml(str(cell))}</td>`;
            })
            .join("");
          return `<tr>${tds}</tr>`;
        })
        .join("");
      return `<div ${idAttr} class="oui-table-wrap"><table class="oui-table">${caption ? `<caption>${escapeHtml(caption)}</caption>` : ""}<thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`;
    }
    case "Col": {
      return `<span ${idAttr}>${escapeHtml(str(p["label"]))}</span>`;
    }
    case "Progress": {
      const label = str(p["label"]);
      const max = Math.max(1, toFiniteNumber(p["max"], 100));
      const val = clamp(toFiniteNumber(p["value"], 0), 0, max);
      const pct = Math.round((val / max) * 100);
      return `<div ${idAttr} class="oui-progress"><div class="oui-progress-meta"><span>${escapeHtml(label)}</span><span class="oui-num">${pct}%</span></div><progress class="oui-progress-bar" value="${val}" max="${max}">${pct}%</progress></div>`;
    }
    case "BarChart": {
      const labels = asArray(p["labels"]).map((x) => str(x));
      const values = asArray(p["values"]).map((x) => toFiniteNumber(x, 0));
      return `<div ${idAttr}>${renderSvgBarChart(str(p["title"]), labels, values, str(p["unit"]))}</div>`;
    }
    case "LineChart": {
      const labels = asArray(p["labels"]).map((x) => str(x));
      const values = asArray(p["values"]).map((x) => toFiniteNumber(x, 0));
      return `<div ${idAttr}>${renderSvgLineChart(str(p["title"]), labels, values, str(p["unit"]))}</div>`;
    }
    case "DonutChart": {
      const labels = asArray(p["labels"]).map((x) => str(x));
      const values = asArray(p["values"]).map((x) => toFiniteNumber(x, 0));
      return `<div ${idAttr}>${renderSvgDonutChart(str(p["title"]), labels, values, str(p["unit"]))}</div>`;
    }
    case "Sparkline": {
      const values = asArray(p["values"]).map((x) => toFiniteNumber(x, 0));
      return `<span ${idAttr} class="oui-spark-wrap">${renderSvgSparkline(values, str(p["label"]))}</span>`;
    }
    case "Form": {
      const formName = str(p["name"], "openui-form");
      const submitLabel = str(p["submitLabel"]);
      const children = asArray(p["children"]).map((c) => renderChild(c, ctx)).join("");
      const submitBtn = submitLabel
        ? `<div class="oui-form-foot"><button type="submit" class="oui-btn oui-btn--primary">${escapeHtml(submitLabel)}</button></div>`
        : "";
      return `<form ${idAttr} class="oui-form" hx-post="${escapeAttr(ctx.actionEndpoint)}" hx-target="${escapeAttr(ctx.actionTarget)}" hx-swap="innerHTML"><input type="hidden" name="__oui_form" value="${escapeAttr(formName)}"/>${children}${submitBtn}</form>`;
    }
    case "Input": {
      const name = str(p["name"], "field");
      const label = str(p["label"], name);
      const placeholder = str(p["placeholder"]);
      const type = ["text", "email", "number", "search", "url"].includes(str(p["type"], "text"))
        ? str(p["type"], "text")
        : "text";
      const val = resolvePropValue(p["value"], ctx);
      const inputId = `${domId}-ctrl`;
      return `<div ${idAttr} class="oui-field"><label class="oui-label" for="${escapeAttr(inputId)}">${escapeHtml(label)}</label><input class="oui-input" id="${escapeAttr(inputId)}" name="${escapeAttr(name)}" type="${escapeAttr(type)}" placeholder="${escapeAttr(placeholder)}" value="${escapeAttr(val)}"/></div>`;
    }
    case "TextArea": {
      const name = str(p["name"], "note");
      const label = str(p["label"], name);
      const placeholder = str(p["placeholder"]);
      const rows = clamp(Math.round(toFiniteNumber(p["rows"], 3)), 2, 12);
      const val = resolvePropValue(p["value"], ctx);
      const inputId = `${domId}-ctrl`;
      return `<div ${idAttr} class="oui-field"><label class="oui-label" for="${escapeAttr(inputId)}">${escapeHtml(label)}</label><textarea class="oui-textarea" id="${escapeAttr(inputId)}" name="${escapeAttr(name)}" rows="${rows}" placeholder="${escapeAttr(placeholder)}">${escapeHtml(val)}</textarea></div>`;
    }
    case "Select": {
      const name = str(p["name"], "select");
      const label = str(p["label"], name);
      const selected = resolvePropValue(p["value"], ctx);
      const opts = asArray(p["options"])
        .map((opt) => {
          if (isElementNode(opt)) {
            const ov = str(opt.props["value"]);
            const ol = str(opt.props["label"], ov);
            const sel = selected && selected === ov ? " selected" : "";
            return `<option value="${escapeAttr(ov)}"${sel}>${escapeHtml(ol)}</option>`;
          }
          const ov = str(opt);
          const sel = selected && selected === ov ? " selected" : "";
          return `<option value="${escapeAttr(ov)}"${sel}>${escapeHtml(ov)}</option>`;
        })
        .join("");
      const inputId = `${domId}-ctrl`;
      return `<div ${idAttr} class="oui-field"><label class="oui-label" for="${escapeAttr(inputId)}">${escapeHtml(label)}</label><select class="oui-select" id="${escapeAttr(inputId)}" name="${escapeAttr(name)}">${opts}</select></div>`;
    }
    case "SelectItem": {
      const ov = str(p["value"]);
      return `<option ${idAttr} value="${escapeAttr(ov)}">${escapeHtml(str(p["label"], ov))}</option>`;
    }
    case "Checkbox": {
      const name = str(p["name"], "check");
      const label = str(p["label"], name);
      const checked = p["checked"] === true ? " checked" : "";
      const inputId = `${domId}-ctrl`;
      return `<label ${idAttr} class="oui-check" for="${escapeAttr(inputId)}"><input id="${escapeAttr(inputId)}" name="${escapeAttr(name)}" type="checkbox" value="true"${checked}/><span>${escapeHtml(label)}</span></label>`;
    }
    case "Switch": {
      const name = str(p["name"], "toggle");
      const label = str(p["label"], name);
      const checked = p["checked"] === true ? " checked" : "";
      const inputId = `${domId}-ctrl`;
      return `<label ${idAttr} class="oui-switch" for="${escapeAttr(inputId)}"><input id="${escapeAttr(inputId)}" name="${escapeAttr(name)}" type="checkbox" role="switch" value="true"${checked}/><span class="oui-switch-track" aria-hidden="true"></span><span>${escapeHtml(label)}</span></label>`;
    }
    case "RadioGroup": {
      const name = str(p["name"], "radio");
      const label = str(p["label"], name);
      const selected = resolvePropValue(p["selected"], ctx);
      const radios = asArray(p["options"])
        .map((opt, idx) => {
          const val = str(opt);
          const rid = `${domId}-r-${idx}`;
          const checked = selected === val || (!selected && idx === 0) ? " checked" : "";
          return `<label class="oui-radio" for="${escapeAttr(rid)}"><input id="${escapeAttr(rid)}" name="${escapeAttr(name)}" type="radio" value="${escapeAttr(val)}"${checked}/><span>${escapeHtml(val)}</span></label>`;
        })
        .join("");
      return `<fieldset ${idAttr} class="oui-fieldset"><legend class="oui-label">${escapeHtml(label)}</legend><div class="oui-radio-row">${radios}</div></fieldset>`;
    }
    case "Slider": {
      const name = str(p["name"], "range");
      const label = str(p["label"], name);
      const min = toFiniteNumber(p["min"], 0);
      const max = toFiniteNumber(p["max"], 100);
      const val = clamp(toFiniteNumber(p["value"], min), min, max);
      const step = Math.max(0.01, toFiniteNumber(p["step"], 1));
      const inputId = `${domId}-ctrl`;
      return `<div ${idAttr} class="oui-field"><label class="oui-label oui-label--split" for="${escapeAttr(inputId)}"><span>${escapeHtml(label)}</span><output class="oui-num" data-oui-range-out="${escapeAttr(inputId)}">${escapeHtml(val)}</output></label><input class="oui-slider" id="${escapeAttr(inputId)}" name="${escapeAttr(name)}" type="range" min="${min}" max="${max}" value="${val}" step="${step}"/></div>`;
    }
    case "DateInput": {
      const name = str(p["name"], "date");
      const label = str(p["label"], name);
      const val = resolvePropValue(p["value"], ctx);
      const inputId = `${domId}-ctrl`;
      return `<div ${idAttr} class="oui-field"><label class="oui-label" for="${escapeAttr(inputId)}">${escapeHtml(label)}</label><input class="oui-input" id="${escapeAttr(inputId)}" name="${escapeAttr(name)}" type="date" value="${escapeAttr(val)}"/></div>`;
    }
    case "Button": {
      const label = str(p["label"], "Action");
      const variant = ["primary", "secondary", "ghost", "danger"].includes(str(p["variant"], "primary"))
        ? str(p["variant"], "primary")
        : "primary";
      const actionName = str(p["action"], label.toLowerCase().replace(/[^a-z0-9_-]+/g, "_"));
      const btnName = str(p["name"], "action");
      const btnVal = str(p["value"], actionName);
      const vals = JSON.stringify({ __oui_action: actionName, [btnName]: btnVal });
      return `<button ${idAttr} type="button" class="oui-btn oui-btn--${variant}" hx-post="${escapeAttr(ctx.actionEndpoint)}" hx-include="closest form" hx-vals='${escapeAttr(vals)}' hx-target="${escapeAttr(ctx.actionTarget)}" hx-swap="innerHTML">${escapeHtml(label)}</button>`;
    }
    case "ButtonGroup": {
      const btns = asArray(p["buttons"]).map((c) => renderChild(c, ctx)).join("");
      return `<div ${idAttr} class="oui-btn-group">${btns}</div>`;
    }
    default: {
      const inner = asArray(p["children"]).map((c) => renderChild(c, ctx)).join("");
      return `<div ${idAttr} class="oui-generic"><span class="oui-eyebrow">${escapeHtml(node.typeName)}</span>${inner}</div>`;
    }
  }
}

export function renderElementNode(node: ElementNode, ctx: RenderContext): string {
  const domId = nextDomId(node, ctx);
  const html = renderComponentInner(node, domId, ctx);
  const isInteractive = INTERACTIVE_TYPES.has(node.typeName);
  if (ctx.nodeMap) {
    // Structural hash ignores transient streaming partial flag on interactive inputs
    const structuralSource = isInteractive
      ? `${node.typeName}:${JSON.stringify(node.props ?? {})}`
      : html;
    ctx.nodeMap.set(domId, {
      domId,
      typeName: node.typeName,
      html,
      isInteractive,
      structuralHash: structuralSource,
    });
  }
  if (isInteractive && ctx.interactiveIds) {
    ctx.interactiveIds.add(domId);
  }
  return html;
}

export function renderOpenUiToHtml(
  root: ElementNode | null,
  options?: Partial<Pick<RenderContext, "actionEndpoint" | "actionTarget" | "state">>
): string {
  if (!root) {
    return `<div class="oui-empty-inline">Waiting for OpenUI Lang stream…</div>`;
  }
  const ctx: RenderContext = {
    actionEndpoint: options?.actionEndpoint ?? "/api/action",
    actionTarget: options?.actionTarget ?? "#action-result",
    ...(options?.state ? { state: options.state } : {}),
  };
  return renderElementNode(root, ctx);
}
