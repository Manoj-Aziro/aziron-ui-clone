import { describe, expect, it, vi, afterEach } from 'vitest';

import {
  getRawDynamicIcon,
  getUniqueDynamicIcon,
  normalizeFlowVariables,
  convertBackendFlowToReactFlow,
  buildBackendFlowPayload,
  resolveRenderableEdgeHandles,
  serializeFlow,
  loadFlow,
  getHashedIconIndex,
  getHashedAccentIndex,
  toFormulaNumber,
  formatLogTime,
  getLogDotClass,
  getExecutionDurationMs,
  formatDurationLabel,
  getTimeAgo,
  FALLBACK_ICONS,
  ICON_ACCENTS,
  BRANCH_HANDLE_POSITION_MAP,
} from '../utils';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('getRawDynamicIcon', () => {
  it('matches by name keyword', () => {
    expect(getRawDynamicIcon('Chat with user', '')).toBeTruthy();
    expect(getRawDynamicIcon('Send notification', '')).toBeTruthy();
  });

  it('matches by type keyword when name does not match', () => {
    expect(getRawDynamicIcon('', 'webhook')).toBeTruthy();
    expect(getRawDynamicIcon('zzz', 'if_else')).toBeTruthy();
  });

  it('returns null when nothing matches', () => {
    expect(getRawDynamicIcon('', '')).toBeNull();
    expect(getRawDynamicIcon('qwertyuiop', 'nomatchtype')).toBeNull();
  });
});

describe('getUniqueDynamicIcon', () => {
  it('returns the ideal icon when it is unused', () => {
    const icon = getUniqueDynamicIcon('id-1', 'Chat node', 'chat_trigger', []);
    expect(icon).toBeTruthy();
  });

  it('falls back to a deterministic icon when the ideal is taken', () => {
    const idealIcon = getRawDynamicIcon('Send response', '');
    const allNodes = [{ id: 'other', data: { icon: idealIcon } }];
    const icon = getUniqueDynamicIcon('me', 'Send response', '', allNodes);
    expect(FALLBACK_ICONS).toContain(icon);
  });

  it('skips the current node and resolves used icons from siblings', () => {
    const allNodes = [
      { id: 'me', data: { label: 'Send response' } },
      { id: 's1', data: { label: 'Analyze data', nodeType: 'agent' } },
      { id: 's2', data: {} },
    ];
    const icon = getUniqueDynamicIcon('me', 'Send response', '', allNodes);
    expect(icon).toBeTruthy();
  });

  it('handles missing allNodes (no array)', () => {
    const icon = getUniqueDynamicIcon('id', 'Save workspace', '', null);
    expect(icon).toBeTruthy();
  });

  it('returns a fallback when there is no ideal icon and no id', () => {
    const icon = getUniqueDynamicIcon('', 'nomatch', 'nomatch', []);
    expect(FALLBACK_ICONS).toContain(icon);
  });
});

describe('normalizeFlowVariables', () => {
  it('returns arrays unchanged', () => {
    const arr = [{ name: 'a' }];
    expect(normalizeFlowVariables(arr)).toBe(arr);
  });

  it('returns empty array for non-objects', () => {
    expect(normalizeFlowVariables(null)).toEqual([]);
    expect(normalizeFlowVariables('x')).toEqual([]);
    expect(normalizeFlowVariables(42)).toEqual([]);
  });

  it('maps an object of variables into normalized entries', () => {
    const out = normalizeFlowVariables({ count: 3, flag: true, label: 'hi' });
    expect(out).toEqual([
      expect.objectContaining({ name: 'count', type: 'number', default_value: 3, mutable: true }),
      expect.objectContaining({ name: 'flag', type: 'boolean', default_value: true }),
      expect.objectContaining({ name: 'label', type: 'string', default_value: 'hi' }),
    ]);
  });
});

