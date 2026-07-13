// Turns the raw session event feed (SSE-fed agent.* + lifecycle events) into a readable PIPELINE
// of steps — a title, an optional detail/long-text, a timestamp and a tone/icon hint — instead of
// dumping raw agent tool-call JSON (that was a debugging view). Pure data (no JSX) so it can be
// reused by the timeline, the Context-used panel (files read) and the RCA-evidence panel (commands
// run) without duplicating the parsing.

// Event types that are pure noise for a human-facing timeline.
const NOISE_TYPES = new Set([
  'agent.taskTokenUsageUpdated',
  'agent.taskFocused',
  'agent.taskCreated',
  'agent.taskAskResponded',
  // The structured clarification signal is consumed by ChatSlice (for the answer box) from the raw
  // event metadata; the question itself already renders from the agent's ask frame, so suppress the
  // duplicate timeline card here.
  'agent.clarificationRequested',
]);

// Merge a freshly-fetched/streamed event batch into events already held, keyed by id, re-sorted
// chronologically. The SSE stream and REST poll each return only a recent WINDOW; replacing state
// with that window dropped a chatty session's earliest steps (plan + first searches). Union-by-id is
// monotonic (session_events are append-only with stable ids) so we only ever grow the set. Shared by
// the session timeline and the flow-run per-stage timeline.
export function mergeTimelineEvents(prev = [], incoming = []) {
  if (!incoming.length) return prev;
  if (!prev.length) return incoming;
  const byId = new Map();
  const keyOf = (e, i) =>
    e?.id || `${e?.occurred_at || e?.created_at || ''}:${e?.event_type || ''}:${i}`;
  prev.forEach((e, i) => byId.set(keyOf(e, `p${i}`), e));
  incoming.forEach((e, i) => byId.set(keyOf(e, `i${i}`), e));
  return [...byId.values()].sort((a, b) => {
    const ta = new Date(a?.occurred_at || a?.created_at || 0).getTime();
    const tb = new Date(b?.occurred_at || b?.created_at || 0).getTime();
    return ta - tb;
  });
}

// partitionEventsByStageNode splits ONE session's time-ordered events into per-stage slices keyed by
// node_id. In Canvas one-runner mode every stage of a run streams on the SAME session, so a stage card
// that naively renders the whole session's events shows every stage's activity (e.g. the Layout & UX
// directive appearing under the Datasource card). The in-pod runner emits an `agent.flowStage` event
// carrying the next stage's node_id (in metadata.node_id, or recoverable as "▸ <node_id>" in the
// message) at each stage boundary; we use those as cut points and assign every event up to the next
// boundary to the current stage. Events before the first boundary belong to the entry stage
// (entryNodeId). Returns { [nodeId]: Event[] }. Legacy per-stage-session runs have one node per session
// → a single bucket, so callers can fall back to the full list when a node has no slice.
export function partitionEventsByStageNode(events = [], entryNodeId = '') {
  const out = {};
  if (!events.length) return out;
  let current = entryNodeId || '';
  const push = (node, e) => {
    if (!node) return;
    (out[node] || (out[node] = [])).push(e);
  };
  for (const e of events) {
    const boundary = stageBoundaryNodeId(e);
    if (boundary) {
      current = boundary;
      push(current, e); // the boundary marker itself belongs to the stage it opens
      continue;
    }
    push(current, e);
  }
  return out;
}

// stageBoundaryNodeId returns the node_id a flowStage event opens, or '' if the event is not a
// stage-boundary marker. Prefers metadata.node_id (the runner stamps it on b44+; the backend backfills
// it on ingestion for b43), then recovers it from the "▸ <node_id>" message form.
export function stageBoundaryNodeId(e) {
  if (!e || e.event_type !== 'agent.flowStage') return '';
  const md = e.metadata;
  if (md && typeof md.node_id === 'string' && md.node_id.trim()) return md.node_id.trim();
  const msg = (e.message || '').trim();
  if (msg.startsWith('▸ ')) {
    const node = msg.slice(2).trim();
    // Only a directive marker (single node token) is a boundary — not "Reviewer: changes needed…".
    if (node && /^[a-z0-9_]+$/i.test(node)) return node;
  }
  return '';
}

