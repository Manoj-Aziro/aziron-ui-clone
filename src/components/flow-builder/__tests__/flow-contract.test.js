import { describe, expect, it } from 'vitest';

import {
  buildBackendFlowPayload,
  resolveRelativeHandleSide,
  resolveRenderableEdgeHandles,
  unwrapFlowResponse,
} from '../utils';

describe('flow contract adapters', () => {
  it('unwraps nested flow payloads', () => {
    const wrapped = {
      data: {
        id: 'flow-1',
        nodes: [{ id: 'node-1' }],
      },
    };

    expect(unwrapFlowResponse(wrapped)).toEqual(wrapped.data);
  });

  it('unwraps version responses with flow definition JSON string', () => {
    const versionPayload = {
      data: {
        version: 2,
        flow_definition: JSON.stringify({
          id: 'flow-2',
          name: 'Flow v2',
          nodes: [{ id: 'n1', type: 'input' }],
          connections: [],
        }),
      },
    };

    const unwrapped = unwrapFlowResponse(versionPayload);
    expect(unwrapped).toMatchObject({
      id: 'flow-2',
      name: 'Flow v2',
    });
    expect(Array.isArray(unwrapped.nodes)).toBe(true);
  });

  it('preserves backend fields while patching graph and metadata for updates', () => {
    const sourceFlow = {
      id: 'flow-1',
      name: 'Original name',
      description: 'Original description',
      version: '1',
      start_node: 'start',
      variables: [{ name: 'user_prompt', type: 'string' }],
      metadata: { category: 'jira' },
      latest_version: 3,
      createdAt: '2026-01-01T00:00:00.000Z',
      executionGraph: { should_be_removed: true },
      nodes: [
        {
          id: 'start',
          type: 'agent_call',
          name: 'Start',
          config: { agent_id: 'agent-1' },
          position: { x: 0, y: 0 },
          enabled: true,
          notify: { enabled: true },
          custom_field: 'preserve-me',
          ui: {
            isStarter: true,
            isTerminal: false,
            showSourceHandle: true,
            showTargetHandle: false,
          },
        },
        {
          id: 'end',
          type: 'notification',
          name: 'End',
          config: { message: 'Done' },
          position: { x: 100, y: 0 },
          enabled: true,
          ui: {
            isStarter: false,
            isTerminal: true,
            showSourceHandle: false,
            showTargetHandle: true,
          },
        },
      ],
      connections: [
        {
          id: 'conn-1',
          source_node: 'start',
          target_node: 'end',
          source_port: 'source',
          target_port: 'target',
          data: { mappings: [{ sourceOutput: 'result', targetInput: 'input_data' }] },
          custom_connection_field: 'preserve-conn',
        },
      ],
    };

    const nodes = [
      {
        id: 'start',
        type: 'base-node',
        position: { x: 10, y: 20 },
        data: {
          nodeType: 'agent_call',
          label: 'Updated Start',
          description: 'Updated start description',
          config: { agent_id: 'agent-2' },
          inputs: {},
          outputs: { result: { value: null } },
          isStarter: true,
          isTerminal: false,
          showSourceHandle: true,
          showTargetHandle: false,
        },
      },
      {
        id: 'end',
        type: 'base-node',
        position: { x: 440, y: 20 },
        data: {
          nodeType: 'notification',
          label: 'Updated End',
          description: 'Updated end description',
          config: { message: 'Finished' },
          inputs: { input_data: { value: 'ok' } },
          outputs: {},
          isStarter: false,
          isTerminal: true,
          showSourceHandle: false,
          showTargetHandle: true,
        },
      },
    ];

    const edges = [
      {
        id: 'conn-1',
        source: 'start',
        target: 'end',
        sourceHandle: 'source',
        targetHandle: 'target',
        type: 'addable-edge',
        data: {
          mappings: [{ sourceOutput: 'result', targetInput: 'input_data' }],
          status: 'idle',
        },
      },
    ];

    const payload = buildBackendFlowPayload({
      nodes,
      edges,
      flowMetadata: {
        name: 'Updated Flow',
        description: 'Updated description',
        version: '1.0.1',
      },
      sourceFlow,
    });

    expect(payload.name).toBe('Updated Flow');
    expect(payload.description).toBe('Updated description');
    expect(payload.version).toBe('1.0.1');
    expect(payload.start_node).toBe('start');
    expect(payload.executionGraph).toBeUndefined();
    expect(payload.createdAt).toBeUndefined();
    expect(payload.nodes).toHaveLength(2);
    expect(payload.connections).toHaveLength(1);
    expect(payload.nodes[0].custom_field).toBe('preserve-me');
    expect(payload.nodes[0].notify).toEqual({ enabled: true });
    expect(payload.nodes[1].dependencies).toEqual(['start']);
    expect(payload.connections[0].custom_connection_field).toBe('preserve-conn');
    expect(payload.connections[0].source_node).toBe('start');
    expect(payload.connections[0].target_node).toBe('end');
    expect(payload.connections[0].type).toBeUndefined();
  });

  it('builds minimal backend-valid payload for create flows', () => {
    const payload = buildBackendFlowPayload({
      nodes: [
        {
          id: 'node-input-1',
          type: 'base-node',
          position: { x: 100, y: 100 },
          data: {
            nodeType: 'input',
            label: 'Input',
            description: 'Start',
            config: {},
            inputs: {},
            outputs: { result: { value: null } },
            isStarter: true,
            isTerminal: false,
            showSourceHandle: true,
            showTargetHandle: false,
          },
        },
      ],
      edges: [],
      flowMetadata: {
        name: 'Create flow',
        description: 'Create description',
        version: '1',
      },
      sourceFlow: null,
    });

    expect(payload.name).toBe('Create flow');
    expect(payload.start_node).toBe('node-input-1');
    expect(payload.nodes).toHaveLength(1);
    expect(payload.connections).toEqual([]);
    expect(payload.variables).toEqual([]);
    expect(payload.executionGraph).toBeUndefined();
    expect(payload.startNode).toBeUndefined();
  });

  it('recomputes regular edge anchors from live node positions', () => {
    const sourceNode = {
      id: 'source',
      position: { x: 300, y: 200 },
      width: 220,
      height: 72,
    };

    const targetOnLeft = {
      id: 'target-left',
      position: { x: 20, y: 220 },
      width: 220,
      height: 72,
    };

    const targetAbove = {
      id: 'target-top',
      position: { x: 320, y: 20 },
      width: 220,
      height: 72,
    };

    expect(
      resolveRenderableEdgeHandles({
        sourceNode,
        targetNode: targetOnLeft,
        sourceHandle: 'source',
        targetHandle: 'target',
      })
    ).toEqual({
      sourceHandle: 'source-left',
      targetHandle: 'target-right',
    });

    expect(
      resolveRenderableEdgeHandles({
        sourceNode,
        targetNode: targetAbove,
        sourceHandle: 'source',
        targetHandle: 'target',
      })
    ).toEqual({
      sourceHandle: 'source-top',
      targetHandle: 'target-bottom',
    });

    expect(resolveRelativeHandleSide({ sourceNode, targetNode: targetOnLeft })).toBe('left');
    expect(resolveRelativeHandleSide({ sourceNode, targetNode: targetAbove })).toBe('top');
  });

  it('keeps branch source handles fixed while still adapting the target anchor', () => {
    const sourceNode = {
      id: 'approval',
      position: { x: 120, y: 120 },
      width: 220,
      height: 72,
    };

    const targetNode = {
      id: 'notify',
      position: { x: 160, y: 360 },
      width: 220,
      height: 72,
    };

    expect(
      resolveRenderableEdgeHandles({
        sourceNode,
        targetNode,
        sourceHandle: 'approved',
        targetHandle: 'target',
      })
    ).toEqual({
      sourceHandle: 'approved',
      targetHandle: 'target-top',
    });
  });

  it('serializes inferred human approval handles when edges use generic source ports', () => {
    const payload = buildBackendFlowPayload({
      nodes: [
        {
          id: 'approval',
          type: 'base-node',
          position: { x: 100, y: 100 },
          data: {
            nodeType: 'human_approval',
            label: 'Approval',
            description: 'Approve or reject',
            config: { message: 'Approve or reject' },
            inputs: {},
            outputs: {},
            isStarter: true,
            isTerminal: false,
            showSourceHandle: true,
            showTargetHandle: false,
          },
        },
        {
          id: 'restart',
          type: 'base-node',
          position: { x: 420, y: 100 },
          data: {
            nodeType: 'agent_call',
            label: 'Restart',
            description: '',
            config: {},
            inputs: {},
            outputs: {},
            isStarter: false,
            isTerminal: false,
            showSourceHandle: true,
            showTargetHandle: true,
          },
        },
        {
          id: 'reject_notice',
          type: 'base-node',
          position: { x: 120, y: 340 },
          data: {
            nodeType: 'notification',
            label: 'Rejected',
            description: '',
            config: {},
            inputs: {},
            outputs: {},
            isStarter: false,
            isTerminal: true,
            showSourceHandle: false,
            showTargetHandle: true,
          },
        },
      ],
      edges: [
        {
          id: 'conn-approved',
          source: 'approval',
          target: 'restart',
          sourceHandle: 'source',
          targetHandle: 'target',
          type: 'addable-edge',
          data: {
            mappings: [],
            status: 'idle',
          },
        },
        {
          id: 'conn-rejected',
          source: 'approval',
          target: 'reject_notice',
          sourceHandle: 'source',
          targetHandle: 'target',
          type: 'addable-edge',
          data: {
            mappings: [],
            status: 'idle',
          },
        },
      ],
      flowMetadata: {
        name: 'Approval fallback',
      },
      sourceFlow: null,
    });

    expect(payload.connections.map((connection) => connection.source_port)).toEqual([
      'approved',
      'rejected',
    ]);
  });

  it('converts object variables to array variable definitions', () => {
    const sourceFlow = {
      id: 'flow-object-vars',
      name: 'Flow with object vars',
      version: '1',
      variables: {
        user_prompt: 'hello',
        retry_count: 3,
        debug: true,
      },
      nodes: [
        {
          id: 'start',
          type: 'input',
          name: 'Start',
          position: { x: 0, y: 0 },
          config: {},
        },
      ],
      connections: [],
    };

    const payload = buildBackendFlowPayload({
      nodes: [
        {
          id: 'start',
          type: 'base-node',
          position: { x: 0, y: 0 },
          data: {
            nodeType: 'input',
            label: 'Start',
            description: '',
            config: {},
            inputs: {},
            outputs: {},
            isStarter: true,
            isTerminal: false,
            showSourceHandle: true,
            showTargetHandle: false,
          },
        },
      ],
      edges: [],
      flowMetadata: { name: 'Flow with object vars' },
      sourceFlow,
    });

    expect(Array.isArray(payload.variables)).toBe(true);
    expect(payload.variables).toHaveLength(3);
    expect(payload.variables.find((variable) => variable.name === 'user_prompt')).toMatchObject({
      name: 'user_prompt',
      type: 'string',
      default_value: 'hello',
    });
  });

  it('uses edited flow metadata variables when building the save payload', () => {
    const sourceFlow = {
      id: 'flow-edited-vars',
      name: 'Flow with edited vars',
      version: '1',
      variables: [
        {
          name: 'mail_subject',
          type: 'string',
          mutable: true,
          required: false,
          description: 'Subject template',
          default_value: 'Old subject',
        },
      ],
      nodes: [
        {
          id: 'start',
          type: 'input',
          name: 'Start',
          position: { x: 0, y: 0 },
          config: {},
        },
      ],
      connections: [],
    };

    const payload = buildBackendFlowPayload({
      nodes: [
        {
          id: 'start',
          type: 'base-node',
          position: { x: 0, y: 0 },
          data: {
            nodeType: 'input',
            label: 'Start',
            description: '',
            config: {},
            inputs: {},
            outputs: {},
            isStarter: true,
            isTerminal: false,
            showSourceHandle: true,
            showTargetHandle: false,
          },
        },
      ],
      edges: [],
      flowMetadata: {
        name: 'Flow with edited vars',
        variables: [
          {
            name: 'mail_subject',
            type: 'string',
            mutable: true,
            required: false,
            description: 'Subject template',
            default_value: 'Old subject',
            value: 'New subject',
          },
        ],
      },
      sourceFlow,
    });

    expect(payload.variables).toEqual([
      expect.objectContaining({
        name: 'mail_subject',
        description: 'Subject template',
        default_value: 'New subject',
      }),
    ]);
    expect(payload.variables[0].value).toBeUndefined();
  });

  it('syncs hr_cron_expression and hr_cron_timezone into schedule triggers and cron nodes on save', () => {
    const sourceFlow = {
      id: 'flow-hr-cron',
      name: 'HR Cron Flow',
      version: '1',
      start_node: 'cron_trigger',
      triggers: [
        {
          id: 'schedule_daily',
          type: 'schedule',
          enabled: true,
          config: {
            cron_expression: '0 10 * * 1-5',
            timezone: 'Asia/Kolkata',
          },
        },
      ],
      variables: [
        {
          name: 'hr_cron_expression',
          type: 'cron',
          mutable: true,
          default_value: '0 10 * * 1-5',
        },
        {
          name: 'hr_cron_timezone',
          type: 'string',
          mutable: true,
          default_value: 'Asia/Kolkata',
        },
      ],
      nodes: [
        {
          id: 'cron_trigger',
          type: 'cron',
          name: 'Cron Trigger',
          position: { x: 0, y: 0 },
          config: {
            cron_expression: '0 10 * * 1-5',
            timezone: 'Asia/Kolkata',
          },
        },
      ],
      connections: [],
    };

    const payload = buildBackendFlowPayload({
      nodes: [
        {
          id: 'cron_trigger',
          type: 'base-node',
          position: { x: 0, y: 0 },
          data: {
            nodeType: 'cron',
            label: 'Cron Trigger',
            description: '',
            config: {
              cron_expression: '0 10 * * 1-5',
              timezone: 'Asia/Kolkata',
            },
            inputs: {},
            outputs: {},
            isStarter: true,
            isTerminal: false,
            showSourceHandle: true,
            showTargetHandle: false,
          },
        },
      ],
      edges: [],
      flowMetadata: {
        name: 'HR Cron Flow',
        variables: [
          {
            name: 'hr_cron_expression',
            type: 'cron',
            mutable: true,
            default_value: '0 10 * * 1-5',
            value: '0 11 * * 1-5',
          },
          {
            name: 'hr_cron_timezone',
            type: 'string',
            mutable: true,
            default_value: 'Asia/Kolkata',
            value: 'UTC',
          },
        ],
      },
      sourceFlow,
    });

    expect(payload.triggers[0].config).toEqual({
      cron_expression: '0 11 * * 1-5',
      timezone: 'UTC',
    });
    expect(payload.nodes[0].config).toEqual({
      cron_expression: '0 11 * * 1-5',
      timezone: 'UTC',
    });
  });
});
