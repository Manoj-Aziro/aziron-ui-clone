import { describe, expect, it, vi } from 'vitest';

import {
  analyzeDependencies,
  buildBackendFlowPayload,
  buildNode,
  buildNodeDataFromSelection,
  createDefaultFlow,
  evaluateFormulaExpression,
  generateId,
  loadFlow,
  normalizeFlowVariables,
  reconcileFlowVariableType,
  resolveConnectionHandles,
  resolveRelativeHandleSide,
  resolveRenderableEdgeHandles,
  serializeFlow,
  serializeFlowVariablesForBackend,
  unwrapFlowResponse,
  validateConnection,
} from '../utils';

import { cloneFlow, convertApiFlowToBuilderFlow } from './test-helpers';

describe('flow-builder utils', () => {
  it('generates ids with crypto when available and falls back otherwise', () => {
    const originalCrypto = window.crypto;

    Object.defineProperty(window, 'crypto', {
      configurable: true,
      value: { randomUUID: () => 'uuid-1234' },
    });
    expect(generateId('node')).toBe('node-uuid-1234');

    Object.defineProperty(window, 'crypto', {
      configurable: true,
      value: undefined,
    });
    const fallbackId = generateId('node');
    expect(fallbackId.startsWith('node-')).toBe(true);
    expect(fallbackId).toHaveLength(13);

    Object.defineProperty(window, 'crypto', {
      configurable: true,
      value: originalCrypto,
    });
  });

  it('resolves relative side and branch-aware handles', () => {
    const sourceNode = { id: 'if1', data: { nodeType: 'if_else' }, position: { x: 0, y: 0 } };
    const targetBottom = { id: 'n2', position: { x: 50, y: 300 } };
    const targetRight = { id: 'n3', position: { x: 400, y: 0 } };

    expect(resolveRelativeHandleSide({ sourceNode, targetNode: targetBottom })).toBe('bottom');

    const nodeLookup = new Map([
      ['if1', sourceNode],
      ['n2', targetBottom],
      ['n3', targetRight],
    ]);

    expect(
      resolveConnectionHandles({ source: 'if1', target: 'n2', sourceHandle: 'source' }, nodeLookup)
    ).toEqual({
      sourceHandle: 'false',
      targetHandle: 'target',
    });

    expect(
      resolveConnectionHandles({ source: 'if1', target: 'n3', sourceHandle: 'true' }, nodeLookup)
    ).toEqual({
      sourceHandle: 'true',
      targetHandle: 'target',
    });

    expect(
      resolveRenderableEdgeHandles({
        sourceNode,
        targetNode: targetBottom,
        sourceHandle: 'true',
        targetHandle: 'target',
      })
    ).toEqual({ sourceHandle: 'true', targetHandle: 'target-top' });

    expect(
      resolveRenderableEdgeHandles({
        sourceNode: { id: 'a', position: { x: 300, y: 0 } },
        targetNode: { id: 'b', position: { x: 0, y: 0 } },
        sourceHandle: 'source',
        targetHandle: 'target',
      })
    ).toEqual({ sourceHandle: 'source-left', targetHandle: 'target-right' });
  });

  it('unwraps nested flow payloads and keeps non-flow payloads', () => {
    const nested = {
      payload: JSON.stringify({
        data: {
          flow: {
            nodes: [{ id: 'a' }],
            connections: [{ source: 'a', target: 'b' }],
          },
        },
      }),
    };

    const unwrapped = unwrapFlowResponse(nested);
    expect(unwrapped.nodes).toHaveLength(1);
    expect(unwrapped.connections).toHaveLength(1);

    expect(unwrapFlowResponse('not-json')).toBe('not-json');
    expect(unwrapFlowResponse(null)).toBe(null);
  });

  it('reconciles mis-declared object variables to array when value or description implies array', () => {
    expect(
      reconcileFlowVariableType({
        name: 'skip_mail_ids',
        type: 'object',
        default_value: ['a@example.com'],
      })
    ).toBe('array');

    expect(
      reconcileFlowVariableType({
        name: 'skip_mail_ids',
        type: 'object',
        description: 'Emails to exclude (array or comma-separated string).',
      })
    ).toBe('array');

    expect(
      normalizeFlowVariables([
        {
          name: 'skip_mail_ids',
          type: 'object',
          description: 'Emails to exclude (array or comma-separated string).',
          default_value: [],
        },
      ])
    ).toEqual([
      expect.objectContaining({
        name: 'skip_mail_ids',
        type: 'array',
      }),
    ]);
  });

  it('persists edited flow variable values into default_value on save', () => {
    expect(
      serializeFlowVariablesForBackend([
        {
          name: 'skip_mail_ids',
          type: 'array',
          default_value: [],
          value: ['skkanagasababathy@aziro.com'],
        },
      ])
    ).toEqual([
      expect.objectContaining({
        name: 'skip_mail_ids',
        type: 'array',
        default_value: ['skkanagasababathy@aziro.com'],
      }),
    ]);
  });

  it('builds backend flow payload while preserving source defaults and metadata', () => {
    const sourceFlow = {
      id: 'f1',
      name: 'Old Name',
      start_node: 'input-1',
      variables: { amount: 10, ok: true },
      nodes: [
        {
          id: 'input-1',
          type: 'input',
          ui: { isStarter: true, showSourceHandle: true, showTargetHandle: false },
          config: { keep: true },
        },
      ],
      connections: [
        {
          id: 'edge-1',
          source: 'input-1',
          target: 'agent-1',
          source_port: 'source',
          target_port: 'target',
          data: { preserved: true },
        },
      ],
      edges: [{ id: 'legacy-edge' }],
      createdAt: 'x',
      updatedAt: 'y',
      executionGraph: {},
      executionResults: {},
    };

    const payload = buildBackendFlowPayload({
      nodes: [
        {
          id: 'input-1',
          type: 'base-node',
          position: { x: 10, y: 20 },
          data: {
            nodeType: 'input',
            label: 'Input Label',
            description: 'desc',
            inputs: {},
            outputs: {},
            config: { changed: true },
            isStarter: true,
          },
        },
        {
          id: 'agent-1',
          type: 'base-node',
          position: { x: 200, y: 20 },
          data: {
            nodeType: 'agent',
            label: 'Agent Label',
            inputs: { custom: { type: 'string' } },
            outputs: {},
          },
        },
      ],
      edges: [{ id: 'edge-1', source: 'input-1', target: 'agent-1' }],
      flowMetadata: { id: 'f1-new', name: 'Updated Name', version: '2.0.0' },
      sourceFlow,
    });

    expect(payload.id).toBe('f1-new');
    expect(payload.name).toBe('Updated Name');
    expect(payload.version).toBe('2.0.0');
    expect(payload.connections).toHaveLength(1);
    expect(payload.connections[0].source_port).toBe('source');
    expect(payload.connections[0].data.preserved).toBe(true);
    expect(payload.variables).toEqual([
      expect.objectContaining({ name: 'amount', type: 'number', default_value: 10 }),
      expect.objectContaining({ name: 'ok', type: 'boolean', default_value: true }),
    ]);
    expect(payload.createdAt).toBeUndefined();
    expect(payload.updatedAt).toBeUndefined();
    expect(payload.executionGraph).toBeUndefined();
    expect(payload.executionResults).toBeUndefined();
  });

  it('builds default and dynamic nodes and throws on unknown type', () => {
    const inputNode = buildNode('input', { x: 1, y: 2 });
    expect(inputNode.data.showTargetHandle).toBe(false);
    expect(inputNode.data.outputs.result.type).toBe('string');

    const agentNode = buildNode('agent', { x: 1, y: 2 });
    expect(agentNode.data.outputs.response.type).toBe('string');
    expect(agentNode.data.inputs).toEqual({});

    const toolNode = buildNode('tool_search', { x: 1, y: 2 }, { data: { toolLabel: 'Search' } });
    expect(toolNode.data.label).toBe('Search');
    expect(toolNode.data.nodeType).toBe('tool_search');

    const vaultNode = buildNode('vault_secret', { x: 1, y: 2 }, { data: { vaultKey: 'SECRET' } });
    expect(vaultNode.data.label).toBe('SECRET');

    const hubNode = buildNode(
      'knowledgeHub_db1',
      { x: 1, y: 2 },
      { data: { knowledgeHubName: 'DB 1' } }
    );
    expect(hubNode.data.label).toBe('DB 1');

    // Unknown types get a formatted default definition instead of throwing
    const unknownNode = buildNode('missing_type', { x: 0, y: 0 });
    expect(unknownNode.data.nodeType).toBe('missing_type');
    expect(unknownNode.data.label).toBe('Missing Type');
  });

  it('converts api flow with inferred sequential and router-based connections', () => {
    const apiFlow = {
      nodes: [
        { id: 'start', type: 'input', name: 'Start' },
        {
          id: 'route',
          type: 'router',
          name: 'Route',
          config: { rules: [{ route: 'endA' }], default_route: 'endB' },
        },
        { id: 'endA', type: 'output', name: 'A' },
        { id: 'endB', type: 'output', name: 'B' },
      ],
      connections: [],
    };

    const result = convertApiFlowToBuilderFlow(apiFlow);
    expect(result.nodes).toHaveLength(4);
    expect(result.edges.map((e) => `${e.source}->${e.target}`)).toEqual(
      expect.arrayContaining(['start->route', 'route->endA', 'route->endB'])
    );
    expect(result.nodes.find((n) => n.id === 'start')?.data.isStarter).toBe(true);
  });

  it('validates connections for missing/self/terminal/starter/duplicate and branch occupancy', () => {
    const nodes = [
      { id: 'a', data: { nodeType: 'if_else' } },
      { id: 'b', data: {} },
      { id: 'c', data: { isStarter: true } },
      { id: 'd', data: { isTerminal: true } },
    ];

    expect(validateConnection({ source: '', target: 'b' }, nodes, [])).toBe('missing');
    expect(validateConnection({ source: 'a', target: 'a' }, nodes, [])).toBe('self');
    expect(validateConnection({ source: 'd', target: 'b' }, nodes, [])).toBe('terminal');
    expect(validateConnection({ source: 'a', target: 'c' }, nodes, [])).toBe('starter');

    expect(
      validateConnection({ source: 'a', target: 'b', sourceHandle: 'true' }, nodes, [
        { source: 'a', target: 'x', sourceHandle: 'true' },
      ])
    ).toBe('branch-occupied');

    expect(
      validateConnection(
        { source: 'a', target: 'b', sourceHandle: 'source', targetHandle: 'target' },
        nodes,
        [{ source: 'a', target: 'b', sourceHandle: 'source', targetHandle: 'target' }]
      )
    ).toBe('duplicate');

    expect(validateConnection({ source: 'a', target: 'b' }, nodes, [])).toBe(true);
  });

  it('analyzes dependencies and detects cycles', () => {
    const acyclic = analyzeDependencies(
      [{ id: 'n1' }, { id: 'n2' }, { id: 'n3' }],
      [
        { source: 'n1', target: 'n2' },
        { source: 'n2', target: 'n3' },
      ]
    );

    expect(acyclic.executionOrder).toEqual(['n1', 'n2', 'n3']);
    expect(acyclic.parallelGroups[0]).toEqual(
      expect.objectContaining({ level: 0, nodes: ['n1'], canRunInParallel: false })
    );
    expect(acyclic.criticalPath).toEqual(['n1', 'n2', 'n3']);
    expect(acyclic.hasCycle).toBe(false);

    const cyclic = analyzeDependencies(
      [{ id: 'a' }, { id: 'b' }],
      [
        { source: 'a', target: 'b' },
        { source: 'b', target: 'a' },
      ]
    );

    expect(cyclic.hasCycle).toBe(true);
    expect(cyclic.unresolvedNodeIds.sort()).toEqual(['a', 'b']);
  });

  it('evaluates arithmetic formulas and rejects invalid expressions', () => {
    expect(evaluateFormulaExpression('2 + 3 * 4')).toBe(14);
    expect(evaluateFormulaExpression('2 ** 3 ** 2')).toBe(512);
    expect(evaluateFormulaExpression('-(4 + 1)')).toBe(-5);

    expect(() => evaluateFormulaExpression('')).toThrow('Formula is empty');
    expect(() => evaluateFormulaExpression('(1 + 2')).toThrow('Unbalanced parentheses');
    expect(() => evaluateFormulaExpression('1 + abc')).toThrow('Unsupported token');
    expect(() => evaluateFormulaExpression('1 / 0')).toThrow(
      'Formula result is not a finite number'
    );
  });

  it('serializes and loads flow in new and old formats', () => {
    const nodes = [
      {
        id: 'n1',
        type: 'base-node',
        position: { x: 0, y: 0 },
        data: {
          nodeType: 'input',
          label: 'Start',
          isStarter: true,
          showSourceHandle: true,
          showTargetHandle: false,
          inputs: {},
          outputs: {},
          config: {},
        },
      },
      {
        id: 'n2',
        type: 'base-node',
        position: { x: 100, y: 0 },
        data: {
          nodeType: 'output',
          label: 'End',
          isTerminal: true,
          inputs: {},
          outputs: {},
          config: {},
        },
      },
    ];
    const edges = [{ id: 'e1', source: 'n1', target: 'n2' }];

    const serialized = serializeFlow(nodes, edges, { name: 'Flow A' });
    const loadedNew = loadFlow(serialized);
    expect(loadedNew.metadata.name).toBe('Flow A');
    expect(loadedNew.nodes).toHaveLength(2);
    expect(loadedNew.edges[0].id).toBe('e1');

    const loadedOld = loadFlow({
      nodes: [
        {
          id: 'old1',
          type: 'input',
          position: { x: 10, y: 20 },
          data: { label: 'Old node', nodeType: 'input' },
        },
      ],
      edges: [{ id: 'old-edge', source: 'old1', target: 'old1' }],
    });
    expect(loadedOld.nodes[0].type).toBe('base-node');
    expect(loadedOld.edges[0].type).toBe('addable-edge');

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => loadFlow('{bad json')).toThrow('Invalid flow JSON.');
    errorSpy.mockRestore();
  });

  it('covers default flow, clone behavior, and palette node mapping', () => {
    const defaultFlow = createDefaultFlow();
    expect(defaultFlow.name).toBe('New Flow');
    expect(defaultFlow.nodes).toHaveLength(0);

    const cloned = cloneFlow({
      nodes: [{ id: 'n1', position: { x: 1, y: 2 }, data: { a: 1 } }],
      edges: [{ id: 'e1', source: 'n1', target: 'n2' }],
    });

    expect(cloned.nodes[0]).not.toBe(defaultFlow.nodes[0]);
    expect(cloned.edges[0]).toEqual({ id: 'e1', source: 'n1', target: 'n2' });

    expect(buildNodeDataFromSelection('agent', { id: 'a1', name: 'Agent' })).toEqual(
      expect.objectContaining({ nodeType: 'agent' })
    );
    expect(buildNodeDataFromSelection('tool', { value: 'search', label: 'Search' })).toEqual(
      expect.objectContaining({ nodeType: 'tool_search' })
    );
    expect(buildNodeDataFromSelection('vault', { key: 'API_KEY' })).toEqual(
      expect.objectContaining({ nodeType: 'vault_API_KEY' })
    );
    expect(buildNodeDataFromSelection('knowledgeHub', { id: 'hub1', name: 'Hub' })).toEqual(
      expect.objectContaining({ nodeType: 'knowledgeHub_hub1' })
    );
    expect(buildNodeDataFromSelection('custom')).toEqual({ nodeType: 'custom', nodeData: {} });
  });
});
