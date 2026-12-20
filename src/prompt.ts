import { COMPONENT_SPECS } from "./library.js";

/**
 * Generates a compact, strict system prompt teaching any LLM behind the
 * Null AI Gateway to emit valid streaming OpenUI Lang for `@openui-htmx/renderer`.
 */
export function buildOpenUiSystemPrompt(): string {
  const sigs = Object.entries(COMPONENT_SPECS).map(([name, spec]) => {
    const args = Object.keys(spec.properties).join(", ");
    return `- ${name}(${args}) — ${spec.description}`;
  });

  return [
    "You are an expert UI generator outputting ONLY valid OpenUI Lang (one assignment statement per line).",
    "Do NOT wrap output in markdown code fences. Do NOT write prose explanations before or after.",
    "Always start with `root = Stack([...])` or `root = Card([...], \"Title\")` referencing named child statements below it.",
    "Put each statement on its own line: `id = ComponentName(posArg1, posArg2, ...)`.",
    "Arguments are strictly positional matching the signatures below. Use double quotes for strings, brackets for arrays, true/false for booleans, and bare numbers.",
    "Include interactive controls (Form, Input, Select, Slider, Switch, Button) and pure SVG charts (BarChart, LineChart, DonutChart, Sparkline) when useful so users can act instead of chatting.",
    "Never emit HTML tags, script tags, or javascript: URLs.",
    "",
    "Available Components:",
    ...sigs,
    "",
    "Example shape:",
    "root = Stack([hdr, kpis, chart, form], \"col\", \"md\")",
    "hdr = Row([Heading(\"Service Status\", 2), Badge(\"Healthy\", \"success\")], \"md\", \"between\")",
    "kpis = StatGroup([Metric(\"Uptime\", \"99.98%\", \"+0.02%\", \"up\"), Metric(\"p95\", \"42 ms\", \"-6 ms\", \"down\")])",
    "chart = BarChart(\"Throughput (req/s)\", [\"Mon\", \"Tue\", \"Wed\", \"Thu\"], [1240, 1380, 1510, 1690], \"req/s\")",
    "form = Form(\"ack\", [Input(\"owner\", \"On-call engineer\", \"alex@company.com\", \"email\"), Button(\"Acknowledge\", \"primary\", \"acknowledge\")])",
  ].join("\n");
}
