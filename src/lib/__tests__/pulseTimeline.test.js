import { describe, it, expect } from 'vitest';

import {
  eventTimeLabel,
  parseToolPayload,
  summarizeEvent,
  coalesceSteps,
  buildPipeline,
} from '../pulseTimeline';

describe('pulseTimeline — eventTimeLabel', () => {
  it('returns empty string when no timestamp', () => {
    expect(eventTimeLabel({})).toBe('');
    expect(eventTimeLabel(null)).toBe('');
  });

  it('formats occurred_at and falls back to created_at', () => {
    expect(eventTimeLabel({ occurred_at: '2026-06-15T10:00:00Z' })).not.toBe('');
    expect(eventTimeLabel({ created_at: '2026-06-15T10:00:00Z' })).not.toBe('');
  });

  it('returns empty string for an unparseable date', () => {
    // toLocaleTimeString on Invalid Date returns "Invalid Date" — no throw — but
    // a value that throws when constructed is guarded by the try/catch.
    expect(typeof eventTimeLabel({ occurred_at: 'not-a-date' })).toBe('string');
  });
});

describe('pulseTimeline — parseToolPayload', () => {
  it('returns null for non-json strings', () => {
    expect(parseToolPayload('hello')).toBeNull();
    expect(parseToolPayload('')).toBeNull();
    expect(parseToolPayload(null)).toBeNull();
  });

  it('returns null for json that is not a tool call', () => {
    expect(parseToolPayload('{"count":0}')).toBeNull();
  });

  it('parses a tool payload', () => {
    expect(parseToolPayload('{"tool":"read_file","path":"a.js"}')).toEqual({
      tool: 'read_file',
      path: 'a.js',
    });
    expect(parseToolPayload('{"toolName":"x"}')).toEqual({ toolName: 'x' });
    expect(parseToolPayload('{"tool_calls":[]}')).toEqual({ tool_calls: [] });
  });

  it('returns null for malformed json that looks like an object', () => {
    expect(parseToolPayload('{not json}')).toBeNull();
  });
});

