import { describe, expect, it } from 'vitest';

import {
  normalizeFlowStreamDisplayEvent,
  resolveFlowStreamEventType,
} from '../flow-stream-display';

describe('flow-stream-display', () => {
  it('uses event.event_type before event.type and top-level type', () => {
    expect(
      resolveFlowStreamEventType({
        type: 'event',
        event: { event_type: 'node_started', type: 'node_started_fallback' },
      })
    ).toBe('node_started');
  });

  it('normalizes node lifecycle events with node_type details', () => {
    const displayEvent = normalizeFlowStreamDisplayEvent({
      event_id: 'evt-1',
      execution_id: 'exec-1',
      timestamp: '2026-06-03T09:53:38Z',
      status: {
        flow_status: 'running',
        progress: { completed_nodes: 1, total_nodes: 23, percentage: 4.34 },
      },
      type: 'event',
      event: {
        event_type: 'node_started',
        node_id: 'parse_user_input',
        node_name: 'Parse User Input',
        node_type: 'agent_call',
        node_input: { node_config: { password: 'secret', message: 'Parse alert' } },
      },
    });

    expect(displayEvent).toMatchObject({
      id: 'evt-1',
      group: 'node',
      eventType: 'node_started',
      title: 'Started: Parse User Input (Agent Call)',
      status: 'running',
      nodeType: 'agent_call',
      progress: { completed_nodes: 1, total_nodes: 23, percentage: 4.34 },
    });
    expect(displayEvent.content).toBe('Parse alert');
    expect(displayEvent.content).not.toContain('secret');
  });

  it('normalizes tool result events as aligned redacted JSON when no message is present', () => {
    const displayEvent = normalizeFlowStreamDisplayEvent({
      event_id: 'evt-2',
      execution_id: 'exec-1',
      type: 'event',
      event: {
        event_type: 'tool_call_result',
        node_type: 'agent_call',
        node_output: {
          name: 'execute_remote_command',
          result: { stdout: 'ok', token: 'abc' },
        },
      },
    });

    expect(displayEvent.title).toBe('Tool result: execute_remote_command');
    expect(displayEvent.group).toBe('tool');
    expect(displayEvent.content).toContain('```json');
    expect(displayEvent.content).toContain('\n  "name": "execute_remote_command"');
    expect(displayEvent.content).toContain('"token": "[redacted]"');
  });

  it('pretty prints JSON strings instead of showing one-line raw JSON', () => {
    const displayEvent = normalizeFlowStreamDisplayEvent({
      event_id: 'evt-json-string',
      type: 'event',
      event: {
        event_type: 'node_completed',
        node_output: '{"success":true,"token":"abc"}',
      },
    });

    expect(displayEvent.content).toBe(
      ['```json', '{', '  "success": true,', '  "token": "[redacted]"', '}', '```'].join('\n')
    );
  });

  it('keeps high-priority notification events with conversation content', () => {
    const displayEvent = normalizeFlowStreamDisplayEvent({
      event_id: 'evt-3',
      type: 'notification',
      event: {
        event_type: 'scale_recommendation',
        priority: 'high',
      },
      message: {
        show_in_conversation: true,
        content: 'Scale recommendation ready',
      },
    });

    expect(displayEvent).toMatchObject({
      group: 'notification',
      eventType: 'scale_recommendation',
      isNotification: true,
      title: 'Scale Recommendation',
      content: 'Scale recommendation ready',
      priority: 'high',
    });
  });

  it('normalizes failed node events with execution payloads', () => {
    const displayEvent = normalizeFlowStreamDisplayEvent({
      event_id: 'evt-failed',
      execution_id: 'exec-2',
      type: 'event',
      status: { flow_status: 'failed' },
      event: {
        event_type: 'node_failed',
        node_id: 'upload',
        node_name: 'Upload Files',
        node_type: 'code_block',
        node_input: {
          node_config: {
            code: 'print("hello")',
            language: 'python',
          },
        },
        node_output: { error: 'SyntaxError' },
      },
    });

    expect(displayEvent).toMatchObject({
      eventType: 'node_failed',
      title: 'Failed: Upload Files (Code Block)',
      status: 'failed',
      nodeType: 'code_block',
      nodeInput: {
        node_config: {
          code: 'print("hello")',
          language: 'python',
        },
      },
      nodeOutput: { error: 'SyntaxError' },
    });
  });

  it('skips flow_failed lifecycle events from the progress timeline', () => {
    expect(
      normalizeFlowStreamDisplayEvent({
        event_id: 'evt-flow-failed',
        execution_id: 'exec-2',
        type: 'event',
        status: { flow_status: 'failed' },
        event: {
          event_type: 'flow_failed',
          priority: 'critical',
        },
      })
    ).toBeNull();
  });

  it('skips empty low-value unknown events', () => {
    expect(
      normalizeFlowStreamDisplayEvent({
        event_id: 'evt-4',
        type: 'event',
        event: { event_type: 'debug_tick', priority: 'low' },
      })
    ).toBeNull();
  });
});
