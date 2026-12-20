import type { LibraryJSONSchema } from "@openuidev/lang-core";

/**
 * Canonical 39-component OpenUI Lang hypermedia library schema.
 * Positional property order matches key order inside each component's `properties`.
 */

type PropSpec = Record<string, { type?: string; description?: string; items?: unknown; $ref?: string; enum?: string[]; additionalProperties?: unknown }>;

interface ComponentSpec {
  description: string;
  properties: PropSpec;
  required?: string[];
}

export const COMPONENT_SPECS: Record<string, ComponentSpec> = {
  // Layout
  Stack: {
    description: "Vertical or horizontal flex container for grouping components.",
    properties: {
      children: { type: "array", description: "Child components" },
      direction: { type: "string", enum: ["col", "row"], description: "Layout axis" },
      gap: { type: "string", enum: ["none", "sm", "md", "lg"], description: "Gap size" },
      align: { type: "string", enum: ["start", "center", "end", "stretch"], description: "Cross-axis alignment" },
    },
    required: ["children"],
  },
  Card: {
    description: "Bordered tonal surface card with optional title and eyebrow label.",
    properties: {
      children: { type: "array", description: "Child components inside the card" },
      title: { type: "string", description: "Card heading" },
      eyebrow: { type: "string", description: "Short uppercase kicker label" },
      tone: { type: "string", enum: ["default", "subtle", "accent", "danger"], description: "Visual tone" },
    },
    required: ["children"],
  },
  Row: {
    description: "Horizontal row layout with wrapping.",
    properties: {
      children: { type: "array", description: "Child components" },
      gap: { type: "string", enum: ["sm", "md", "lg"] },
      justify: { type: "string", enum: ["start", "between", "end", "center"] },
    },
    required: ["children"],
  },
  Grid: {
    description: "Responsive CSS Grid container.",
    properties: {
      children: { type: "array", description: "Grid items" },
      columns: { type: "number", description: "Target column count (1-4)" },
      gap: { type: "string", enum: ["sm", "md", "lg"] },
    },
    required: ["children"],
  },
  Section: {
    description: "Named semantic section with header and hairline divider.",
    properties: {
      title: { type: "string" },
      children: { type: "array" },
      subtitle: { type: "string" },
    },
    required: ["title", "children"],
  },
  Divider: {
    description: "Subtle horizontal rule with optional centered label.",
    properties: {
      label: { type: "string" },
    },
  },
  Tabs: {
    description: "Native accessible tabs group powered by radio/panel CSS without client JS.",
    properties: {
      items: { type: "array", description: "Array of TabItem components" },
    },
    required: ["items"],
  },
  TabItem: {
    description: "Single tab label and panel content.",
    properties: {
      label: { type: "string" },
      children: { type: "array" },
    },
    required: ["label", "children"],
  },
  Accordion: {
    description: "Native accessible disclosure list using HTML <details>.",
    properties: {
      items: { type: "array", description: "Array of AccordionItem components" },
    },
    required: ["items"],
  },
  AccordionItem: {
    description: "Collapsible disclosure panel.",
    properties: {
      title: { type: "string" },
      content: { type: "string" },
      open: { type: "boolean" },
    },
    required: ["title", "content"],
  },
  Callout: {
    description: "Inline status notice with clear recovery guidance.",
    properties: {
      title: { type: "string" },
      message: { type: "string" },
      variant: { type: "string", enum: ["info", "success", "warning", "error"] },
    },
    required: ["title", "message"],
  },
  EmptyState: {
    description: "Clear empty-state placeholder with optional CTA.",
    properties: {
      title: { type: "string" },
      description: { type: "string" },
      actionLabel: { type: "string" },
    },
    required: ["title"],
  },

  // Typography & Metadata
  Heading: {
    description: "Section heading (levels 1-4).",
    properties: {
      text: { type: "string" },
      level: { type: "number" },
    },
    required: ["text"],
  },
  Text: {
    description: "Body or muted paragraph text.",
    properties: {
      content: { type: "string" },
      variant: { type: "string", enum: ["body", "muted", "lead", "mono", "caption"] },
    },
    required: ["content"],
  },
  Badge: {
    description: "Compact status badge.",
    properties: {
      label: { type: "string" },
      variant: { type: "string", enum: ["neutral", "accent", "success", "warning", "danger"] },
    },
    required: ["label"],
  },
  Tag: {
    description: "Inline taxonomy tag.",
    properties: {
      text: { type: "string" },
      variant: { type: "string", enum: ["neutral", "accent", "success", "warning", "danger"] },
    },
    required: ["text"],
  },
  CodeBlock: {
    description: "Formatted monospace code block.",
    properties: {
      code: { type: "string" },
      language: { type: "string" },
    },
    required: ["code"],
  },
  Link: {
    description: "Safe external or internal anchor (http/https/mailto only).",
    properties: {
      label: { type: "string" },
      href: { type: "string" },
    },
    required: ["label", "href"],
  },
  KeyValue: {
    description: "Single key/value specification row.",
    properties: {
      label: { type: "string" },
      value: { type: "string" },
    },
    required: ["label", "value"],
  },
  List: {
    description: "Ordered or unordered list of items.",
    properties: {
      items: { type: "array", description: "Strings or components" },
      ordered: { type: "boolean" },
    },
    required: ["items"],
  },

  // Data Display & Pure SVG Charts
  Metric: {
    description: "Tabular-num KPI figure with optional delta.",
    properties: {
      label: { type: "string" },
      value: { type: "string" },
      delta: { type: "string" },
      trend: { type: "string", enum: ["up", "down", "flat"] },
    },
    required: ["label", "value"],
  },
  StatGroup: {
    description: "Hairline-divided horizontal strip of Metric cards.",
    properties: {
      metrics: { type: "array", description: "Array of Metric components" },
    },
    required: ["metrics"],
  },
  Table: {
    description: "Semantic accessible data table with tabular-nums.",
    properties: {
      columns: { type: "array", description: "Array of Col definitions or header strings" },
      rows: { type: "array", description: "Array of row arrays" },
      caption: { type: "string" },
    },
    required: ["columns", "rows"],
  },
  Col: {
    description: "Column definition for Table.",
    properties: {
      label: { type: "string" },
      type: { type: "string", enum: ["string", "number", "status"] },
    },
    required: ["label"],
  },
  Progress: {
    description: "Accessible progress bar.",
    properties: {
      label: { type: "string" },
      value: { type: "number" },
      max: { type: "number" },
    },
    required: ["label", "value"],
  },
  BarChart: {
    description: "Responsive inline SVG bar chart styled strictly via CSS tokens.",
    properties: {
      title: { type: "string" },
      labels: { type: "array", description: "Category labels" },
      values: { type: "array", description: "Numeric series values" },
      unit: { type: "string" },
    },
    required: ["labels", "values"],
  },
  LineChart: {
    description: "Responsive inline SVG line chart with area wash.",
    properties: {
      title: { type: "string" },
      labels: { type: "array" },
      values: { type: "array" },
      unit: { type: "string" },
    },
    required: ["labels", "values"],
  },
  DonutChart: {
    description: "Responsive inline SVG donut breakdown chart.",
    properties: {
      title: { type: "string" },
      labels: { type: "array" },
      values: { type: "array" },
      unit: { type: "string" },
    },
    required: ["labels", "values"],
  },
  Sparkline: {
    description: "Compact inline SVG trend line.",
    properties: {
      values: { type: "array" },
      label: { type: "string" },
    },
    required: ["values"],
  },

  // Interactive HTMX Forms & Controls
  Form: {
    description: "Accessible HTMX form container that posts state to /api/action.",
    properties: {
      name: { type: "string" },
      children: { type: "array" },
      submitLabel: { type: "string" },
    },
    required: ["name", "children"],
  },
  Input: {
    description: "Text/email/number input bound to an OpenUI $variable.",
    properties: {
      name: { type: "string" },
      label: { type: "string" },
      placeholder: { type: "string" },
      type: { type: "string", enum: ["text", "email", "number", "search", "url"] },
      value: { type: "string" },
    },
    required: ["name", "label"],
  },
  TextArea: {
    description: "Multi-line text input.",
    properties: {
      name: { type: "string" },
      label: { type: "string" },
      placeholder: { type: "string" },
      rows: { type: "number" },
      value: { type: "string" },
    },
    required: ["name", "label"],
  },
  Select: {
    description: "Accessible select dropdown with SelectItem children.",
    properties: {
      name: { type: "string" },
      label: { type: "string" },
      options: { type: "array" },
      value: { type: "string" },
    },
    required: ["name", "label", "options"],
  },
  SelectItem: {
    description: "Option entry for Select.",
    properties: {
      value: { type: "string" },
      label: { type: "string" },
    },
    required: ["value"],
  },
  Checkbox: {
    description: "Boolean checkbox control.",
    properties: {
      name: { type: "string" },
      label: { type: "string" },
      checked: { type: "boolean" },
    },
    required: ["name", "label"],
  },
  RadioGroup: {
    description: "Accessible fieldset of radio options.",
    properties: {
      name: { type: "string" },
      label: { type: "string" },
      options: { type: "array" },
      selected: { type: "string" },
    },
    required: ["name", "label", "options"],
  },
  Switch: {
    description: "Accessible toggle switch built on native checkbox.",
    properties: {
      name: { type: "string" },
      label: { type: "string" },
      checked: { type: "boolean" },
    },
    required: ["name", "label"],
  },
  Slider: {
    description: "Range slider with numeric bounds.",
    properties: {
      name: { type: "string" },
      label: { type: "string" },
      min: { type: "number" },
      max: { type: "number" },
      value: { type: "number" },
      step: { type: "number" },
    },
    required: ["name", "label"],
  },
  DateInput: {
    description: "Native date picker control.",
    properties: {
      name: { type: "string" },
      label: { type: "string" },
      value: { type: "string" },
    },
    required: ["name", "label"],
  },
  Button: {
    description: "HTMX action button triggering /api/action or safe link.",
    properties: {
      label: { type: "string" },
      variant: { type: "string", enum: ["primary", "secondary", "ghost", "danger"] },
      action: { type: "string" },
      name: { type: "string" },
      value: { type: "string" },
    },
    required: ["label"],
  },
  ButtonGroup: {
    description: "Grouped row of action buttons.",
    properties: {
      buttons: { type: "array" },
    },
    required: ["buttons"],
  },
};

