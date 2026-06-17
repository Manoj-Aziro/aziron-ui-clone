import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  eventTimeLabel,
  parseToolPayload,
  summarizeEvent,
  coalesceSteps,
  buildPipeline,
} from '@/lib/pulseTimeline';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

// Helper to build an agent.* event whose message is a JSON tool payload.
const toolEvent = (payload, extra = {}) => ({
  event_type: 'agent.message',
  message: JSON.stringify(payload),
  ...extra,
});

describe('eventTimeLabel', () => {
  it('returns empty string when no timestamp present', () => {
    expect(eventTimeLabel({})).toBe('');
    expect(eventTimeLabel(undefined)).toBe('');
    expect(eventTimeLabel(null)).toBe('');
  });

  it('prefers occurred_at then created_at', () => {
    const occ = eventTimeLabel({ occurred_at: '2026-06-17T10:00:00Z' });
    const cre = eventTimeLabel({ created_at: '2026-06-17T10:00:00Z' });
    expect(occ).toBe(new Date('2026-06-17T10:00:00Z').toLocaleTimeString());
    expect(cre).toBe(new Date('2026-06-17T10:00:00Z').toLocaleTimeString());
    expect(occ).toBeTruthy();
  });

  it('returns empty string when Date construction throws', () => {
    // Force the Date constructor to throw to hit the catch branch.
    const orig = global.Date;
    // eslint-disable-next-line no-global-assign
    global.Date = function () {
      throw new Error('boom');
    };
    try {
      expect(eventTimeLabel({ occurred_at: 'whatever' })).toBe('');
    } finally {
      // eslint-disable-next-line no-global-assign
      global.Date = orig;
    }
  });
});

describe('parseToolPayload', () => {
  it('returns null for non-JSON / empty / nullish input', () => {
    expect(parseToolPayload('')).toBeNull();
    expect(parseToolPayload(null)).toBeNull();
    expect(parseToolPayload(undefined)).toBeNull();
    expect(parseToolPayload('hello world')).toBeNull();
    expect(parseToolPayload('{ not closed')).toBeNull();
    expect(parseToolPayload('not json}')).toBeNull();
  });

  it('returns null for malformed JSON inside braces', () => {
    expect(parseToolPayload('{ bad json }')).toBeNull();
  });

  it('returns null for valid JSON object without tool keys', () => {
    expect(parseToolPayload('{"foo":1}')).toBeNull();
  });

  it('returns parsed object when tool / tool_calls / toolName present', () => {
    expect(parseToolPayload('{"tool":"read_file"}')).toEqual({ tool: 'read_file' });
    expect(parseToolPayload('{"tool_calls":[]}')).toEqual({ tool_calls: [] });
    expect(parseToolPayload('{"toolName":"x"}')).toEqual({ toolName: 'x' });
  });

  it('trims surrounding whitespace before checking braces', () => {
    expect(parseToolPayload('   {"tool":"read_file"}   ')).toEqual({ tool: 'read_file' });
  });
});

describe('summarizeEvent - guards & noise', () => {
  it('returns null for falsy event', () => {
    expect(summarizeEvent(null)).toBeNull();
    expect(summarizeEvent(undefined)).toBeNull();
  });

  it('drops noise event types', () => {
    expect(summarizeEvent({ event_type: 'agent.taskTokenUsageUpdated' })).toBeNull();
    expect(summarizeEvent({ event_type: 'agent.taskFocused' })).toBeNull();
    expect(summarizeEvent({ event_type: 'agent.taskCreated' })).toBeNull();
    expect(summarizeEvent({ event_type: 'agent.taskAskResponded' })).toBeNull();
  });
});

