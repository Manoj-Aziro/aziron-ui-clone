import { describe, it, expect } from 'vitest';
import { LOCAL_STORAGE_KEY, SNAP_GRID } from '../constants';

describe('flow-builder storage constants', () => {
  it('exports the expected local storage key', () => {
    expect(LOCAL_STORAGE_KEY).toBe('jira-issue-analyser-flow');
  });

  it('exports the expected snap grid', () => {
    expect(SNAP_GRID).toEqual([24, 24]);
  });
});