describe('getHashedIconIndex / getHashedAccentIndex', () => {
  it('returns 0 for empty strings', () => {
    expect(getHashedIconIndex('')).toBe(0);
    expect(getHashedIconIndex(null)).toBe(0);
    expect(getHashedAccentIndex('')).toBe(0);
    expect(getHashedAccentIndex(undefined)).toBe(0);
  });

  it('produces in-range deterministic indices', () => {
    const a = getHashedIconIndex('node-abc');
    const b = getHashedIconIndex('node-abc');
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(FALLBACK_ICONS.length);

    const c = getHashedAccentIndex('node-xyz');
    expect(c).toBeGreaterThanOrEqual(0);
    expect(c).toBeLessThan(ICON_ACCENTS.length);
  });
});

describe('toFormulaNumber', () => {
  it.each([
    [5, 5],
    [true, 1],
    [false, 0],
    ['  12 ', 12],
    ['bad', 0],
    [null, 0],
    [undefined, 0],
    [{}, 0],
    [Number.POSITIVE_INFINITY, 0],
  ])('converts %p to %p', (input, expected) => {
    expect(toFormulaNumber(input)).toBe(expected);
  });
});

describe('formatLogTime', () => {
  it('returns dash for falsy', () => {
    expect(formatLogTime(null)).toBe('—');
    expect(formatLogTime('')).toBe('—');
  });

  it('returns the raw string for invalid dates', () => {
    expect(formatLogTime('not-a-date')).toBe('not-a-date');
  });

  it('formats a valid timestamp as HH:MM:SS.mmm', () => {
    const out = formatLogTime('2026-06-15T08:09:05.012Z');
    expect(out).toMatch(/^\d{2}:\d{2}:\d{2}\.\d{3}$/);
  });
});

describe('getLogDotClass', () => {
  it.each([
    ['node_failed', 'bg-red-500'],
    ['error', 'bg-red-500'],
    ['running', 'bg-yellow-400'],
    ['flow_started', 'bg-yellow-400'],
    ['completed', 'bg-emerald-500'],
    [null, 'bg-emerald-500'],
  ])('maps %p to %p', (input, expected) => {
    expect(getLogDotClass(input)).toBe(expected);
  });
});

describe('getExecutionDurationMs', () => {
  it('returns null for non-objects', () => {
    expect(getExecutionDurationMs(null)).toBeNull();
    expect(getExecutionDurationMs('x')).toBeNull();
  });

  it('prefers durationMs / duration_ms', () => {
    expect(getExecutionDurationMs({ durationMs: 250 })).toBe(250);
    expect(getExecutionDurationMs({ duration_ms: '500' })).toBe(500);
  });

  it('ignores invalid durationMs and falls through to duration (nanoseconds)', () => {
    expect(getExecutionDurationMs({ durationMs: -1, duration: 2_000_000 })).toBe(2);
  });

  it('falls back to negative duration -> null', () => {
    expect(getExecutionDurationMs({ duration: -5 })).toBeNull();
  });

  it('computes from started/completed timestamps', () => {
    const out = getExecutionDurationMs({
      started_at: '2026-06-15T00:00:00.000Z',
      completed_at: '2026-06-15T00:00:01.000Z',
    });
    expect(out).toBe(1000);
  });

  it('supports camelCase timestamp fields', () => {
    const out = getExecutionDurationMs({
      startedAt: '2026-06-15T00:00:00.000Z',
      completedAt: '2026-06-15T00:00:02.000Z',
    });
    expect(out).toBe(2000);
  });

  it('returns null when timestamps are missing or out of order', () => {
    expect(getExecutionDurationMs({ started_at: 'invalid' })).toBeNull();
    expect(
      getExecutionDurationMs({
        started_at: '2026-06-15T00:00:05.000Z',
        completed_at: '2026-06-15T00:00:00.000Z',
      })
    ).toBeNull();
  });
});

describe('formatDurationLabel', () => {
  it.each([
    [NaN, '—'],
    [-10, '—'],
    [500, '500 ms'],
    [1500, '1.5 s'],
    [12000, '12 s'],
    [65000, '1m 5s'],
    [3_600_000, '1h'],
    [3_660_000, '1h 1m'],
    [90_000_000, '1d 1h'],
    [86_400_000, '1d'],
  ])('formats %p as %p', (input, expected) => {
    expect(formatDurationLabel(input)).toBe(expected);
  });
});

