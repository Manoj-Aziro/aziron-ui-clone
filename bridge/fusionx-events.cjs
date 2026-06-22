// fusionx-events.cjs — map FusionX TaskEvents → the session timeline events the studio renders.
// FusionX emits 4 event names; the content is in payload[0].message {say|ask, text, tool, ...}.
// We translate to the same event_type vocabulary the UI's pulseTimeline already parses
// (agent.reasoning / agent.toolCall / attempt_completion / agent.taskStarted), so a local agent
// run streams identically to a pod run.

// say/ask values that carry a TOOL call → render as "agent.toolCall" with a {tool} payload so the
// timeline labels them Read/Edited/Plan/Ran-a-command (pulseTimeline keys off the tool name).
const TOOL_SAYS = new Set(['tool', 'command', 'command_output', 'browser_action', 'use_mcp_server', 'mcp_server_response']);
// say values that are pure noise in the timeline.
const SKIP_SAYS = new Set(['api_req_started', 'api_req_finished', 'api_req_retried', 'checkpoint_saved', 'user_feedback_diff']);

// Normalize a FusionX tool descriptor to the {tool} shape pulseTimeline categorizes. FusionX tool
// messages carry the tool under message.tool (a JSON string or object) with a `tool` field like
// readFile / editedExistingFile / newFileCreated / searchFiles / executeCommand / updateTodoList.
const TOOL_ALIAS = {
  readfile: 'read_file',
  editedexistingfile: 'apply_diff',
  appliedDiff: 'apply_diff',
  newfilecreated: 'write_to_file',
  searchfiles: 'search_files',
  listfilestoplevel: 'list_files',
  listfilesrecursive: 'list_files',
  executecommand: 'execute_command',
  updatetodolist: 'update_todo_list',
};

function parseTool(message) {
  let t = message && message.tool;
  if (typeof t === 'string') {
    try {
      t = JSON.parse(t);
    } catch {
      return { tool: 'tool', raw: t };
    }
  }
  if (t && typeof t === 'object') {
    const name = String(t.tool || t.name || 'tool').toLowerCase();
    const mapped = TOOL_ALIAS[name] || name;
    const files = [t.path].filter(Boolean);
    return { tool: mapped, todos: t.todos, diff: t.diff || t.content, files };
  }
  // command says: message.text is the command line
  if (message && message.say === 'command') return { tool: 'execute_command', command: message.text };
  return { tool: 'tool' };
}

// mkEvent makes a partial SessionEvent (the bridge fills id/session_id/timestamps).
const ev = (event_type, extra) => ({ event_type, ...extra });

// mapTaskEvent → an array of 0+ partial SessionEvents.
function mapTaskEvent(te) {
  const name = (te && te.eventName) || '';
  if (name === 'taskStarted') return [ev('agent.taskStarted', { title: 'Agent started working', status: 'info' })];
  if (name === 'taskAborted')
    return [ev('attempt_completion', { title: 'Agent stopped', status: 'error', message: firstText(te) || 'Task aborted' })];
  if (name === 'taskCompleted')
    return [ev('agent.taskCompleted', { title: 'Turn complete', status: 'success' })];

  if (name !== 'message') return [];
  const m = firstMessage(te);
  if (!m) return [];
  const say = m.say || '';
  const ask = m.ask || '';
  const text = (m.text || '').trim();

  if (say === 'reasoning') return text ? [ev('agent.reasoning', { message: text })] : [];
  if (say === 'completion_result' || ask === 'completion_result')
    return [ev('attempt_completion', { title: 'Proposed completion', status: 'success', message: text })];
  if (say === 'error') return [ev('attempt_completion', { title: 'Agent error', status: 'error', message: text })];

  if (TOOL_SAYS.has(say) || ask === 'tool' || ask === 'command') {
    const t = parseTool(m);
    const files = (t.files || []).filter(Boolean);
    return [
      ev('agent.toolCall', {
        message: JSON.stringify(t.todos ? { tool: t.tool, todos: t.todos } : { tool: t.tool, command: t.command }),
        metadata: files.length ? { files, files_total: files.length, files_tag: 'file' } : undefined,
      }),
    ];
  }

  // Plain assistant prose (skip raw tool-XML frames).
  if (say === 'text' && text && !isToolXml(text)) return [ev('agent.reasoning', { message: text })];
  if (SKIP_SAYS.has(say)) return [];
  return [];
}

function firstMessage(te) {
  const p = te && te.payload;
  if (Array.isArray(p) && p[0] && p[0].message) return p[0].message;
  if (p && p.message) return p.message;
  return null;
}
function firstText(te) {
  const m = firstMessage(te);
  return m && typeof m.text === 'string' ? m.text.trim() : '';
}
const isToolXml = (t) => /^<\w+>[\s\S]*<\/\w+>$/.test(t.trim()) || /^<(read_file|apply_diff|write_to_file|execute_command|search_files|update_todo_list)/.test(t.trim());

module.exports = { mapTaskEvent };
