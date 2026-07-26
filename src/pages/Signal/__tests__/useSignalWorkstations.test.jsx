import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  workstations: vi.fn(),
  createWorkstation: vi.fn(),
  updateWorkstation: vi.fn(),
  deleteWorkstation: vi.fn(),
  incidents: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    workstations: (...a) => mocks.workstations(...a),
    createWorkstation: (...a) => mocks.createWorkstation(...a),
    updateWorkstation: (...a) => mocks.updateWorkstation(...a),
    deleteWorkstation: (...a) => mocks.deleteWorkstation(...a),
    incidents: (...a) => mocks.incidents(...a),
  },
}));

vi.mock('sonner', () => ({ toast: { error: (...a) => mocks.toastError(...a) } }));

import {
  projectServerWorkstations,
  synthesizeWorkstations,
  useSignalWorkstations,
} from '../hooks/useSignalWorkstations';

const SOURCES = [
  { key: 'fluentbit', enabled: true, has_token: true, accepted: 3, instance_count: 2 },
  { key: 'grafana', enabled: true, has_secret: true, accepted: 1 },
];

describe('useSignalWorkstations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.incidents.mockResolvedValue({ incidents: [] });
    mocks.createWorkstation.mockResolvedValue({});
    mocks.updateWorkstation.mockResolvedValue({});
    mocks.deleteWorkstation.mockResolvedValue({});
  });
  afterEach(() => vi.restoreAllMocks());

  it('flips to server mode when the probe returns the {workstations:[…]} envelope', async () => {
    mocks.workstations.mockResolvedValue({
      workstations: [
        { id: 'default', name: 'stg01 · aziron-mesh', labels: {}, instances: [] },
        { id: 'ws-team', name: 'team', labels: { app: 'mesh' }, instances: [] },
      ],
    });
    const { result } = renderHook(() => useSignalWorkstations({ sources: SOURCES, overview: {} }));

    await waitFor(() => expect(result.current.apiAvailable).toBe(true));
    const ids = result.current.workstations.map((w) => w.id);
    expect(ids).toContain('default');
    expect(ids).toContain('ws-team');
    // Server-persisted rows are never flagged local (no 'local' badge on any).
    expect(result.current.workstations.every((w) => !w.local)).toBe(true);
    // uc-* seeded workstations are auto-created via POST when missing server-side.
    await waitFor(() => expect(mocks.createWorkstation).toHaveBeenCalled());
    const createdIds = mocks.createWorkstation.mock.calls.map((c) => c[0].id).sort();
    expect(createdIds).toEqual(['uc-a', 'uc-b', 'uc-c']);
  });

  it('creates through the API in server mode', async () => {
    mocks.workstations.mockResolvedValue({
      workstations: [{ id: 'default', name: 'default', labels: {}, instances: [] }],
    });
    const { result } = renderHook(() => useSignalWorkstations({ sources: SOURCES, overview: {} }));
    await waitFor(() => expect(result.current.apiAvailable).toBe(true));

    let outcome;
    await act(async () => {
      outcome = await result.current.createWorkstation({
        name: 'Prod EU',
        labels: { environment: 'prod', region: 'eu-west-1' },
      });
    });
    expect(outcome).toEqual({ id: 'ws-prod-eu' });
    expect(mocks.createWorkstation).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'ws-prod-eu',
        name: 'Prod EU',
        labels: { environment: 'prod', region: 'eu-west-1' },
      })
    );
  });

  it('blocks mutating the default workstation and surfaces the error', async () => {
    mocks.workstations.mockResolvedValue({
      workstations: [{ id: 'default', name: 'default', labels: {}, instances: [] }],
    });
    const { result } = renderHook(() => useSignalWorkstations({ sources: SOURCES, overview: {} }));
    await waitFor(() => expect(result.current.apiAvailable).toBe(true));

    await act(async () => {
      await result.current.renameWorkstation('default', 'nope');
      await result.current.archiveWorkstation('default');
    });
    expect(mocks.updateWorkstation).not.toHaveBeenCalled();
    expect(mocks.deleteWorkstation).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalled();
  });

  it('falls back to the offline synthesis when the probe fails', async () => {
    mocks.workstations.mockRejectedValue(new Error('404'));
    const { result } = renderHook(() => useSignalWorkstations({ sources: SOURCES, overview: {} }));
    await waitFor(() => expect(result.current.apiAvailable).toBe(false));
    const ids = result.current.workstations.map((w) => w.id);
    expect(ids[0]).toBe('default');
    expect(ids).toEqual(expect.arrayContaining(['uc-a', 'uc-b', 'uc-c']));
    expect(mocks.createWorkstation).not.toHaveBeenCalled();
  });
});

describe('projectServerWorkstations', () => {
  it('marks uc-* rows seeded with scope and never flags rows local', () => {
    const rows = projectServerWorkstations(
      [
        { id: 'default', name: 'default', labels: {}, instances: [] },
        { id: 'uc-a', name: 'uc-a', labels: { usecase: 'uc-a' }, instances: [] },
        {
          id: 'ws-x',
          name: 'x',
          labels: {},
          instances: [{ source: 'grafana', instance: 'default' }],
        },
      ],
      { sources: SOURCES, overview: { open_incidents: 2 }, incidents: [] }
    );
    const byId = Object.fromEntries(rows.map((w) => [w.id, w]));
    expect(byId['default'].stats.incidents).toBe(2);
    expect(byId['uc-a'].seeded).toBe(true);
    expect(byId['uc-a'].sources).toEqual(['grafana', 'fluentbit', 'eks']);
    expect(rows.every((w) => w.server && !w.local)).toBe(true);
  });
});

describe('synthesizeWorkstations (offline)', () => {
  it('flags localStorage drafts as local', () => {
    const rows = synthesizeWorkstations({
      sources: SOURCES,
      overview: {},
      incidents: [],
      custom: [{ id: 'ws-draft', name: 'draft', labels: {} }],
    });
    const draft = rows.find((w) => w.id === 'ws-draft');
    expect(draft.local).toBe(true);
    expect(rows.find((w) => w.id === 'default').local).toBeFalsy();
  });
});