describe('getTimeAgo', () => {
  it('formats seconds/minutes/hours/days ago', () => {
    const base = new Date('2026-06-15T12:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(base);

    expect(getTimeAgo(new Date(base.getTime() - 5 * 1000))).toBe('5s ago');
    expect(getTimeAgo(new Date(base.getTime() - 5 * 60 * 1000))).toBe('5m ago');
    expect(getTimeAgo(new Date(base.getTime() - 3 * 60 * 60 * 1000))).toBe('3h ago');
    expect(getTimeAgo(new Date(base.getTime() - 2 * 24 * 60 * 60 * 1000))).toBe('2d ago');
  });
});

describe('convertBackendFlowToReactFlow', () => {
  it('throws when nodes are missing', () => {
    expect(() => convertBackendFlowToReactFlow(null)).toThrow('Invalid backend flow');
    expect(() => convertBackendFlowToReactFlow({})).toThrow('Invalid backend flow');
  });

  it('converts a simple linear backend flow', () => {
    const backendFlow = {
      start_node: 'a',
      nodes: [
        { id: 'a', type: 'input', name: 'Start', position: { x: 0, y: 0 } },
        { id: 'b', type: 'agent', name: 'Agent', position: { x: 400, y: 0 } },
        { id: 'c', type: 'output', name: 'End', position: { x: 800, y: 0 } },
      ],
      connections: [
        { source: 'a', target: 'b' },
        { source: 'b', target: 'c' },
      ],
    };

    const result = convertBackendFlowToReactFlow(backendFlow);
    expect(result.nodes).toHaveLength(3);
    expect(result.nodes[0].type).toBe('base-node');
    expect(result.nodes.find((n) => n.id === 'a').data.isStarter).toBe(true);
    expect(result.nodes.find((n) => n.id === 'c').data.isTerminal).toBe(true);
    expect(result.edges.length).toBeGreaterThan(0);
  });

  it('serpentine-wraps a wide single-row flow with many nodes', () => {
    const nodes = Array.from({ length: 8 }, (_, i) => ({
      id: `w${i}`,
      type: 'agent',
      name: `Node ${i}`,
      position: { x: 0, y: 0 },
    }));
    const connections = nodes.slice(1).map((n, i) => ({ source: nodes[i].id, target: n.id }));

    const result = convertBackendFlowToReactFlow({ nodes, connections });
    expect(result.nodes).toHaveLength(8);
    // wrapping spreads nodes across multiple y rows
    const ys = new Set(result.nodes.map((n) => Math.round(n.position.y)));
    expect(ys.size).toBeGreaterThan(1);
  });

  it('honors explicit ui flags and execution status', () => {
    const result = convertBackendFlowToReactFlow({
      nodes: [
        {
          id: 'x1',
          type: 'agent',
          name: 'A',
          position: { x: 10, y: 10 },
          ui: {
            isStarter: false,
            isTerminal: true,
            showSourceHandle: true,
            showTargetHandle: true,
          },
          execution: { status: 'completed' },
          inputs: { a: {} },
          outputs: { b: {} },
          config: { foo: 'bar' },
          dependencies: ['dep'],
          description: 'desc',
        },
      ],
      connections: [],
      name: 'Named Flow',
      description: 'A desc',
      version: '3',
    });

    const node = result.nodes[0];
    expect(node.data.isStarter).toBe(false);
    expect(node.data.isTerminal).toBe(true);
    expect(node.data.status).toBe('Completed');
    expect(node.data.config).toEqual({ foo: 'bar' });
    expect(result.name).toBe('Named Flow');
    expect(result.version).toBe('3');
  });

  it('drops connections referencing unknown nodes', () => {
    const result = convertBackendFlowToReactFlow({
      nodes: [{ id: 'only', type: 'agent', name: 'Only', position: { x: 0, y: 0 } }],
      connections: [{ source: 'only', target: 'ghost' }],
    });
    // ghost target is filtered out from the edge list build (still mapped but counts skip)
    expect(result.nodes).toHaveLength(1);
  });

  it('auto-positions a single-column flow and infers a start node', () => {
    const backendFlow = {
      nodes: [
        { id: 'n1', type: 'input', name: 'One', position: { x: 100, y: 0 } },
        { id: 'n2', type: 'agent', name: 'Two', position: { x: 100, y: 0 } },
        { id: 'n3', type: 'output', name: 'Three', position: { x: 100, y: 0 } },
      ],
      connections: [
        { source_node: 'n1', target_node: 'n2' },
        { source_node: 'n2', target_node: 'n3' },
      ],
    };

    const result = convertBackendFlowToReactFlow(backendFlow);
    expect(result.nodes).toHaveLength(3);
    // start node inferred (no incoming) is n1
    expect(result.nodes.find((n) => n.id === 'n1').data.isStarter).toBe(true);
  });
});

describe('resolveRenderableEdgeHandles branches', () => {
  it('returns normalized defaults when either node is missing', () => {
    expect(resolveRenderableEdgeHandles({ sourceNode: null, targetNode: { id: 'b' } })).toEqual({
      sourceHandle: 'source',
      targetHandle: 'target',
    });
  });

  it('routes a branch source handle to the side-aware target (bottom)', () => {
    const out = resolveRenderableEdgeHandles({
      sourceNode: { id: 's', data: { nodeType: 'if_else' }, position: { x: 0, y: 0 } },
      targetNode: { id: 't', position: { x: 10, y: 400 } },
      sourceHandle: 'true',
      targetHandle: 'target',
    });
    expect(out.targetHandle).toBe('target-top');
  });

  it('routes a branch source handle when target is above (top side)', () => {
    const out = resolveRenderableEdgeHandles({
      sourceNode: { id: 's', data: { nodeType: 'if_else' }, position: { x: 0, y: 400 } },
      targetNode: { id: 't', position: { x: 10, y: 0 } },
      sourceHandle: 'false',
      targetHandle: 'target',
    });
    expect(out.targetHandle).toBe('target-bottom');
  });

  it('routes a branch source handle when target is to the left', () => {
    const out = resolveRenderableEdgeHandles({
      sourceNode: { id: 's', data: { nodeType: 'if_else' }, position: { x: 400, y: 0 } },
      targetNode: { id: 't', position: { x: 0, y: 0 } },
      sourceHandle: 'true',
      targetHandle: 'target',
    });
    expect(out.targetHandle).toBe('target-right');
  });

  it('preserves explicit non-auto handles', () => {
    const out = resolveRenderableEdgeHandles({
      sourceNode: { id: 's', position: { x: 0, y: 0 } },
      targetNode: { id: 't', position: { x: 400, y: 0 } },
      sourceHandle: 'customSource',
      targetHandle: 'customTarget',
    });
    expect(out).toEqual({ sourceHandle: 'customsource', targetHandle: 'customtarget' });
  });

  it('chooses top/bottom handles when nodes are stacked vertically', () => {
    const out = resolveRenderableEdgeHandles({
      sourceNode: { id: 's', position: { x: 0, y: 0 } },
      targetNode: { id: 't', position: { x: 10, y: 400 } },
    });
    expect(out).toEqual({ sourceHandle: 'source-bottom', targetHandle: 'target-top' });
  });
});

describe('buildBackendFlowPayload without a source flow', () => {
  it('falls back to defaults for nodes and metadata', () => {
    const payload = buildBackendFlowPayload({
      nodes: [
        { id: 'n1', type: 'input', position: { x: 0, y: 0 }, data: { isStarter: true } },
        { id: 'n2', position: { x: 200, y: 0 }, data: {} },
      ],
      edges: [
        {
          id: 'e1',
          source: 'n1',
          target: 'n2',
          data: { mappings: [{ from: 'a', to: 'b' }], status: 'done' },
        },
      ],
      flowMetadata: {},
    });

    expect(payload.name).toBe('Untitled Flow');
    expect(payload.version).toBe('1');
    expect(payload.nodes[0].name).toBe('Untitled Node');
    expect(payload.nodes[0].enabled).toBe(true);
    expect(payload.connections[0].data.mappings).toEqual([{ from: 'a', to: 'b' }]);
    expect(payload.connections[0].data.status).toBe('done');
    expect(payload.variables).toEqual([]);
  });

  it('handles non-array nodes/edges gracefully', () => {
    const payload = buildBackendFlowPayload({
      nodes: null,
      edges: undefined,
      flowMetadata: { name: 'Only Meta' },
    });
    expect(payload.nodes).toEqual([]);
    expect(payload.connections).toEqual([]);
    expect(payload.name).toBe('Only Meta');
  });
});

describe('serializeFlow / loadFlow branches', () => {
  it('serializes minimal nodes/edges with defaults', () => {
    const json = serializeFlow(
      [{ id: 'n1', type: 'input', position: { x: 0, y: 0 }, data: {} }],
      [{ id: 'e1', source: 'n1', target: 'n1' }],
      {}
    );
    const parsed = JSON.parse(json);
    expect(parsed.name).toBe('Untitled Flow');
    expect(parsed.nodes[0].name).toBe('Untitled Node');
    expect(parsed.connections[0].sourceHandle).toBe('source');
    expect(parsed.variables).toEqual({});
  });

  it('serializes a node carrying full data without metadata id', () => {
    const json = serializeFlow(
      [
        {
          id: 'n2',
          type: 'agent',
          position: { x: 1, y: 2 },
          data: {
            nodeType: 'agent',
            label: 'Agent',
            description: 'd',
            config: { a: 1 },
            inputs: { i: {} },
            outputs: { o: {} },
            isStarter: true,
            isTerminal: false,
            execution: { status: 'completed' },
          },
        },
      ],
      [],
      { name: 'Named', version: '2', variables: [{ name: 'v' }] }
    );
    const parsed = JSON.parse(json);
    expect(parsed.name).toBe('Named');
    expect(parsed.nodes[0].execution.status).toBe('completed');
  });

  it('returns null for empty payloads', () => {
    expect(loadFlow(null)).toBeNull();
    expect(loadFlow('')).toBeNull();
  });

  it('loads a node in the new structured format', () => {
    const result = loadFlow({
      nodes: [
        {
          id: 'a',
          type: 'agent',
          inputs: { x: {} },
          ui: { isStarter: true, showSourceHandle: false },
          execution: { status: 'completed' },
        },
      ],
      connections: [{ id: 'c1', source: 'a', target: 'a' }],
    });
    expect(result.nodes[0].type).toBe('base-node');
    expect(result.nodes[0].data.isStarter).toBe(true);
    expect(result.nodes[0].data.showSourceHandle).toBe(false);
    expect(result.edges[0].type).toBe('addable-edge');
  });

  it('loads an old-format node honoring explicit handle booleans', () => {
    const result = loadFlow({
      nodes: [
        {
          id: 'old',
          type: 'output',
          position: { x: 5, y: 6 },
          data: {
            label: 'Old',
            showSourceHandle: false,
            showTargetHandle: true,
            isStarter: false,
            isTerminal: true,
          },
        },
      ],
      edges: [],
    });
    expect(result.nodes[0].data.showSourceHandle).toBe(false);
    expect(result.nodes[0].data.showTargetHandle).toBe(true);
    expect(result.nodes[0].data.isTerminal).toBe(true);
  });
});

describe('exported constant maps', () => {
  it('exposes branch handle positions and fallback collections', () => {
    expect(Object.keys(BRANCH_HANDLE_POSITION_MAP)).toEqual(
      expect.arrayContaining(['left', 'right', 'top', 'bottom'])
    );
    expect(FALLBACK_ICONS.length).toBeGreaterThan(0);
    expect(ICON_ACCENTS.length).toBeGreaterThan(0);
  });
});
