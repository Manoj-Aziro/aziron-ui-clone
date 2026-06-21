import { describe, expect, it, vi } from 'vitest';

vi.mock('@/services/canvasApiService', () => ({
  canvasApi: {
    startStudioSession: vi.fn(),
    getActiveFlowRun: vi.fn(),
    getAppStatus: vi.fn(),
  },
}));

import reducer, { loadActiveFlowRun } from '../canvasStudioSlice';

const initial = () => reducer(undefined, { type: '@@INIT' });

describe('canvasStudioSlice flow lookup state', () => {
  it('tracks active-flow lookup completion and adopts active flow runs', () => {
    let state = initial();

    state = reducer(state, loadActiveFlowRun.pending('req-1', 'project-1'));
    expect(state.flowLookupPending).toBe(true);
    expect(state.flowLookupComplete).toBe(false);

    state = reducer(
      state,
      loadActiveFlowRun.fulfilled(
        { flow_run_id: 'flow-1', status: 'running', title: 'Build' },
        'req-1',
        'project-1'
      )
    );
    expect(state.flowLookupPending).toBe(false);
    expect(state.flowLookupComplete).toBe(true);
    expect(state.flowRunId).toBe('flow-1');
    expect(state.flowStatus).toBe('running');
  });

  it('marks lookup complete when no active flow is found', () => {
    let state = reducer(initial(), loadActiveFlowRun.pending('req-1', 'project-1'));

    state = reducer(state, loadActiveFlowRun.fulfilled(null, 'req-1', 'project-1'));

    expect(state.flowLookupPending).toBe(false);
    expect(state.flowLookupComplete).toBe(true);
    expect(state.flowRunId).toBeNull();
  });

  it('marks lookup complete on lookup failure so completed projects can reconnect', () => {
    let state = reducer(initial(), loadActiveFlowRun.pending('req-1', 'project-1'));

    state = reducer(state, loadActiveFlowRun.rejected(new Error('failed'), 'req-1', 'project-1'));

    expect(state.flowLookupPending).toBe(false);
    expect(state.flowLookupComplete).toBe(true);
  });
});
