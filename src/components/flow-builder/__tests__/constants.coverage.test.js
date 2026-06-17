import { describe, it, expect } from 'vitest';
import * as constants from '../constants';
import {
  FLOW_MIN_ZOOM,
  FLOW_INITIAL_FIT_MIN_ZOOM,
  FLOW_WRAP_START_X,
  FLOW_WRAP_START_Y,
  FORMULA_FALLBACK_VALUE,
  DEFAULT_FLOW,
  SOURCE_HANDLE_LABELS,
  BRANCH_SOURCE_HANDLE_MAP,
  BRANCH_SOURCE_HANDLES,
  AUTO_SOURCE_HANDLES,
  AUTO_TARGET_HANDLES,
  MIN_HORIZONTAL_NODE_GAP,
  WRAP_ROW_GAP,
  WRAP_AFTER_COLUMNS,
} from '../constants';

// NOTE: LOCAL_STORAGE_KEY and SNAP_GRID are already asserted in storage.test.js;
// these cases are complementary and avoid duplicating those.

describe('flow-builder numeric layout constants', () => {
  it('exposes zoom bounds with the fit-min larger than the absolute min', () => {
    expect(FLOW_MIN_ZOOM).toBe(0.42);
    expect(FLOW_INITIAL_FIT_MIN_ZOOM).toBe(0.68);
    expect(FLOW_INITIAL_FIT_MIN_ZOOM).toBeGreaterThan(FLOW_MIN_ZOOM);
  });

  it('exposes positive wrap start coordinates', () => {
    expect(FLOW_WRAP_START_X).toBe(100);
    expect(FLOW_WRAP_START_Y).toBe(90);
    expect(FLOW_WRAP_START_X).toBeGreaterThan(0);
    expect(FLOW_WRAP_START_Y).toBeGreaterThan(0);
  });

  it('exposes a numeric formula fallback value of zero', () => {
    expect(FORMULA_FALLBACK_VALUE).toBe(0);
    expect(typeof FORMULA_FALLBACK_VALUE).toBe('number');
  });

  it('exposes wrap/spacing layout constants', () => {
    expect(MIN_HORIZONTAL_NODE_GAP).toBe(420);
    expect(WRAP_ROW_GAP).toBe(190);
    expect(WRAP_AFTER_COLUMNS).toBe(6);
    expect(Number.isInteger(WRAP_AFTER_COLUMNS)).toBe(true);
  });
});

describe('DEFAULT_FLOW', () => {
  it('is an empty, named, versioned flow shape', () => {
    expect(DEFAULT_FLOW).toEqual({
      nodes: [],
      edges: [],
      name: 'Untitled Flow',
      description: '',
      version: '1',
    });
  });

  it('starts with empty node and edge collections', () => {
    expect(Array.isArray(DEFAULT_FLOW.nodes)).toBe(true);
    expect(Array.isArray(DEFAULT_FLOW.edges)).toBe(true);
    expect(DEFAULT_FLOW.nodes).toHaveLength(0);
    expect(DEFAULT_FLOW.edges).toHaveLength(0);
  });
});

describe('SOURCE_HANDLE_LABELS', () => {
  it('maps each boolean/approval handle key to a human label', () => {
    expect(SOURCE_HANDLE_LABELS).toEqual({
      true: 'True',
      false: 'False',
      approved: 'Approve',
      rejected: 'Reject',
    });
  });

  it('resolves individual handle labels', () => {
    expect(SOURCE_HANDLE_LABELS.true).toBe('True');
    expect(SOURCE_HANDLE_LABELS.false).toBe('False');
    expect(SOURCE_HANDLE_LABELS.approved).toBe('Approve');
    expect(SOURCE_HANDLE_LABELS.rejected).toBe('Reject');
  });
});

