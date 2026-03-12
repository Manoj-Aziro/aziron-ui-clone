import { describe, expect, it } from 'vitest';

import {
  normalizeExecutionConversationPayload,
  normalizeFlowExecutionHistory,
  normalizeFlowVersionOptions,
} from '../normalizers';
import { analyzeDependencies, evaluateFormulaExpression } from '../utils';

describe('flow normalizers', () => {
  it('normalizes and sorts flow version options across payload shapes', () => {
    const payload = {
      data: {
        items: [
          { version_number: 1 },
          { version: '2' },
          { id: 3 },
          { latest_version: 2 },
          null,
          { version: '' },
        ],
      },
    };

    expect(normalizeFlowVersionOptions(payload)).toEqual([
      { value: '3', label: 'v3' },
      { value: '2', label: 'v2' },
      { value: '1', label: 'v1' },
    ]);
  });

  it('normalizes execution history entries with mixed response formats', () => {
    const payload = {
      data: {
        executions: [
          {
            execution_id: 'run-1',
            status: 'completed',
            started_at: '2026-01-01T00:00:00Z',
            name: 'First Run',
          },
          'run-2',
          { runId: 'run-3', flow_status: 'running' },
          null,
        ],
      },
    };

    expect(normalizeFlowExecutionHistory(payload)).toEqual([
      {
        id: 'run-1',
        label: 'First Run',
        status: 'completed',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'run-2',
        label: 'Execution 2',
        status: '',
        createdAt: null,
      },
      {
        id: 'run-3',
        label: '',
        status: 'running',
        createdAt: null,
      },
    ]);
  });

  it('normalizes and time-sorts execution conversation messages', () => {
    const payload = {
      data: {
        execution_id: 'exec-1',
        messages: [
          { id: 'm2', message: 'second', created_at: '2026-01-02T00:00:00Z' },
          { id: 'm1', message: 'first', created_at: '2026-01-01T00:00:00Z' },
        ],
      },
    };

    const normalized = normalizeExecutionConversationPayload(payload);
    expect(normalized.executionId).toBe('exec-1');
    expect(normalized.messages.map((entry) => entry.id)).toEqual(['m1', 'm2']);
  });
});

describe('flow dependency and formula utilities', () => {
  it('flags cyclic graphs in dependency analysis', () => {
    const analysis = analyzeDependencies(
      [{ id: 'node-a' }, { id: 'node-b' }],
      [
        { source: 'node-a', target: 'node-b' },
        { source: 'node-b', target: 'node-a' },
      ]
    );

    expect(analysis.hasCycle).toBe(true);
    expect(analysis.executionOrder).toEqual([]);
    expect(analysis.unresolvedNodeIds.sort()).toEqual(['node-a', 'node-b']);
  });

  it('evaluates arithmetic formulas without JS execution', () => {
    expect(evaluateFormulaExpression('((2 + 3) * 4) / 2')).toBe(10);
    expect(evaluateFormulaExpression('2 ** 3 + 1')).toBe(9);
    expect(() => evaluateFormulaExpression('Math.max(1, 2)')).toThrow(
      /Unsupported token|Unexpected token/
    );
  });
});