export function eventTimeLabel(e) {
  const raw = e?.occurred_at || e?.created_at;
  if (!raw) return '';
  try {
    return new Date(raw).toLocaleTimeString();
  } catch {
    return '';
  }
}

export function parseToolPayload(message) {
  const t = (message || '').trim();
  if (!t.startsWith('{')) return null;
  try {
    const o = JSON.parse(t);
    if (o && (o.tool || o.tool_calls || o.toolName)) return o;
    return null;
  } catch {
    // Oversized/capped payloads arrive truncated and fail JSON.parse — without this they used to
    // fall through as a "thought" and dump a raw-JSON wall into the reasoning group. Salvage the
    // tool name so the step still renders as a card (raw-payload body).
    const m = t.match(/^\{\s*"tool"\s*:\s*"([\w.-]+)"/);
    if (m) return { tool: m[1], _raw: t, _unparsed: true };
    // MCP calls arrive as {"type":"use_mcp_tool",…,"toolName":"X"} — salvage the name the same way so
    // a truncated MCP CALL still renders as a titled card instead of a bare "Raw payload" blob.
    const mcp = t.match(/"toolName"\s*:\s*"([\w.-]+)"/);
    if (mcp) return { toolName: mcp[1], _raw: t, _unparsed: true };
    return null;
  }
}

// FusionX's apply_diff tool emits a SEARCH/REPLACE block, not a unified diff:
//   <<<<<<< SEARCH \n :start_line:N \n ------- \n <old> \n ======= \n <new> \n >>>>>>> REPLACE
// The diff card expects a unified diff (+/− rows + @@ header), so convert each block: trim the
// common leading/trailing context (rendered as ' ' rows) and emit the changed middle as −old/+new.
// Non-SEARCH/REPLACE input (already unified, or a plain write) is returned unchanged.
export function searchReplaceToUnified(raw = '') {
  const text = String(raw || '');
  if (!text.includes('<<<<<<< SEARCH')) return text;
  const blockRe =
    /<<<<<<< SEARCH\s*\n(?::start_line:(\d+)\s*\n)?-------\s*\n([\s\S]*?)\n?=======\s*\n([\s\S]*?)\n?>>>>>>> REPLACE/g;
  const out = [];
  let m;
  while ((m = blockRe.exec(text)) !== null) {
    const start = m[1] ? parseInt(m[1], 10) : null;
    const oldL = m[2].split('\n');
    const newL = m[3].split('\n');
    let pre = 0;
    while (pre < oldL.length && pre < newL.length && oldL[pre] === newL[pre]) pre += 1;
    let suf = 0;
    while (
      suf < oldL.length - pre &&
      suf < newL.length - pre &&
      oldL[oldL.length - 1 - suf] === newL[newL.length - 1 - suf]
    )
      suf += 1;
    out.push(`@@ -${start ?? ''} +${start ?? ''} @@`);
    for (const l of oldL.slice(0, pre)) out.push(` ${l}`);
    for (const l of oldL.slice(pre, oldL.length - suf)) out.push(`-${l}`);
    for (const l of newL.slice(pre, newL.length - suf)) out.push(`+${l}`);
    for (const l of oldL.slice(oldL.length - suf)) out.push(` ${l}`);
  }
  return out.length ? out.join('\n') : text;
}

// +N −N from a unified diff body (hunk headers excluded) for the edit card's header stats.
export function diffStats(diff = '') {
  let adds = 0;
  let dels = 0;
  for (const ln of String(diff).split('\n')) {
    if (ln.startsWith('+') && !ln.startsWith('+++')) adds += 1;
    else if (ln.startsWith('-') && !ln.startsWith('---')) dels += 1;
  }
  return { adds, dels };
}

// Normalize an update_todo_list payload (array of {content,status} OR a markdown checklist string)
// into [{content,status}] for the Plan node. status: completed | in_progress | pending.
function parseTodos(raw) {
  if (Array.isArray(raw)) {
    return raw
      .map((t) =>
        typeof t === 'string'
          ? { content: t, status: 'pending' }
          : {
              content: t.content || t.text || t.title || '',
              status: t.status || (t.completed ? 'completed' : 'pending'),
            }
      )
      .filter((t) => t.content);
  }
  if (typeof raw === 'string') {
    return raw
      .split('\n')
      .map((ln) => {
        const m = ln.match(/^\s*[-*]\s*\[([ xX~/-])\]\s*(.+)$/);
        if (!m) return null;
        const c = m[1].toLowerCase();
        const status = c === 'x' ? 'completed' : c === ' ' ? 'pending' : 'in_progress';
        return { content: m[2].trim(), status };
      })
      .filter(Boolean);
  }
  return [];
}

// Map a parsed tool payload to a readable step. `icon` is a string key resolved to a lucide icon by
// the renderer (keeps this module JSX-free).
function summarizeTool(o) {
  // Truncated payload — the tool name was salvaged but the body is unparseable. Render as a
  // raw-payload card (the UI shows a JSON-viewer disclosure), never as prose.
  if (o._unparsed) {
    // A salvaged MCP call renders as a clean "Used X" card; a salvaged builtin tool keeps the raw body.
    if (o.toolName && !o.tool) {
      return { icon: 'boxes', tone: 'ok', kind: 'mcp', title: `Used ${o.toolName}`, detail: '' };
    }
    return {
      icon: 'wrench',
      tone: 'muted',
      kind: 'raw',
      title: `${o.tool || o.toolName || 'tool'} · raw payload`,
      detail: '',
      raw: o._raw,
    };
  }
  const tool = o.tool || (o.tool_calls ? 'tool_calls' : o.toolName ? 'useMcpTool' : '');
  const norm = String(tool).toLowerCase();
  const files = Array.isArray(o.batchFiles) ? o.batchFiles.map((f) => f.path).filter(Boolean) : [];

  if (norm.includes('readfile') || norm === 'read_file') {
    if (files.length > 1)
      return {
        icon: 'fileSearch',
        tone: 'ok',
        kind: 'read',
        title: `Read ${files.length} files`,
        detail: files.join('\n'),
        files,
      };
    const one = files[0] || o.path || 'a file';
    return {
      icon: 'fileSearch',
      tone: 'ok',
      kind: 'read',
      title: `Read ${one}`,
      detail: '',
      files: files.length ? files : [one],
    };
  }
  if (
    norm.includes('applieddiff') ||
    norm.includes('apply_diff') ||
    norm.includes('editedexisting') ||
    norm.includes('writetofile') ||
    norm.includes('write_to_file') ||
    norm.includes('search_and_replace') ||
    norm.includes('searchandreplace') || // relay sends camelCase variants too
    norm.includes('insert_content') ||
    norm.includes('insertcontent')
  ) {
    const rawDiff =
      typeof o.diff === 'string' ? o.diff : typeof o.content === 'string' ? o.content : '';
    // apply_diff payloads arrive as SEARCH/REPLACE blocks — normalize to a unified diff so the
    // card renders +/− rows (matching the prototype's "A · Diff card") instead of raw markers.
    const diff = searchReplaceToUnified(rawDiff);
    return {
      icon: 'edit',
      tone: 'pri',
      kind: 'edit',
      title: `Edited ${o.path || 'a file'}`,
      detail: '',
      files: o.path ? [o.path] : [],
      // Per-file edit payloads drive the diff card (path + unified diff + ± stats).
      edits: [{ path: o.path || '', tool: String(tool), diff, ...diffStats(diff) }],
    };
  }
  if (norm.includes('newfilecreated') || norm.includes('new_file')) {
    return {
      icon: 'filePlus',
      tone: 'pri',
      kind: 'edit',
      title: `Created ${o.path || 'a file'}`,
      detail: '',
      files: o.path ? [o.path] : [],
    };
  }
  if (norm.includes('executecommand') || norm === 'execute_command' || norm.includes('command')) {
    return {
      icon: 'terminal',
      tone: 'ok',
      kind: 'command',
      title: 'Ran a command',
      detail: o.command || o.commandOutput || '',
      command: o.command || '',
    };
  }
  if (
    norm.includes('codebasesearch') ||
    norm.includes('searchfiles') ||
    norm === 'search_files' ||
    norm.includes('search')
  ) {
    return {
      icon: 'search',
      tone: 'ok',
      kind: 'search',
      title: 'Searched the codebase',
      detail: o.query || o.regex || o.path || '',
    };
  }
  if (norm.includes('listfiles') || norm === 'list_files') {
    return {
      icon: 'folderTree',
      tone: 'ok',
      kind: 'list',
      title: `Listed ${o.path || 'directory'}`,
      detail: '',
    };
  }
  if (norm.includes('updatetodolist') || norm === 'update_todo_list' || norm.includes('todo')) {
    return {
      icon: 'listChecks',
      tone: 'pri',
      kind: 'plan',
      title: 'Plan',
      detail: typeof (o.content || o.text) === 'string' ? o.content || o.text : '',
      todos: parseTodos(o.todos || o.todoList || o.content || o.text),
    };
  }
  if (norm.includes('mcp') || o.toolName || norm === 'tool_calls') {
    const name =
      o.toolName ||
      o.serverName ||
      (Array.isArray(o.tool_calls) && o.tool_calls[0]?.name) ||
      'tool';
    let detail = '';
    const a = o.arguments;
    if (a && typeof a === 'object') {
      detail = a.query || a.symbol_name || a.keyword || a.path || a.name || JSON.stringify(a);
    } else if (typeof a === 'string') {
      detail = a;
    }
    return { icon: 'boxes', tone: 'ok', kind: 'mcp', title: `Used ${name}`, detail };
  }
  if (norm.includes('attempt_completion') || norm.includes('completion')) {
    return {
      icon: 'flag',
      tone: 'ok',
      kind: 'completion',
      title: 'Proposed completion',
      detail: o.result || o.text || '',
    };
  }
  if (norm.includes('switchmode') || norm.includes('newtask')) {
    return {
      icon: 'wrench',
      tone: 'muted',
      kind: 'tool',
      title: tool,
      detail: o.mode || o.message || '',
    };
  }
  return { icon: 'wrench', tone: 'ok', kind: 'tool', title: String(tool || 'Tool'), detail: '' };
}

// Lifecycle (non-agent.* or agent task lifecycle) → milestone step.
function summarizeLifecycle(e) {
  const ty = e.event_type || '';
  const title = e.title || '';
  const lo = title.toLowerCase();
  const status = e.status;
  const warn =
    status === 'error' ||
    status === 'failed' ||
    lo.includes('requeue') ||
    lo.includes('went down') ||
    lo.includes('timeout') ||
    lo.includes('lost') ||
    lo.includes('dropped');

  if (warn)
    return {
      icon: 'warn',
      tone: 'warn',
      kind: 'warn',
      title: title || 'Runner interruption',
      detail: e.message || '',
    };
  if (ty === 'session.created' || lo.includes('created'))
    return {
      icon: 'flag',
      tone: 'ok',
      kind: 'milestone',
      title: 'Session created',
      detail: e.message || '',
    };
  // "Queued for a runner" ONLY for actual warm-pool queueing (fix/flow stages).
  // In-process work also emits queue-ish events (e.g. RCA's "Queued native RCA
  // evidence gathering") — relabeling those as runner-queueing made healthy runs
  // look like the runner pool was stuck.
  if (ty === 'session.queued' || (lo.includes('queue') && lo.includes('runner')))
    return {
      icon: 'hourglass',
      tone: 'muted',
      kind: 'milestone',
      title: 'Queued for a runner',
      detail: '',
    };
  if (lo.includes('queue'))
    return {
      icon: 'hourglass',
      tone: 'muted',
      kind: 'milestone',
      title: title || 'Queued',
      detail: e.message || '',
    };
  if (ty.includes('claimed') || lo.includes('claim'))
    return {
      icon: 'cpu',
      tone: 'pri',
      kind: 'milestone',
      title: 'Runner claimed the job',
      detail: e.message || '',
    };
  if (ty === 'agent.taskStarted' || lo.includes('started'))
    return {
      icon: 'play',
      tone: 'pri',
      kind: 'milestone',
      title: 'Agent started working',
      detail: '',
    };
  if (
    ty.includes('Completed') ||
    ty.includes('completed') ||
    lo.includes('completed') ||
    lo.includes('pull request') ||
    lo.includes('opened pr')
  )
    return {
      icon: 'check',
      tone: 'ok',
      kind: 'milestone',
      title: title || 'Agent completed',
      detail: e.message || '',
    };
  if (lo.includes('directive') || ty.includes('directive'))
    return {
      icon: 'scroll',
      tone: 'muted',
      kind: 'directive',
      title: title || 'Task directive',
      detail: stripFlowPreamble(e.message || ''),
    };
  return {
    icon: 'dot',
    tone: 'muted',
    kind: 'milestone',
    title: title || ty || 'Event',
    detail: e.message || '',
  };
}

// Flow stages get a SHARED FLOW MEMORY protocol paragraph prepended to their task by the runner
// (runner.js buildTaskText). It's identical plumbing on every stage — strip it so the timeline
// shows only the actual task. A message that was ONLY the preamble strips to ''.
export function stripFlowPreamble(text) {
  const s = String(text ?? '');
  if (!s.trimStart().startsWith('SHARED FLOW MEMORY:')) return s;
  return s
    .trim()
    .split(/\n\s*\n/)
    .slice(1)
    .join('\n\n')
    .trim();
}

// summarizeEvent → a step object {icon,tone,kind,title,detail,time,files?,command?} or null (noise).
export function summarizeEvent(e) {
  if (!e) return null;
  const ty = e.event_type || '';
  if (NOISE_TYPES.has(ty)) return null;

  const time = eventTimeLabel(e);

  if (/^agent\./.test(ty)) {
    const msg = e.message || '';
    const tool = parseToolPayload(msg);
    if (tool) return { ...summarizeTool(tool), time, raw: msg };
    // Prose assistant turn. The first one is the long task directive; the rest are reasoning.
    let text = msg.trim();
    if (!text) return null;
    // JSON that isn't a tool call: extract the human-facing text field when one exists (task /
    // ask / result payloads), drop pure usage/protocol markers, and surface anything unparseable
    // as a raw-payload card — NEVER as a prose wall of JSON.
    if (text.startsWith('{')) {
      try {
        const obj = JSON.parse(text);
        const field = ['message', 'task', 'question', 'text', 'result', 'content'].find(
          (k) => typeof obj?.[k] === 'string' && obj[k].trim()
        );
        if (field) {
          const tag = field === 'question' ? 'ASK' : field === 'result' ? 'RESULT' : 'TASK';
          return {
            icon: 'sparkles',
            tone: 'pri',
            kind: 'thought',
            title: 'Agent reasoning',
            detail: `**${tag}** — ${obj[field].trim()}`,
            time,
          };
        }
        return null; // usage/protocol marker ({"tokensIn":…}, {"apiProtocol":…}, {"count":0,…})
      } catch {
        // Unparseable JSON here is a non-tool blob: a TRUNCATED tool RESULT ({"count":10,"results":…},
        // {"symbol":{…}}) or protocol junk — NOT an action. (Truncated tool/MCP CALLS were already
        // salvaged into a titled card by parseToolPayload.) These rendered as a titleless "{" / "Raw
        // payload" step that's pure noise next to the tool-call step they pair with, so drop them from
        // the pipeline — the Raw view still keeps every event verbatim.
        return null;
      }
    }
    if (text.startsWith('[') && text.endsWith(']')) return null;
    text = stripFlowPreamble(text);
    if (!text) return null;
    // Relay noise that arrives as "reasoning" but isn't: bare commit/blob hashes (tool-result
    // echoes) and shell-integration markers. Drop them — the Raw view keeps every event.
    if (/^`?[0-9a-f]{7,64}`?$/i.test(text)) return null;
    if (/^`?<no shell integration>`?$/i.test(text)) return null;
    const isDirective = /work only in the repository|tool call format|attempt_completion/i.test(
      text
    );
    return {
      icon: isDirective ? 'scroll' : 'sparkles',
      tone: isDirective ? 'muted' : 'pri',
      kind: isDirective ? 'directive' : 'thought',
      title: isDirective ? 'Task directive' : 'Agent reasoning',
      detail: text,
      time,
    };
  }

  return { ...summarizeLifecycle(e), ...lifecycleExtras(e), time };
}

// Structured payload the backend attaches to lifecycle events (eventMeta in
// session_runner.go): "files" ([]string or [{path, meta}]) renders as a file-row
// list, "details" ([]string "label: value" lines) as a small key/value table —
// instead of the bare count message. Unknown/absent metadata is a no-op.
function lifecycleExtras(e) {
  const md = e?.metadata;
  if (!md || typeof md !== 'object') return {};
  const extras = {};
  if (Array.isArray(md.files) && md.files.length) {
    extras.metaFiles = md.files
      .map((f) =>
        typeof f === 'string'
          ? { path: f }
          : f && typeof f.path === 'string'
            ? { path: f.path, meta: typeof f.meta === 'string' ? f.meta : undefined }
            : null
      )
      .filter(Boolean);
    extras.metaFilesTotal = Number(md.files_total) || extras.metaFiles.length;
    if (typeof md.files_tag === 'string') extras.metaFilesTag = md.files_tag;
  }
  if (Array.isArray(md.details) && md.details.length) {
    extras.metaDetails = md.details.filter((d) => typeof d === 'string' && d.trim());
  }
  return extras;
}

// Kinds whose consecutive runs collapse into ONE grouped step (count + items) so the timeline shows
// "Read 31 files" / "Searched the codebase · 40 queries" instead of dozens of fragmented cards.
const COALESCE_KINDS = new Set([
  'read',
  'search',
  'edit',
  'command',
  'list',
  'mcp',
  'thought',
  'directive',
  'raw', // dedupes relay re-emits of the same unparseable frame (keyed by full payload text)
]);

function itemsOf(s) {
  if (s.kind === 'raw') return [s.raw || s.title || ''];
  // Thoughts/directives render as prose paragraphs (quote-bar rows), so keep the WHOLE text —
  // first-line truncation was a bullet-era artifact.
  if (s.kind === 'thought' || s.kind === 'directive')
    return s.detail ? [String(s.detail).trim()] : [];
  if (Array.isArray(s.files) && s.files.length) return s.files.filter(Boolean);
  if (s.command) return [s.command];
  if (s.detail) return [String(s.detail).split('\n')[0]];
  return s.title ? [s.title] : [];
}

function groupTitle(kind, count, items) {
  switch (kind) {
    case 'read':
      return count === 1 ? (items[0] ? `Read ${items[0]}` : 'Read a file') : `Read ${count} files`;
    case 'search':
      return count === 1 ? 'Searched the codebase' : `Searched the codebase · ${count} queries`;
    case 'edit':
      return count === 1
        ? items[0]
          ? `Edited ${items[0]}`
          : 'Edited a file'
        : `Edited ${count} files`;
    case 'command':
      return count === 1 ? 'Ran a command' : `Ran ${count} commands`;
    case 'list':
      return count === 1 ? 'Listed a directory' : `Listed ${count} directories`;
    case 'mcp':
      return count === 1 ? items[0] || 'Used a tool' : `Used tools · ${count} calls`;
    case 'thought':
      return count === 1 ? 'Agent reasoning' : `Agent reasoning · ${count} thoughts`;
    case 'directive':
      return count === 1 ? 'Task directive' : `Task directives · ${count}`;
    case 'raw':
      return count === 1 ? null : `Raw payloads · ${count}`;
    default:
      return null;
  }
}

// Collapse consecutive same-kind tool runs into grouped steps (count + items), and fold all plan
// updates into a single live Plan node (latest todos) so repetitive tool-calls stop fragmenting the
// timeline. Narrative / milestone / directive / warn / completion steps pass through and break a run.
//
// DEDUPE within a run: the FusionX event relay re-emits the SAME non-partial frame many times (one
// reasoning line was seen 279× in a single stage), so a coalesced group would otherwise repeat the
// identical thought/file/command dozens of times. We keep only the first occurrence of each distinct
// item per group, and the "· N thoughts/files" count reflects DISTINCT items (so a 279-copy spam
// shows once, not 279 times). The raw view still shows every event.
export function coalesceSteps(steps) {
  const out = [];
  let cur = null; // current open coalescing group
  let planIdx = -1; // index in `out` of the single Plan node
  const pushUnique = (group, items, time) => {
    for (const it of items) {
      if (group._seen.has(it)) continue;
      group._seen.add(it);
      group.items.push(it);
      // Thought/directive groups keep each fresh item's OWN timestamp so the UI can show the
      // thinking cadence per row (the group's `time` is only the last event's).
      if (group.kind === 'thought' || group.kind === 'directive') {
        group.thoughts = group.thoughts || [];
        group.thoughts.push({ text: it, time: time || '' });
      }
    }
  };
  // Carry per-file edit payloads (path + diff + ± stats) into the group, deduping relay re-emits
  // of the identical edit frame by (path, diff length).
  const mergeEdits = (group, s) => {
    if (!Array.isArray(s.edits) || !s.edits.length) return;
    for (const e of s.edits) {
      const key = `edit:${e.path}:${(e.diff || '').length}`;
      if (group._seen.has(key)) continue;
      group._seen.add(key);
      group.edits = group.edits || [];
      group.edits.push(e);
    }
  };
  for (const s of steps) {
    if (s.kind === 'plan') {
      if (planIdx >= 0) {
        out[planIdx] = {
          ...out[planIdx],
          detail: s.detail,
          todos: s.todos && s.todos.length ? s.todos : out[planIdx].todos,
          time: s.time,
          count: (out[planIdx].count || 1) + 1,
        };
      } else {
        planIdx = out.length;
        out.push({ ...s, count: 1 });
      }
      cur = null;
      continue;
    }
    if (COALESCE_KINDS.has(s.kind)) {
      if (cur && cur.kind === s.kind) {
        pushUnique(cur, itemsOf(s), s.time);
        mergeEdits(cur, s);
        cur.count = cur.items.length;
        cur.title = groupTitle(s.kind, cur.count, cur.items) || cur.title;
        cur.time = s.time;
        // expand shows each DISTINCT file/query/command/thought (raw bodies render from .raw, and
        // putting payload text into detail would feed it to the markdown renderer)
        if (s.kind !== 'raw') cur.detail = cur.items.join('\n');
        continue;
      }
      cur = { ...s, count: 0, items: [], edits: undefined, _seen: new Set() };
      pushUnique(cur, itemsOf(s), s.time);
      mergeEdits(cur, s);
      cur.count = cur.items.length || 1;
      cur.title = groupTitle(s.kind, cur.count, cur.items) || s.title;
      out.push(cur);
      continue;
    }
    cur = null;
    out.push(s);
  }
  // Strip the internal dedupe Set so callers see clean step objects.
  for (const o of out) delete o._seen;
  return out;
}

// Kinds coalesceSteps already groups (plus the folded Plan node) — their repeats are handled
// there; groupRepeatedSteps must not touch them.
const REPEAT_EXEMPT_KINDS = new Set([...COALESCE_KINDS, 'plan']);

// A step is repeat-groupable when coalesceSteps passed it through untouched (milestone, warn,
// completion, generic tool) and it has a title to key on.
function repeatKeyOf(s) {
  if (!s || REPEAT_EXEMPT_KINDS.has(s.kind) || !s.title) return '';
  // kind is part of the key so e.g. a warn (status=error) never folds into a milestone that
  // happens to share the same event type + title.
  return `${s.kind}|${s.eventType || ''}|${s.title}`;
}

// Generic flood guard for the pass-through steps: collapse CONSECUTIVE steps with the same
// event type + title into ONE step carrying repeatCount (drives the ×N badge) and
// occurrences[{time,text,status}] (the expandable per-occurrence rows). The server dedupes
// emitters it knows about (e.g. feedback-hub suppression → one event per recall pass), but the
// timeline must stay readable when ANY event type bursts. Runs AFTER coalesceSteps so the two
// groupings stay independent; the Raw view still shows every event verbatim.
export function groupRepeatedSteps(steps = []) {
  const out = [];
  let cur = null; // open repeat group (a clone — never mutate caller-owned steps)
  let curKey = '';
  for (const s of steps) {
    const key = repeatKeyOf(s);
    if (cur && key && key === curKey) {
      cur.repeatCount += 1;
      cur.occurrences.push({ time: s.time || '', text: s.detail || '', status: s.status });
      // The collapsed row reflects the LATEST occurrence, matching the tool-run groups.
      cur.time = s.time || cur.time;
      if (s.status != null) cur.status = s.status;
      continue;
    }
    if (key) {
      cur = {
        ...s,
        repeatCount: 1,
        occurrences: [{ time: s.time || '', text: s.detail || '', status: s.status }],
      };
      curKey = key;
      out.push(cur);
    } else {
      cur = null;
      curKey = '';
      out.push(s);
    }
  }
  // Singles stay plain steps — only real groups carry the repeat fields.
  for (const o of out) {
    if (o.repeatCount === 1) {
      delete o.repeatCount;
      delete o.occurrences;
    }
  }
  return out;
}

// Build the pipeline (filtered, summarized, coalesced) + derived panels (context files, commands).
// Panels are computed from the FLAT steps (accurate counts); the timeline uses the coalesced steps.
export function buildPipeline(events = []) {
  const flat = [];
  const filesRead = new Set();
  const filesEdited = new Set();
  const commands = [];
  for (const e of events) {
    const s = summarizeEvent(e);
    if (!s) continue;
    // eventType rides along so groupRepeatedSteps can key repeats on the RAW event type +
    // rendered title (summarizeLifecycle may rewrite titles, and distinct event types must
    // never fold together just because their titles collide).
    flat.push({ ...s, id: e.id, status: e.status, eventType: e.event_type });
    if (s.files && s.kind === 'read') s.files.forEach((f) => filesRead.add(f));
    if (s.files && s.kind === 'edit') s.files.forEach((f) => filesEdited.add(f));
    if (s.kind === 'command' && (s.command || s.detail))
      commands.push({ command: s.command || s.detail, time: s.time });
  }
  return {
    steps: groupRepeatedSteps(coalesceSteps(flat)),
    filesRead: [...filesRead],
    filesEdited: [...filesEdited],
    commands,
  };
}