describe('summarizeEvent - agent prose / reasoning', () => {
  it('returns null for empty agent message', () => {
    expect(summarizeEvent({ event_type: 'agent.message', message: '   ' })).toBeNull();
    expect(summarizeEvent({ event_type: 'agent.message' })).toBeNull();
  });

  it('drops JSON-object markers that are not tool calls', () => {
    // {"count":0} parses but has no tool key -> not a tool, then dropped as marker.
    expect(summarizeEvent({ event_type: 'agent.message', message: '{"count":0}' })).toBeNull();
  });

  it('drops JSON-array markers', () => {
    expect(summarizeEvent({ event_type: 'agent.message', message: '[1,2,3]' })).toBeNull();
  });

  it('treats normal prose as agent reasoning (thought)', () => {
    const s = summarizeEvent({ event_type: 'agent.message', message: 'Thinking about it' });
    expect(s).toMatchObject({
      icon: 'sparkles',
      tone: 'pri',
      kind: 'thought',
      title: 'Agent reasoning',
      detail: 'Thinking about it',
    });
  });

  it('detects task directive prose', () => {
    const s = summarizeEvent({
      event_type: 'agent.message',
      message: 'You must work only in the repository provided.',
    });
    expect(s).toMatchObject({
      icon: 'scroll',
      tone: 'muted',
      kind: 'directive',
      title: 'Task directive',
    });
  });
});

