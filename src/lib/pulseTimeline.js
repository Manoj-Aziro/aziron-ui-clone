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
]);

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
  if (!t.startsWith('{') || !t.endsWith('}')) return null;
  try {
    const o = JSON.parse(t);
    if (o && (o.tool || o.tool_calls || o.toolName)) return o;
    return null;
  } catch {
    return null;
  }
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
    norm.includes('insert_content')
  ) {
    return {
      icon: 'edit',
      tone: 'pri',
      kind: 'edit',
      title: `Edited ${o.path || 'a file'}`,
      detail: '',
      files: o.path ? [o.path] : [],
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
  if (ty === 'session.queued' || lo.includes('queue'))
    return {
      icon: 'hourglass',
      tone: 'muted',
      kind: 'milestone',
      title: 'Queued for a runner',
      detail: '',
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
      detail: e.message || '',
    };
  return {
    icon: 'dot',
    tone: 'muted',
    kind: 'milestone',
    title: title || ty || 'Event',
    detail: e.message || '',
  };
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
    const text = msg.trim();
    if (!text) return null;
    // JSON that isn't a tool call is a usage/protocol/result marker (e.g. {"apiProtocol":...},
    // {"count":0,"results":[]}) — not human-facing prose. Drop it so the timeline stays readable.
    if (text.startsWith('{') && text.endsWith('}')) return null;
    if (text.startsWith('[') && text.endsWith(']')) return null;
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

  return { ...summarizeLifecycle(e), time };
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
]);

function itemsOf(s) {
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
    default:
      return null;
  }
}

// Collapse consecutive same-kind tool runs into grouped steps (count + items), and fold all plan
// updates into a single live Plan node (latest todos) so repetitive tool-calls stop fragmenting the
// timeline. Narrative / milestone / directive / warn / completion steps pass through and break a run.
export function coalesceSteps(steps) {
  const out = [];
  let cur = null; // current open coalescing group
  let planIdx = -1; // index in `out` of the single Plan node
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
        cur.count += 1;
        for (const it of itemsOf(s)) cur.items.push(it);
        cur.title = groupTitle(s.kind, cur.count, cur.items) || cur.title;
        cur.time = s.time;
        cur.detail = cur.items.join('\n'); // expand shows every file/query/command in the run
        continue;
      }
      cur = { ...s, count: 1, items: itemsOf(s) };
      cur.title = groupTitle(s.kind, 1, cur.items) || s.title;
      out.push(cur);
      continue;
    }
    cur = null;
    out.push(s);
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
    flat.push({ ...s, id: e.id, status: e.status });
    if (s.files && s.kind === 'read') s.files.forEach((f) => filesRead.add(f));
    if (s.files && s.kind === 'edit') s.files.forEach((f) => filesEdited.add(f));
    if (s.kind === 'command' && (s.command || s.detail))
      commands.push({ command: s.command || s.detail, time: s.time });
  }
  return {
    steps: coalesceSteps(flat),
    filesRead: [...filesRead],
    filesEdited: [...filesEdited],
    commands,
  };
}
