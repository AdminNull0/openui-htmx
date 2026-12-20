# DESIGN_REFERENCES — `openui-htmx` Workbench

**Named Visual Direction:** *Typeset Wire Press* — warm-paper Swiss editorial metrology paired with crisp technical hypermedia instrumentation (zero SaaS purple, zero neon, zero drop-shadow card soup).

## 3 Curated Gallery References
1. **Siiimple — Editorial Technical Documentation / Minimal Tools** (`https://siiimple.com/`)
   - *Takeaway:* Warm off-white paper canvas (`oklch(0.975 0.008 78)`), razor-thin `1px` warm-stone hairlines, strong typographic hierarchy with generous negative space and restrained single accent.
2. **Site Inspire — Swiss Grid Developer Instruments** (`https://www.siteinspire.com/`)
   - *Takeaway:* Continuous vertical gridlines dividing the live rendered surface from the streaming wire inspector, tabular numerals on every counter (`chunks`, `bytes`, `OOB patches`, `skipped`, `ms`), tight `2–4px` technical corners.
3. **Dark Mode Design / High-Contrast Code Telemetry** (`https://www.darkmodedesign.com/`)
   - *Takeaway:* Inverted deep-ink graphite inspector rail (`oklch(0.205 0.012 62)`) housing raw OpenUI Lang source and live SSE `event: patch` wire frames inside crisp collapsible disclosures, providing immediate visual separation between human UI and machine protocol.

## Color System (OKLCH, 3-Tier Semantic Tokens)
- **Canvas:** `--surface-canvas: oklch(0.972 0.007 80)` (warm newsprint)
- **Surface Panel:** `--surface-panel: oklch(0.992 0.003 80)` (bright rag paper)
- **Surface Subtle:** `--surface-subtle: oklch(0.942 0.010 78)` (recessed band)
- **Surface Wire (Code Rail):** `--surface-wire: oklch(0.195 0.012 58)` (carbon ink)
- **Ink Primary:** `--text-primary: oklch(0.205 0.012 58)` (WCAG AAA on canvas/panel)
- **Ink Secondary:** `--text-secondary: oklch(0.415 0.014 60)` (WCAG AA `> 6.5:1`)
- **Border Hairline:** `--border-subtle: oklch(0.862 0.010 78)`
- **Single Accent (Kiln Terracotta):** `--accent: oklch(0.515 0.165 34)` (`> 4.8:1` on light surface with white text)
- **Status Semantic:** OK emerald `oklch(0.46 0.12 152)`, Warn amber `oklch(0.54 0.14 72)`, Error crimson `oklch(0.48 0.17 24)`.

## 8 Craft Patterns Applied
1. Two-tone inline editorial emphasis in hero masthead.
2. Continuous `1px` vertical & horizontal gridlines framing the workbench panes.
3. Hairline-topped numbered spec strip (`01 / SPEC`, `02 / OOB DIFF`, `03 / ZERO-JS`, `04 / CSP`).
4. Tonal OKLCH layering — zero blurred drop shadows (`box-shadow: none` everywhere).
5. Tight technical corners (`2px`–`4px` outer, concentric inner).
6. Asymmetric split workbench (primary HTMX canvas `1.45fr` / carbon wire inspector `1fr`, stacking cleanly below `960px`).
7. Header-integrated preset triggers & compact telemetry counters (`font-variant-numeric: tabular-nums`).
8. Signature domain micro-interaction: subtle `opacity`/`transform` highlight pulse when an individual `hx-swap-oob` node patches live (honoring `prefers-reduced-motion: reduce`).