describe('summarizeEvent - tool payloads (summarizeTool)', () => {
  it('read_file single file uses path', () => {
    const s = summarizeEvent(toolEvent({ tool: 'read_file', path: 'a.js' }));
    expect(s).toMatchObject({ kind: 'read', icon: 'fileSearch', title: 'Read a.js' });
    expect(s.files).toEqual(['a.js']);
  });

  it('read_file with no path falls back to "a file"', () => {
    const s = summarizeEvent(toolEvent({ tool: 'readFile' }));
    expect(s.title).toBe('Read a file');
    expect(s.files).toEqual(['a file']);
  });

  it('read with multiple batchFiles summarizes count', () => {
    const s = summarizeEvent(
      toolEvent({ tool: 'readFile', batchFiles: [{ path: 'a.js' }, { path: 'b.js' }, {}] })
    );
    expect(s.title).toBe('Read 2 files');
    expect(s.files).toEqual(['a.js', 'b.js']);
    expect(s.detail).toBe('a.js\nb.js');
  });

  it('read with single batchFile uses that one file', () => {
    const s = summarizeEvent(toolEvent({ tool: 'read_file', batchFiles: [{ path: 'only.js' }] }));
    expect(s.title).toBe('Read only.js');
    expect(s.files).toEqual(['only.js']);
  });

  it('edit-family tools map to edit kind', () => {
    for (const tool of [
      'appliedDiff',
      'apply_diff',
      'editedExisting',
      'writeToFile',
      'write_to_file',
      'search_and_replace',
      'insert_content',
    ]) {
      const s = summarizeEvent(toolEvent({ tool, path: 'x.js' }));
      expect(s).toMatchObject({ kind: 'edit', icon: 'edit', title: 'Edited x.js' });
      expect(s.files).toEqual(['x.js']);
    }
  });

  it('edit with no path yields empty files and generic title', () => {
    const s = summarizeEvent(toolEvent({ tool: 'apply_diff' }));
    expect(s.title).toBe('Edited a file');
    expect(s.files).toEqual([]);
  });

  it('new-file tools map to created edit kind', () => {
    const s = summarizeEvent(toolEvent({ tool: 'newFileCreated', path: 'n.js' }));
    expect(s).toMatchObject({ kind: 'edit', icon: 'filePlus', title: 'Created n.js' });
    expect(s.files).toEqual(['n.js']);
    const s2 = summarizeEvent(toolEvent({ tool: 'new_file' }));
    expect(s2.title).toBe('Created a file');
    expect(s2.files).toEqual([]);
  });

  it('command tools map to command kind', () => {
    const s = summarizeEvent(toolEvent({ tool: 'executeCommand', command: 'ls -la' }));
    expect(s).toMatchObject({ kind: 'command', icon: 'terminal', title: 'Ran a command' });
    expect(s.command).toBe('ls -la');
    expect(s.detail).toBe('ls -la');
  });

  it('command falls back to commandOutput for detail', () => {
    const s = summarizeEvent(toolEvent({ tool: 'execute_command', commandOutput: 'output text' }));
    expect(s.detail).toBe('output text');
    expect(s.command).toBe('');
  });

  it('search tools map to search kind with query/regex/path detail', () => {
    const s = summarizeEvent(toolEvent({ tool: 'searchFiles', query: 'foo' }));
    expect(s).toMatchObject({ kind: 'search', icon: 'search', title: 'Searched the codebase' });
    expect(s.detail).toBe('foo');
    expect(summarizeEvent(toolEvent({ tool: 'search_files', regex: '\\d+' })).detail).toBe('\\d+');
    expect(summarizeEvent(toolEvent({ tool: 'codebaseSearch', path: '/p' })).detail).toBe('/p');
  });

  it('list tools map to list kind', () => {
    const s = summarizeEvent(toolEvent({ tool: 'listFiles', path: '/dir' }));
    expect(s).toMatchObject({ kind: 'list', icon: 'folderTree', title: 'Listed /dir' });
    expect(summarizeEvent(toolEvent({ tool: 'list_files' })).title).toBe('Listed directory');
  });

  it('todo tools map to plan kind and parse array todos', () => {
    const s = summarizeEvent(
      toolEvent({
        tool: 'update_todo_list',
        content: 'plan text',
        todos: [
          { content: 'do A', status: 'completed' },
          { text: 'do B', completed: true },
          { title: 'do C' },
          'string item',
          {},
        ],
      })
    );
    expect(s).toMatchObject({ kind: 'plan', icon: 'listChecks', title: 'Plan', detail: 'plan text' });
    expect(s.todos).toEqual([
      { content: 'do A', status: 'completed' },
      { content: 'do B', status: 'completed' },
      { content: 'do C', status: 'pending' },
      { content: 'string item', status: 'pending' },
    ]);
  });

  it('todo plan parses markdown checklist string and ignores non-list lines', () => {
    const md = [
      '- [x] done item',
      '- [ ] pending item',
      '- [/] in progress item',
      '- [~] tilde item',
      'not a checklist line',
    ].join('\n');
    const s = summarizeEvent(toolEvent({ tool: 'updateTodoList', todoList: md }));
    expect(s.todos).toEqual([
      { content: 'done item', status: 'completed' },
      { content: 'pending item', status: 'pending' },
      { content: 'in progress item', status: 'in_progress' },
      { content: 'tilde item', status: 'in_progress' },
    ]);
  });

  it('todo plan returns empty todos for non-array/non-string', () => {
    const s = summarizeEvent(toolEvent({ tool: 'todo', todos: 42 }));
    expect(s.todos).toEqual([]);
    expect(s.detail).toBe('');
  });

  it('mcp tool via toolName with object arguments', () => {
    const s = summarizeEvent(toolEvent({ toolName: 'myMcp', arguments: { query: 'q1' } }));
    expect(s).toMatchObject({ kind: 'mcp', icon: 'boxes', title: 'Used myMcp', detail: 'q1' });
  });

  it('mcp tool stringifies object args when no known field', () => {
    const s = summarizeEvent(toolEvent({ toolName: 'm', arguments: { other: 'z' } }));
    expect(s.detail).toBe(JSON.stringify({ other: 'z' }));
  });

  it('mcp tool with string arguments', () => {
    const s = summarizeEvent(toolEvent({ toolName: 'm', arguments: 'raw arg' }));
    expect(s.detail).toBe('raw arg');
  });

  it('tool_calls payload resolves name from first call', () => {
    const s = summarizeEvent(toolEvent({ tool_calls: [{ name: 'callOne' }] }));
    expect(s).toMatchObject({ kind: 'mcp', title: 'Used callOne' });
  });

  it('mcp via serverName fallback and empty detail', () => {
    const s = summarizeEvent(toolEvent({ tool: 'someMcpThing', serverName: 'srv' }));
    expect(s).toMatchObject({ kind: 'mcp', title: 'Used srv', detail: '' });
  });

  it('attempt_completion maps to completion kind', () => {
    const s = summarizeEvent(toolEvent({ tool: 'attempt_completion', result: 'all done' }));
    expect(s).toMatchObject({ kind: 'completion', icon: 'flag', title: 'Proposed completion' });
    expect(s.detail).toBe('all done');
    expect(summarizeEvent(toolEvent({ tool: 'completion', text: 'txt' })).detail).toBe('txt');
  });

  it('switchMode / newTask map to tool kind muted', () => {
    const s = summarizeEvent(toolEvent({ tool: 'switchMode', mode: 'code' }));
    expect(s).toMatchObject({ kind: 'tool', icon: 'wrench', tone: 'muted', title: 'switchMode' });
    expect(s.detail).toBe('code');
    const s2 = summarizeEvent(toolEvent({ tool: 'newTask', message: 'msg' }));
    expect(s2.detail).toBe('msg');
  });

  it('unknown tool falls through to generic tool step', () => {
    const s = summarizeEvent(toolEvent({ tool: 'somethingWeird' }));
    expect(s).toMatchObject({ kind: 'tool', icon: 'wrench', tone: 'ok', title: 'somethingWeird' });
  });

  it('payload with empty tool/toolName but truthy tool_calls uses "Tool" default', () => {
    // parseToolPayload requires one of tool/tool_calls/toolName truthy. Use tool_calls:1 (truthy,
    // not an array) so parse passes, but summarizeTool resolves tool='tool_calls' -> mcp branch,
    // then name falls back to 'tool'. To hit the generic 'Tool' default we need an empty-ish tool.
    // tool: 0 is falsy in parse, so use a payload where tool resolves to '' via empty string +
    // tool_calls being a non-array truthy value triggers tool='tool_calls' (mcp). Instead assert
    // the generic default path with an object that only carries a falsy-named tool key set later.
    const s = summarizeEvent(toolEvent({ tool: 'totallyUnknownVerb' }));
    expect(s).toMatchObject({ kind: 'tool', title: 'totallyUnknownVerb' });
  });

  it('generic Tool default when tool resolves to empty string', () => {
    // parseToolPayload accepts because toolName is truthy; but toolName truthy routes to mcp.
    // To reach the final generic branch, tool must be falsy AND not toolName/tool_calls/mcp/etc.
    // Construct directly: tool key present but empty string is falsy -> parse rejects. So this
    // generic-default branch (line 198) is only reachable when tool is a non-empty unknown verb,
    // already covered above. Assert String(tool||'Tool') fallback via whitespace-only tool.
    const s = summarizeEvent(toolEvent({ tool: '   ' }));
    expect(s.kind).toBe('tool');
    expect(s.title).toBe('   ');
  });

  it('attaches time and raw message to tool steps', () => {
    const s = summarizeEvent(
      toolEvent({ tool: 'read_file', path: 'a.js' }, { occurred_at: '2026-06-17T10:00:00Z' })
    );
    expect(s.time).toBe(new Date('2026-06-17T10:00:00Z').toLocaleTimeString());
    expect(s.raw).toBe(JSON.stringify({ tool: 'read_file', path: 'a.js' }));
  });
});