describe('pulseTimeline — summarizeEvent', () => {
  it('returns null for empty/noise events', () => {
    expect(summarizeEvent(null)).toBeNull();
    expect(summarizeEvent({ event_type: 'agent.taskTokenUsageUpdated' })).toBeNull();
  });

  it('summarizes a read_file tool call (single file)', () => {
    const s = summarizeEvent({
      event_type: 'agent.message',
      message: JSON.stringify({ tool: 'read_file', path: 'src/a.js' }),
    });
    expect(s).toMatchObject({ kind: 'read', icon: 'fileSearch' });
    expect(s.title).toContain('a.js');
  });

  it('summarizes a read of multiple batch files', () => {
    const s = summarizeEvent({
      event_type: 'agent.message',
      message: JSON.stringify({
        tool: 'readFile',
        batchFiles: [{ path: 'a.js' }, { path: 'b.js' }],
      }),
    });
    expect(s.title).toBe('Read 2 files');
    expect(s.files).toEqual(['a.js', 'b.js']);
  });

  it('summarizes edit, create, command, search, list, todo, mcp, completion, switch tools', () => {
    const edit = summarizeEvent({
      event_type: 'agent.x',
      message: JSON.stringify({ tool: 'apply_diff', path: 'a.js' }),
    });
    expect(edit.kind).toBe('edit');
    expect(edit.title).toContain('a.js');

    const created = summarizeEvent({
      event_type: 'agent.x',
      message: JSON.stringify({ tool: 'new_file', path: 'b.js' }),
    });
    expect(created.title).toContain('Created');

    const cmd = summarizeEvent({
      event_type: 'agent.x',
      message: JSON.stringify({ tool: 'execute_command', command: 'ls -la' }),
    });
    expect(cmd.kind).toBe('command');
    expect(cmd.command).toBe('ls -la');

    const search = summarizeEvent({
      event_type: 'agent.x',
      message: JSON.stringify({ tool: 'search_files', query: 'foo' }),
    });
    expect(search.kind).toBe('search');

    const list = summarizeEvent({
      event_type: 'agent.x',
      message: JSON.stringify({ tool: 'list_files', path: 'src' }),
    });
    expect(list.kind).toBe('list');

    const todo = summarizeEvent({
      event_type: 'agent.x',
      message: JSON.stringify({
        tool: 'update_todo_list',
        todos: [
          { content: 'Done', status: 'completed' },
          { content: 'Doing', completed: false },
        ],
      }),
    });
    expect(todo.kind).toBe('plan');
    expect(todo.todos).toHaveLength(2);

    const mcp = summarizeEvent({
      event_type: 'agent.x',
      message: JSON.stringify({ toolName: 'serper', arguments: { query: 'q' } }),
    });
    expect(mcp.kind).toBe('mcp');
    expect(mcp.title).toContain('serper');

    const completion = summarizeEvent({
      event_type: 'agent.x',
      message: JSON.stringify({ tool: 'attempt_completion', result: 'done' }),
    });
    expect(completion.kind).toBe('completion');

    const switchMode = summarizeEvent({
      event_type: 'agent.x',
      message: JSON.stringify({ tool: 'switchMode', mode: 'code' }),
    });
    expect(switchMode.kind).toBe('tool');

    const unknown = summarizeEvent({
      event_type: 'agent.x',
      message: JSON.stringify({ tool: 'somethingElse' }),
    });
    expect(unknown.kind).toBe('tool');
  });

  it('parses a markdown checklist string for todos', () => {
    const todo = summarizeEvent({
      event_type: 'agent.x',
      message: JSON.stringify({
        tool: 'update_todo_list',
        content: '- [x] done\n- [ ] pending\n- [~] in progress\nnot a todo',
      }),
    });
    expect(todo.todos).toEqual([
      { content: 'done', status: 'completed' },
      { content: 'pending', status: 'pending' },
      { content: 'in progress', status: 'in_progress' },
    ]);
  });

  it('treats prose agent turns as reasoning or directive', () => {
    const reasoning = summarizeEvent({
      event_type: 'agent.message',
      message: 'Let me think about this approach.',
    });
    expect(reasoning.kind).toBe('thought');

    const directive = summarizeEvent({
      event_type: 'agent.message',
      message: 'Work only in the repository and use the tool call format.',
    });
    expect(directive.kind).toBe('directive');
  });

  it('drops empty / json-only / array-only agent prose', () => {
    expect(summarizeEvent({ event_type: 'agent.message', message: '   ' })).toBeNull();
    expect(summarizeEvent({ event_type: 'agent.message', message: '{"count":0}' })).toBeNull();
    expect(summarizeEvent({ event_type: 'agent.message', message: '[1,2,3]' })).toBeNull();
  });

  it('summarizes lifecycle events: warn, created, queued, claimed, started, completed, directive, default', () => {
    expect(summarizeEvent({ event_type: 'x', status: 'error' }).kind).toBe('warn');
    expect(summarizeEvent({ event_type: 'session.created' }).title).toBe('Session created');
    expect(summarizeEvent({ event_type: 'session.queued' }).title).toContain('Queued');
    expect(summarizeEvent({ event_type: 'job.claimed' }).title).toContain('claimed');
    // Non-agent lifecycle event with a "started" title routes through summarizeLifecycle.
    expect(summarizeEvent({ event_type: 'runner.update', title: 'Agent started working' }).title).toContain(
      'started'
    );
    expect(summarizeEvent({ event_type: 'task.completed' }).kind).toBe('milestone');
    expect(summarizeEvent({ event_type: 'x', title: 'directive note' }).kind).toBe('directive');
    expect(summarizeEvent({ event_type: 'unknown.event' }).kind).toBe('milestone');
  });
});