describe('BRANCH_SOURCE_HANDLE_MAP', () => {
  it('describes if_else branch handles and validity set', () => {
    const ifElse = BRANCH_SOURCE_HANDLE_MAP.if_else;
    expect(ifElse.right).toBe('true');
    expect(ifElse.bottom).toBe('false');
    expect(ifElse.valid).toBeInstanceOf(Set);
    expect(ifElse.valid.has('true')).toBe(true);
    expect(ifElse.valid.has('false')).toBe(true);
    expect(ifElse.valid.has('approved')).toBe(false);
    expect(ifElse.valid.size).toBe(2);
  });

  it('describes human_approval branch handles and validity set', () => {
    const approval = BRANCH_SOURCE_HANDLE_MAP.human_approval;
    expect(approval.right).toBe('approved');
    expect(approval.bottom).toBe('rejected');
    expect(approval.valid).toBeInstanceOf(Set);
    expect(approval.valid.has('approved')).toBe(true);
    expect(approval.valid.has('rejected')).toBe(true);
    expect(approval.valid.has('true')).toBe(false);
    expect(approval.valid.size).toBe(2);
  });

  it('only exposes the two known branch node types', () => {
    expect(Object.keys(BRANCH_SOURCE_HANDLE_MAP).sort()).toEqual([
      'human_approval',
      'if_else',
    ]);
  });
});

describe('handle Sets', () => {
  it('BRANCH_SOURCE_HANDLES contains every branch outcome handle', () => {
    expect(BRANCH_SOURCE_HANDLES).toBeInstanceOf(Set);
    ['true', 'false', 'approved', 'rejected'].forEach((h) =>
      expect(BRANCH_SOURCE_HANDLES.has(h)).toBe(true),
    );
    expect(BRANCH_SOURCE_HANDLES.has('source')).toBe(false);
    expect(BRANCH_SOURCE_HANDLES.size).toBe(4);
  });

  it('AUTO_SOURCE_HANDLES enumerates directional source handles', () => {
    expect(AUTO_SOURCE_HANDLES).toBeInstanceOf(Set);
    ['source', 'source-left', 'source-top', 'source-bottom'].forEach((h) =>
      expect(AUTO_SOURCE_HANDLES.has(h)).toBe(true),
    );
    expect(AUTO_SOURCE_HANDLES.has('target')).toBe(false);
    expect(AUTO_SOURCE_HANDLES.size).toBe(4);
  });

  it('AUTO_TARGET_HANDLES enumerates directional target handles', () => {
    expect(AUTO_TARGET_HANDLES).toBeInstanceOf(Set);
    ['target', 'target-right', 'target-top', 'target-bottom'].forEach((h) =>
      expect(AUTO_TARGET_HANDLES.has(h)).toBe(true),
    );
    expect(AUTO_TARGET_HANDLES.has('source')).toBe(false);
    expect(AUTO_TARGET_HANDLES.size).toBe(4);
  });

  it('keeps branch, source, and target handle sets disjoint', () => {
    for (const h of BRANCH_SOURCE_HANDLES) {
      expect(AUTO_SOURCE_HANDLES.has(h)).toBe(false);
      expect(AUTO_TARGET_HANDLES.has(h)).toBe(false);
    }
    for (const h of AUTO_SOURCE_HANDLES) {
      expect(AUTO_TARGET_HANDLES.has(h)).toBe(false);
    }
  });
});

describe('module surface', () => {
  it('exports all expected named members', () => {
    expect(Object.keys(constants).sort()).toEqual(
      [
        'AUTO_SOURCE_HANDLES',
        'AUTO_TARGET_HANDLES',
        'BRANCH_SOURCE_HANDLES',
        'BRANCH_SOURCE_HANDLE_MAP',
        'DEFAULT_FLOW',
        'FLOW_INITIAL_FIT_MIN_ZOOM',
        'FLOW_MIN_ZOOM',
        'FLOW_WRAP_START_X',
        'FLOW_WRAP_START_Y',
        'FORMULA_FALLBACK_VALUE',
        'LOCAL_STORAGE_KEY',
        'MIN_HORIZONTAL_NODE_GAP',
        'SNAP_GRID',
        'SOURCE_HANDLE_LABELS',
        'WRAP_AFTER_COLUMNS',
        'WRAP_ROW_GAP',
      ].sort(),
    );
  });
});