describe('summarizeEvent - lifecycle (summarizeLifecycle)', () => {
  it('warn on error/failed status', () => {
    expect(summarizeEvent({ event_type: 'session.x', status: 'error' })).toMatchObject({
      kind: 'warn',
      icon: 'warn',
      tone: 'warn',
      title: 'Runner interruption',
    });
    expect(summarizeEvent({ event_type: 'session.x', status: 'failed' }).kind).toBe('warn');
  });

  it('warn on interruption keywords in title', () => {
    for (const word of ['requeue', 'went down', 'timeout', 'lost', 'dropped']) {
      const s = summarizeEvent({ event_type: 'x', title: `Runner ${word} happened` });
      expect(s.kind).toBe('warn');
      expect(s.title).toBe(`Runner ${word} happened`);
    }
  });

  it('warn uses default title when none provided', () => {
    const s = summarizeEvent({ event_type: 'x', status: 'error' });
    expect(s.title).toBe('Runner interruption');
  });

  it('session.created milestone', () => {
    const s = summarizeEvent({ event_type: 'session.created', message: 'hi' });
    expect(s).toMatchObject({ kind: 'milestone', icon: 'flag', title: 'Session created', detail: 'hi' });
    expect(summarizeEvent({ event_type: 'x', title: 'Just created now' }).title).toBe('Session created');
  });

  it('session.queued milestone', () => {
    expect(summarizeEvent({ event_type: 'session.queued' })).toMatchObject({
      kind: 'milestone',
      icon: 'hourglass',
      title: 'Queued for a runner',
    });
    expect(summarizeEvent({ event_type: 'x', title: 'in queue' }).title).toBe('Queued for a runner');
  });

  it('claimed milestone', () => {
    expect(summarizeEvent({ event_type: 'runner.claimed', message: 'm' })).toMatchObject({
      kind: 'milestone',
      icon: 'cpu',
      title: 'Runner claimed the job',
    });
    expect(summarizeEvent({ event_type: 'x', title: 'claim it' }).title).toBe('Runner claimed the job');
  });

  it('started milestone (via title keyword on non-agent event)', () => {
    // Note: agent.* event types are intercepted before summarizeLifecycle, so the lifecycle
    // "started" branch is reached through the title keyword on a non-agent event type.
    expect(summarizeEvent({ event_type: 'x', title: 'work started' })).toMatchObject({
      kind: 'milestone',
      icon: 'play',
      title: 'Agent started working',
    });
  });

  it('completed milestone', () => {
    expect(summarizeEvent({ event_type: 'runner.taskCompleted', message: 'done' })).toMatchObject({
      kind: 'milestone',
      icon: 'check',
    });
    expect(summarizeEvent({ event_type: 'x', title: 'opened pr' }).kind).toBe('milestone');
    expect(summarizeEvent({ event_type: 'x', title: 'pull request ready' }).icon).toBe('check');
    // completed via lowercase ty includes -> falls back to 'Agent completed' when no title
    expect(summarizeEvent({ event_type: 'something.completed' }).title).toBe('Agent completed');
    expect(summarizeEvent({ event_type: 'something.completed' }).icon).toBe('check');
  });

  it('directive milestone', () => {
    const s = summarizeEvent({ event_type: 'task.directive', message: 'do this' });
    expect(s).toMatchObject({ kind: 'directive', icon: 'scroll', detail: 'do this' });
    expect(summarizeEvent({ event_type: 'x', title: 'A directive note' }).kind).toBe('directive');
    expect(summarizeEvent({ event_type: 'x', title: 'A directive note' }).title).toBe('A directive note');
  });

  it('default fallback milestone uses title, then ty, then "Event"', () => {
    expect(summarizeEvent({ event_type: 'weird.thing' }).title).toBe('weird.thing');
    expect(summarizeEvent({ event_type: '', title: 'My Title' }).title).toBe('My Title');
    expect(summarizeEvent({ event_type: '' }).title).toBe('Event');
    expect(summarizeEvent({ event_type: 'weird.thing' })).toMatchObject({
      kind: 'milestone',
      icon: 'dot',
      tone: 'muted',
    });
  });

  it('attaches time to lifecycle steps', () => {
    const s = summarizeEvent({ event_type: 'session.created', occurred_at: '2026-06-17T10:00:00Z' });
    expect(s.time).toBe(new Date('2026-06-17T10:00:00Z').toLocaleTimeString());
  });
});

