// Parse the shared, append-only flow-memory doc (.pulse/flow-memory.md) into the LATEST section per
// role, mirroring the backend extractLastSection (flow_orchestrator.go). After a qa_fail→coder or
// reviewer→coder loop the doc holds several sections under the same heading; the most recent one is
// authoritative, so we anchor on the LAST match. Used for the per-stage handoff rows and the
// RCA-evidence panel ("from rca stage").

const ROLE_HEADINGS = {
  architect: '## Architect',
  rca: '## RCA',
  coder: '## Coder',
  qa: '## QA',
  reviewer: '## Reviewer',
  // Canvas multi-agent flow modes (PULSE_CANVAS_GO_FLOW_ENABLED): keyed by FusionX mode so the flow
  // timeline's per-stage handoff row (memory[stage.mode]) resolves the section this stage appended.
  // The canvas designer's section names differ from the fix-flow role names (the orchestrator writes
  // "## Data — Catalog"/"## Data — Contract"/"## Design — Plan"); anchor on the heading PREFIX so a
  // loopback repeat ("## Data — …") still resolves to the latest matching section.
  canvas_intent: '## Intent',
  canvas_datasource: '## Data — Catalog',
  canvas_data: '## Data — Contract',
  canvas_design: '## Design',
  // UT fix flow stages (dispatched from a test run's "Fix failing tests" / "Raise coverage"):
  // BOTH run as FusionX mode 'qa', so these are keyed by NODE id, not mode — the stage card
  // resolves memory[node_id] first, then memory[mode]. Prefix-anchored like the canvas headings
  // so the runner's fuller titles ('## QA Automation - Coverage Triage', '## QA - Coverage
  // Verification (PASS/FAIL)') still resolve to the latest matching section.
  qa_automation: '## QA Automation',
  coverage_verify: '## QA - Coverage Verification',
};

// Return the body of the LAST markdown section whose heading line starts with `heading`, up to the
// next "## " sibling heading or EOF (heading line itself dropped).
export function extractLastSection(doc = '', heading) {
  const lines = String(doc).split('\n');
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].trim().startsWith(heading)) start = i;
  }
  if (start < 0) return '';
  const out = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (lines[i].trim().startsWith('## ')) break;
    out.push(lines[i]);
  }
  return out.join('\n').trim();
}

// parseFlowMemory → { architect, rca, coder, qa, reviewer } latest-section bodies (may be '').
export function parseFlowMemory(doc = '') {
  const out = {};
  for (const [key, heading] of Object.entries(ROLE_HEADINGS)) {
    out[key] = extractLastSection(doc, heading);
  }
  return out;
}

// A one-line summary of a section (first non-empty line), for collapsed stage rows / handoffs.
export function sectionHeadline(body = '', max = 120) {
  const line = String(body)
    .split('\n')
    .map((l) => l.replace(/^[-*\d.\s]+/, '').trim())
    .find((l) => l.length > 0);
  if (!line) return '';
  return line.length > max ? `${line.slice(0, max)}…` : line;
}