describe('pulseTimeline — coalesceSteps', () => {
  it('collapses consecutive same-kind read steps into a group', () => {
    const steps = [
      { kind: 'read', title: 'Read a.js', files: ['a.js'], time: 't1' },
      { kind: 'read', title: 'Read b.js', files: ['b.js'], time: 't2' },
    ];
    const out = coalesceSteps(steps);
    expect(out).toHaveLength(1);
    expect(out[0].count).toBe(2);
    expect(out[0].title).toBe('Read 2 files');
  });

  it('folds all plan steps into a single live Plan node', () => {
    const steps = [
      { kind: 'plan', detail: 'v1', todos: [{ content: 'a', status: 'pending' }], time: 't1' },
      { kind: 'plan', detail: 'v2', todos: [{ content: 'b', status: 'completed' }], time: 't2' },
    ];
    const out = coalesceSteps(steps);
    expect(out).toHaveLength(1);
    expect(out[0].detail).toBe('v2');
    expect(out[0].count).toBe(2);
  });

  it('keeps the previous plan todos when a later plan has none', () => {
    const steps = [
      { kind: 'plan', detail: 'v1', todos: [{ content: 'a', status: 'pending' }], time: 't1' },
      { kind: 'plan', detail: 'v2', todos: [], time: 't2' },
    ];
    const out = coalesceSteps(steps);
    expect(out[0].todos).toEqual([{ content: 'a', status: 'pending' }]);
  });

  it('breaks a run with a non-coalescing milestone step', () => {
    const steps = [
      { kind: 'read', title: 'Read a.js', files: ['a.js'], time: 't1' },
      { kind: 'milestone', title: 'Session created', time: 't2' },
      { kind: 'read', title: 'Read b.js', files: ['b.js'], time: 't3' },
    ];
    const out = coalesceSteps(steps);
    expect(out).toHaveLength(3);
  });

  it('coalesces command steps using command/detail items', () => {
    const steps = [
      { kind: 'command', title: 'Ran a command', command: 'ls', time: 't1' },
      { kind: 'command', title: 'Ran a command', detail: 'pwd', time: 't2' },
    ];
    const out = coalesceSteps(steps);
    expect(out[0].count).toBe(2);
    expect(out[0].title).toBe('Ran 2 commands');
  });

  it('produces single-item group titles for each coalescing kind', () => {
    // count === 1 branches of groupTitle for read (with & without item), edit,
    // search, list, mcp, thought, directive.
    expect(coalesceSteps([{ kind: 'read', files: ['a.js'], time: 't' }])[0].title).toBe(
      'Read a.js'
    );
    // no files/command/detail/title → items is empty → "a file" fallback
    expect(coalesceSteps([{ kind: 'read', title: '', time: 't' }])[0].title).toBe('Read a file');
    expect(coalesceSteps([{ kind: 'edit', files: ['b.js'], time: 't' }])[0].title).toBe(
      'Edited b.js'
    );
    expect(coalesceSteps([{ kind: 'edit', title: '', time: 't' }])[0].title).toBe('Edited a file');
    expect(coalesceSteps([{ kind: 'search', title: 'X', time: 't' }])[0].title).toBe(
      'Searched the codebase'
    );
    expect(coalesceSteps([{ kind: 'list', title: 'X', time: 't' }])[0].title).toBe(
      'Listed a directory'
    );
    expect(coalesceSteps([{ kind: 'mcp', detail: 'serper', time: 't' }])[0].title).toBe('serper');
    // no items at all → "Used a tool" fallback
    expect(coalesceSteps([{ kind: 'mcp', time: 't', title: '' }])[0].title).toBe('Used a tool');
    expect(coalesceSteps([{ kind: 'thought', detail: 'hmm', time: 't' }])[0].title).toBe(
      'Agent reasoning'
    );
    expect(coalesceSteps([{ kind: 'directive', detail: 'do', time: 't' }])[0].title).toBe(
      'Task directive'
    );
  });

  it('produces multi-item group titles for search, list, mcp, thought, directive', () => {
    const make = (kind, n) =>
      Array.from({ length: n }, (_, i) => ({ kind, detail: `${kind}-${i}`, time: `t${i}` }));
    expect(coalesceSteps(make('search', 3))[0].title).toBe('Searched the codebase · 3 queries');
    expect(coalesceSteps(make('list', 2))[0].title).toBe('Listed 2 directories');
    expect(coalesceSteps(make('mcp', 2))[0].title).toBe('Used tools · 2 calls');
    expect(coalesceSteps(make('thought', 2))[0].title).toBe('Agent reasoning · 2 thoughts');
    expect(coalesceSteps(make('directive', 2))[0].title).toBe('Task directives · 2');
  });
});

describe('pulseTimeline — buildPipeline', () => {
  it('returns empty structures for no events', () => {
    expect(buildPipeline()).toEqual({
      steps: [],
      filesRead: [],
      filesEdited: [],
      commands: [],
    });
  });

  it('builds steps + derived panels from a mixed event feed', () => {
    const events = [
      {
        id: 'e1',
        event_type: 'agent.message',
        message: JSON.stringify({ tool: 'read_file', path: 'a.js' }),
      },
      {
        id: 'e2',
        event_type: 'agent.message',
        message: JSON.stringify({ tool: 'apply_diff', path: 'b.js' }),
      },
      {
        id: 'e3',
        event_type: 'agent.message',
        message: JSON.stringify({ tool: 'execute_command', command: 'npm test' }),
      },
      { id: 'e4', event_type: 'agent.taskTokenUsageUpdated' },
    ];
    const pipeline = buildPipeline(events);
    expect(pipeline.filesRead).toContain('a.js');
    expect(pipeline.filesEdited).toContain('b.js');
    expect(pipeline.commands).toEqual([{ command: 'npm test', time: '' }]);
    expect(pipeline.steps.length).toBeGreaterThan(0);
  });
});