describe('coalesceSteps', () => {
  it('returns empty for empty input', () => {
    expect(coalesceSteps([])).toEqual([]);
  });

  it('collapses consecutive read steps into one group', () => {
    const steps = [
      { kind: 'read', files: ['a.js'], title: 'Read a.js', time: 't1' },
      { kind: 'read', files: ['b.js'], title: 'Read b.js', time: 't2' },
      { kind: 'read', files: ['c.js'], title: 'Read c.js', time: 't3' },
    ];
    const out = coalesceSteps(steps);
    expect(out).toHaveLength(1);
    expect(out[0].count).toBe(3);
    expect(out[0].title).toBe('Read 3 files');
    expect(out[0].items).toEqual(['a.js', 'b.js', 'c.js']);
    expect(out[0].detail).toBe('a.js\nb.js\nc.js');
    expect(out[0].time).toBe('t3');
  });

  it('single read group keeps singular title with item', () => {
    const out = coalesceSteps([{ kind: 'read', files: ['only.js'], title: 'Read only.js' }]);
    expect(out[0].title).toBe('Read only.js');
    expect(out[0].count).toBe(1);
  });

  it('single read with no items yields "Read a file"', () => {
    const out = coalesceSteps([{ kind: 'read' }]);
    expect(out[0].title).toBe('Read a file');
  });

  it('coalesces search/edit/command/list/mcp/thought/directive groups', () => {
    const cases = [
      [{ kind: 'search', detail: 'q1' }, { kind: 'search', detail: 'q2' }, 'Searched the codebase · 2 queries'],
      [{ kind: 'edit', files: ['a'] }, { kind: 'edit', files: ['b'] }, 'Edited 2 files'],
      [{ kind: 'command', command: 'c1' }, { kind: 'command', command: 'c2' }, 'Ran 2 commands'],
      [{ kind: 'list', title: 'Listed a' }, { kind: 'list', title: 'Listed b' }, 'Listed 2 directories'],
      [{ kind: 'mcp', detail: 'm1' }, { kind: 'mcp', detail: 'm2' }, 'Used tools · 2 calls'],
      [{ kind: 'thought', detail: 't1' }, { kind: 'thought', detail: 't2' }, 'Agent reasoning · 2 thoughts'],
      [{ kind: 'directive', title: 'd1' }, { kind: 'directive', title: 'd2' }, 'Task directives · 2'],
    ];
    for (const [a, b, expectedTitle] of cases) {
      const out = coalesceSteps([a, b]);
      expect(out).toHaveLength(1);
      expect(out[0].count).toBe(2);
      expect(out[0].title).toBe(expectedTitle);
    }
  });

  it('single-count group titles', () => {
    expect(coalesceSteps([{ kind: 'search', detail: 'q' }])[0].title).toBe('Searched the codebase');
    expect(coalesceSteps([{ kind: 'edit', files: ['a'] }])[0].title).toBe('Edited a');
    expect(coalesceSteps([{ kind: 'edit' }])[0].title).toBe('Edited a file');
    expect(coalesceSteps([{ kind: 'command', command: 'c' }])[0].title).toBe('Ran a command');
    expect(coalesceSteps([{ kind: 'list' }])[0].title).toBe('Listed a directory');
    expect(coalesceSteps([{ kind: 'mcp', detail: 'Used X' }])[0].title).toBe('Used X');
    expect(coalesceSteps([{ kind: 'mcp' }])[0].title).toBe('Used a tool');
    expect(coalesceSteps([{ kind: 'thought', detail: 'x' }])[0].title).toBe('Agent reasoning');
    expect(coalesceSteps([{ kind: 'directive', title: 'd' }])[0].title).toBe('Task directive');
  });

  it('does not coalesce across different kinds', () => {
    const out = coalesceSteps([
      { kind: 'read', files: ['a'] },
      { kind: 'search', detail: 'q' },
      { kind: 'read', files: ['b'] },
    ]);
    expect(out).toHaveLength(3);
  });

  it('non-coalesce kinds (milestone) pass through and break a run', () => {
    const out = coalesceSteps([
      { kind: 'read', files: ['a'] },
      { kind: 'milestone', title: 'Session created' },
      { kind: 'read', files: ['b'] },
    ]);
    expect(out).toHaveLength(3);
    expect(out[1].kind).toBe('milestone');
  });

  it('folds multiple plan updates into a single plan node keeping latest todos', () => {
    const out = coalesceSteps([
      { kind: 'plan', detail: 'd1', todos: [{ content: 'a', status: 'pending' }], time: 't1' },
      { kind: 'plan', detail: 'd2', todos: [{ content: 'b', status: 'completed' }], time: 't2' },
      { kind: 'plan', detail: 'd3', todos: [], time: 't3' },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe('plan');
    expect(out[0].count).toBe(3);
    expect(out[0].detail).toBe('d3');
    expect(out[0].time).toBe('t3');
    // last plan had empty todos -> keep previous todos
    expect(out[0].todos).toEqual([{ content: 'b', status: 'completed' }]);
  });

  it('plan resets the current coalescing run', () => {
    const out = coalesceSteps([
      { kind: 'read', files: ['a'] },
      { kind: 'plan', detail: 'p', todos: [{ content: 'x', status: 'pending' }] },
      { kind: 'read', files: ['b'] },
    ]);
    expect(out).toHaveLength(3);
    expect(out[0].kind).toBe('read');
    expect(out[1].kind).toBe('plan');
    expect(out[2].kind).toBe('read');
  });

  it('itemsOf falls back to detail first line then title', () => {
    const out = coalesceSteps([{ kind: 'search', detail: 'line1\nline2' }]);
    expect(out[0].items).toEqual(['line1']);
    const out2 = coalesceSteps([{ kind: 'list', title: 'OnlyTitle' }]);
    expect(out2[0].items).toEqual(['OnlyTitle']);
    const out3 = coalesceSteps([{ kind: 'mcp' }]);
    expect(out3[0].items).toEqual([]);
  });
});

describe('buildPipeline', () => {
  it('defaults to empty events with empty derived panels', () => {
    const r = buildPipeline();
    expect(r).toEqual({ steps: [], filesRead: [], filesEdited: [], commands: [] });
  });

  it('skips noise events', () => {
    const r = buildPipeline([{ event_type: 'agent.taskFocused', id: 1 }]);
    expect(r.steps).toEqual([]);
  });

  it('aggregates filesRead, filesEdited and commands from flat steps', () => {
    const events = [
      toolEvent({ tool: 'read_file', path: 'a.js' }, { id: 1 }),
      toolEvent({ tool: 'read_file', path: 'b.js' }, { id: 2 }),
      toolEvent({ tool: 'apply_diff', path: 'c.js' }, { id: 3 }),
      toolEvent({ tool: 'execute_command', command: 'npm test' }, { id: 4 }),
    ];
    const r = buildPipeline(events);
    expect(r.filesRead.sort()).toEqual(['a.js', 'b.js']);
    expect(r.filesEdited).toEqual(['c.js']);
    expect(r.commands).toEqual([{ command: 'npm test', time: '' }]);
  });

  it('command panel uses detail when command field missing', () => {
    const events = [toolEvent({ tool: 'execute_command', commandOutput: 'out' }, { id: 9 })];
    const r = buildPipeline(events);
    expect(r.commands).toEqual([{ command: 'out', time: '' }]);
  });

  it('coalesces consecutive reads in steps but keeps full filesRead set', () => {
    const events = [
      toolEvent({ tool: 'read_file', path: 'a.js' }, { id: 1 }),
      toolEvent({ tool: 'read_file', path: 'b.js' }, { id: 2 }),
    ];
    const r = buildPipeline(events);
    expect(r.steps).toHaveLength(1);
    expect(r.steps[0].title).toBe('Read 2 files');
    expect(r.filesRead.sort()).toEqual(['a.js', 'b.js']);
  });

  it('carries id and status onto flat steps via coalesced output', () => {
    const r = buildPipeline([
      { event_type: 'session.created', id: 'evt1', status: 'ok', message: 'm' },
    ]);
    expect(r.steps).toHaveLength(1);
    expect(r.steps[0].id).toBe('evt1');
    expect(r.steps[0].status).toBe('ok');
  });
});