export const COMPONENT_NAMES = Object.keys(COMPONENT_SPECS);

/**
 * Generates the OpenUI Lang JSON Schema document compatible with
 * `@openuidev/lang-core` `createParser()` and `createStreamingParser()`.
 */
export function createDefaultLibrarySchema(): LibraryJSONSchema {
  const $defs: Record<string, { type: string; description?: string; properties?: Record<string, unknown>; required?: string[]; additionalProperties: boolean }> = {};
  const properties: Record<string, unknown> = {};

  for (const [name, spec] of Object.entries(COMPONENT_SPECS)) {
    const defProps: Record<string, unknown> = {};
    for (const [pk, pv] of Object.entries(spec.properties)) {
      defProps[pk] = { ...pv };
    }
    $defs[name] = {
      type: "object",
      description: spec.description,
      properties: defProps,
      ...(spec.required ? { required: spec.required } : {}),
      additionalProperties: false,
    };
    properties[name] = { $ref: `#/$defs/${name}` };
  }

  return {
    $defs,
    properties,
    actions: {
      ToAssistant: {
        description: "Send a user action back to the server/assistant.",
        params: { message: { type: "string" } },
      },
      OpenUrl: {
        description: "Open a safe http/https URL.",
        params: { url: { type: "string" } },
      },
      Set: {
        description: "Update a reactive $variable.",
        params: { target: { type: "string" }, value: {} },
      },
      Reset: {
        description: "Reset one or more $variables.",
        params: { targets: { type: "array" } },
      },
    },
  };
}
