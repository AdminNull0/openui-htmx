export interface OpenUiPreset {
  id: string;
  label: string;
  shortPrompt: string;
  source: string;
}

/**
 * Four real OpenUI Lang programs streamed token-by-token through the exact
 * same `@openuidev/lang-core` streaming parser and HTMX SSE OOB diff engine.
 */
export const OPENUI_PRESETS: Record<string, OpenUiPreset> = {
  incident: {
    id: "incident",
    label: "Incident Triage",
    shortPrompt: "Show active EU-West API incident triage console with actions",
    source: [
      `root = Stack([hdr, alert, stats, layout, actions], "col", "md")`,
      `hdr = Row([Heading("INC-4082 · Checkout Latency Spike", 2), Badge("SEV-2 Active", "danger")], "md", "between")`,
      `alert = Callout("Mitigation active", "Traffic shifted 65% to eu-central-1 fallback pool while Redis shard 03 drains.", "warning")`,
      `stats = StatGroup([m1, m2, m3, m4])`,
      `m1 = Metric("p99 Latency", "482 ms", "+210%", "up")`,
      `m2 = Metric("Error Rate", "1.42%", "+0.9%", "up")`,
      `m3 = Metric("Fallback Share", "65%", "steady", "flat")`,
      `m4 = Metric("Est. Recovery", "11 min", "-4 min", "down")`,
      `layout = Stack([chart, services], "col", "md")`,
      `chart = LineChart("p99 Latency · Last 30 min", ["00m", "05m", "10m", "15m", "20m", "25m", "30m"], [142, 168, 290, 610, 540, 495, 482], "ms")`,
      `services = Table([Col("Service", "string"), Col("Region", "string"), Col("p95", "number"), Col("Status", "status")], [["checkout-api", "eu-west-1", 482, "degraded"], ["payments-gw", "eu-central-1", 118, "healthy"], ["redis-cart-03", "eu-west-1", 312, "draining"], ["edge-router", "global", 24, "healthy"]], "Affected Services")`,
      `actions = Card([triageForm], "Acknowledge & Update Status", "HTMX ROUND-TRIP", "subtle")`,
      `triageForm = Form("incident-response", [Row([owner, sevSelect], "md", "start"), note, Row([btnAck, btnFailover], "sm", "start")], "Post Update")`,
      `owner = Input("responder", "Incident Commander", "oncall@acme.dev", "email")`,
      `sevSelect = Select("severity", "Severity", [SelectItem("sev1", "SEV-1 Critical"), SelectItem("sev2", "SEV-2 Major"), SelectItem("sev3", "SEV-3 Minor")], "sev2")`,
      `note = TextArea("status_note", "Operator Note (type mid-stream to verify focus stays locked)", "Shifted EU checkout traffic and monitoring shard drain...", 2)`,
      `btnAck = Button("Acknowledge Incident", "primary", "acknowledge", "op", "ack")`,
      `btnFailover = Button("Shift 100% Failover", "danger", "failover", "op", "failover")`,
    ].join("\n"),
  },
  revenue: {
    id: "revenue",
    label: "Q4 Telemetry",
    shortPrompt: "Render Q4 SaaS revenue breakdown with pure SVG charts",
    source: [
      `root = Stack([hdr, stats, charts, tableCard], "col", "md")`,
      `hdr = Row([Heading("Q4 2026 Revenue & Cohort Telemetry", 2), Badge("Live Ledger", "success")], "md", "between")`,
      `stats = StatGroup([s1, s2, s3, s4])`,
      `s1 = Metric("ARR", "$4.82M", "+18.4%", "up")`,
      `s2 = Metric("Net Retention", "124%", "+3.1 pts", "up")`,
      `s3 = Metric("Gross Margin", "82.6%", "+1.2 pts", "up")`,
      `s4 = Metric("Payback", "11.2 mo", "-1.4 mo", "down")`,
      `charts = Grid([bar, donut], 2, "md")`,
      `bar = BarChart("Monthly Recurring Revenue ($K)", ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], [342, 358, 379, 396, 412, 438], "$K")`,
      `donut = DonutChart("Revenue Mix by Segment", ["Enterprise", "Mid-Market", "Self-Serve"], [2140, 1680, 1000], "$K")`,
      `tableCard = Card([ledger, prog], "Enterprise Expansion Pipeline", "ZERO-JS SVG CHARTS")`,
      `ledger = Table([Col("Account", "string"), Col("Plan", "string"), Col("ACV", "number"), Col("Stage", "status")], [["Northstar Logistics", "Enterprise", 184000, "closed"], ["Helios Biotech", "Enterprise", 142000, "negotiating"], ["Brampton Health", "Mid-Market", 68000, "closed"], ["Kestrel Robotics", "Enterprise", 215000, "pilot"]], "Top Expansion Opportunities")`,
      `prog = Progress("Q4 Target Attainment ($4.82M / $5.10M)", 94.5, 100)`,
    ].join("\n"),
  },
  configurator: {
    id: "configurator",
    label: "Plan Configurator",
    shortPrompt: "Build an interactive infrastructure sizing & quote configurator form",
    source: [
      `root = Stack([hdr, formCard, faq], "col", "md")`,
      `hdr = Row([Heading("Edge Compute Plan Configurator", 2), Badge("Zero React", "accent")], "md", "between")`,
      `formCard = Card([cfgForm], "Estimate & Provision", "INTERACTIVE HTMX FORM")`,
      `cfgForm = Form("plan-config", [Grid([regionSel, tierRad], 2, "md"), seats, reqs, Row([sso, hipaa], "md", "start"), deployBtn], "Request Quote")`,
      `regionSel = Select("region", "Primary Region", [SelectItem("us-east", "US East (Virginia)"), SelectItem("eu-west", "EU West (Frankfurt)"), SelectItem("mx-qro", "Mexico (Queretaro)"), SelectItem("ap-sg", "APAC (Singapore)")], "mx-qro")`,
      `tierRad = RadioGroup("tier", "Service Tier", ["Starter", "Growth", "Dedicated"], "Growth")`,
      `seats = Slider("seats", "Developer Seats", 1, 250, 24, 1)`,
      `reqs = Input("monthly_millions", "Requests / month (millions)", "45", "number")`,
      `sso = Switch("sso_enabled", "Enforce SAML / Passkey SSO", true)`,
      `hipaa = Checkbox("audit_export", "Enable immutable SIEM audit export", false)`,
      `deployBtn = Button("Calculate Server Quote", "primary", "quote", "action", "quote")`,
      `faq = Accordion([a1, a2])`,
      `a1 = AccordionItem("Why zero client framework?", "Every control is native HTML5 bound to HTMX hx-post. The browser receives minimal hx-swap-oob patches over SSE.", true)`,
      `a2 = AccordionItem("Does streaming erase my edits?", "No. openui-htmx hashes structural signatures and skips OOB replacement on unchanged interactive controls.", false)`,
    ].join("\n"),
  },
  approval: {
    id: "approval",
    label: "HITL Approval",
    shortPrompt: "Create a human-in-the-loop deployment approval panel with evidence",
    source: [
      `root = Stack([hdr, tabs, decision], "col", "md")`,
      `hdr = Row([Heading("Release Gate · api-gateway v3.14.2", 2), Badge("Awaiting Review", "warning")], "md", "between")`,
      `tabs = Tabs([t1, t2])`,
      `t1 = TabItem("Evidence Summary", [summaryGrid, checks])`,
      `t2 = TabItem("Security Diff", [diffNote, code])`,
      `summaryGrid = Grid([k1, k2, k3], 3, "sm")`,
      `k1 = Metric("Tests Passed", "1,412 / 1,412", "100%", "up")`,
      `k2 = Metric("Critical CVEs", "0", "unchanged", "flat")`,
      `k3 = Metric("Canary Error", "0.01%", "-0.02%", "down")`,
      `checks = List(["SLSA Level 3 provenance verified", "OWASP ASVS 5.0.0 L2 static gate green", "Zero schema-breaking OpenAPI diffs"], false)`,
      `diffNote = Callout("CSP tightened", "Removed fallback script allowance; strict script-src 'self' active on all edge routes.", "info")`,
      `code = CodeBlock("Content-Security-Policy: default-src 'self'; script-src 'self'; frame-ancestors 'none'", "http")`,
      `decision = Card([revForm], "Operator Decision", "EU AI ACT ART. 14", "subtle")`,
      `revForm = Form("release-approval", [TextArea("rationale", "Reviewer Rationale", "Verified canary telemetry and CSP headers.", 2), ButtonGroup([Button("Approve Rollout", "primary", "approve", "decision", "approve"), Button("Hold for Review", "secondary", "hold", "decision", "hold"), Button("Reject & Rollback", "danger", "reject", "decision", "reject")])])`,
    ].join("\n"),
  },
};

export const PRESET_LIST: OpenUiPreset[] = Object.values(OPENUI_PRESETS);
