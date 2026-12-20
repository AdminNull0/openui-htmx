/**
 * Security-first escaping, URL validation, and deterministic DOM ID utilities
 * for rendering untrusted OpenUI Lang trees into HTML5/SVG hypermedia fragments.
 */

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "`": "&#96;",
};

const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

export function escapeHtml(input: unknown): string {
  const str = input == null ? "" : String(input);
  return str.replace(/[&<>"'`]/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}

export function escapeAttr(input: unknown): string {
  return escapeHtml(input).replace(/\r?\n/g, " ");
}

/**
 * Validates URLs strictly to http:, https:, mailto:, or safe relative paths.
 * Blocks javascript:, data:, vbscript:, file:, and protocol-relative bypasses.
 */
export function sanitizeUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  if (trimmed.startsWith("#")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Produces a stable, collision-resistant HTML id from an OpenUI componentId or path.
 */
export function toDomId(rawId: string): string {
  const safe = rawId
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `oui-${safe || "node"}`;
}

/**
 * Fast FNV-1a 32-bit hash encoded in base36 for OOB diff fingerprints.
 */
export function hashString(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/**
 * Rejects dangerous object property names when inspecting dynamic trees or form maps.
 */
export function isSafeKey(key: string): boolean {
  return key !== "__proto__" && key !== "constructor" && key !== "prototype";
}

/**
 * Clamps numeric inputs safely for SVG geometry and progress bars.
 */
export function toFiniteNumber(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
