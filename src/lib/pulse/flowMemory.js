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
