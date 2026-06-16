import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowVersions } from '../useFlowVersions';

const mocks = vi.hoisted(() => ({
  getFlowVersions: vi.fn(),
  getFlowVersion: vi.fn(),
  dispatch: vi.fn(),
  toastWarning: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/apiService', () => ({
  getFlowVersions: (...a) => mocks.getFlowVersions(...a),
  getFlowVersion: (...a) => mocks.getFlowVersion(...a),
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => mocks.dispatch,
}));

vi.mock('@/redux/slices/flowChatSlice', () => ({
  setFlowExecutionSnapshot: (p) => ({ type: 'snapshot', payload: p }),
}));

vi.mock('sonner', () => ({
  toast: {
    warning: (...a) => mocks.toastWarning(...a),
    error: (...a) => mocks.toastError(...a),
  },
}));

vi.mock('../../normalizers', () => ({
  normalizeFlowVersionOptions: vi.fn((data) =>
    (data?.items || []).map((v) => ({ value: String(v), label: `v${v}` }))
  ),
}));

vi.mock('../../utils', () => ({
  unwrapFlowResponse: vi.fn((p) => p),
}));

const makeArgs = (overrides = {}) => ({
  flowId: 'flow-1',
  selectedVersion: null,
  setSelectedVersion: vi.fn(),
  hydrateFlowData: vi.fn(() => true),
  loadedFlowRawRef: { current: null },
  onSelectedVersionChange: vi.fn(),
  ...overrides,
});

beforeEach(() => {
  mocks.getFlowVersions.mockReset();
  mocks.getFlowVersion.mockReset();
});

describe('useFlowVersions', () => {
  it('clears versions when no flowId', () => {
    const args = makeArgs({ flowId: null });
    const { result } = renderHook(() => useFlowVersions(args));
    expect(result.current.availableVersions).toEqual([]);
  });

  it('fetches and normalizes version options', async () => {
    mocks.getFlowVersions.mockResolvedValue({ data: { items: [3, 2, 1] } });
    const args = makeArgs();
    const { result } = renderHook(() => useFlowVersions(args));
    await waitFor(() => expect(result.current.availableVersions.length).toBe(3));
    expect(args.setSelectedVersion).toHaveBeenCalled();
    expect(args.onSelectedVersionChange).toHaveBeenCalled();
  });

  it('warns and empties versions on fetch error', async () => {
    mocks.getFlowVersions.mockRejectedValue(new Error('nope'));
    const args = makeArgs();
    renderHook(() => useFlowVersions(args));
    await waitFor(() => expect(mocks.toastWarning).toHaveBeenCalled());
  });

  it('refreshVersions triggers a re-fetch', async () => {
    mocks.getFlowVersions.mockResolvedValue({ data: { items: [1] } });
    const args = makeArgs();
    const { result } = renderHook(() => useFlowVersions(args));
    await waitFor(() => expect(mocks.getFlowVersions).toHaveBeenCalledTimes(1));
    act(() => result.current.refreshVersions());
    await waitFor(() => expect(mocks.getFlowVersions).toHaveBeenCalledTimes(2));
  });

  it('handleVersionChange loads and hydrates a version', async () => {
    mocks.getFlowVersions.mockResolvedValue({ data: { items: [1] } });
    mocks.getFlowVersion.mockResolvedValue({ data: { nodes: [{ id: 'n1' }], edges: [] } });
    const args = makeArgs();
    const { result } = renderHook(() => useFlowVersions(args));
    await act(async () => {
      await result.current.handleVersionChange('2');
    });
    expect(mocks.dispatch).toHaveBeenCalled();
    expect(args.hydrateFlowData).toHaveBeenCalled();
    expect(args.setSelectedVersion).toHaveBeenCalledWith('2');
  });

  it('handleVersionChange ignores empty version or missing flowId', async () => {
    const args = makeArgs();
    const { result } = renderHook(() => useFlowVersions(args));
    await act(async () => {
      await result.current.handleVersionChange(null);
    });
    expect(mocks.getFlowVersion).not.toHaveBeenCalled();
  });

  it('handleVersionChange errors when payload lacks full definition', async () => {
    mocks.getFlowVersions.mockResolvedValue({ data: { items: [1] } });
    mocks.getFlowVersion.mockResolvedValue({ data: { nodes: 'not-array' } });
    const args = makeArgs();
    const { result } = renderHook(() => useFlowVersions(args));
    await act(async () => {
      await result.current.handleVersionChange('2');
    });
    expect(mocks.toastError).toHaveBeenCalledWith(
      'Selected version does not include a full flow definition.'
    );
  });

  it('handleVersionChange toasts on fetch failure', async () => {
    mocks.getFlowVersions.mockResolvedValue({ data: { items: [1] } });
    mocks.getFlowVersion.mockRejectedValue(new Error('load failed'));
    const args = makeArgs();
    const { result } = renderHook(() => useFlowVersions(args));
    await act(async () => {
      await result.current.handleVersionChange('2');
    });
    expect(mocks.toastError).toHaveBeenCalledWith('Failed to load selected flow version');
  });

  it('keeps the previous version when it still exists', async () => {
    mocks.getFlowVersions.mockResolvedValue({ data: { items: [3, 2, 1] } });
    const args = makeArgs({ selectedVersion: '2' });
    const { result } = renderHook(() => useFlowVersions(args));
    await waitFor(() => expect(result.current.availableVersions.length).toBe(3));
    // setSelectedVersion is called with an updater; resolve it with previous '2'
    const updater = args.setSelectedVersion.mock.calls.at(-1)[0];
    expect(updater('2')).toBe('2');
    // when previous is gone, falls back to first option
    expect(updater('99')).toBe('3');
  });

  it('does not set a selected version when the list is empty', async () => {
    mocks.getFlowVersions.mockResolvedValue({ data: { items: [] } });
    const args = makeArgs();
    renderHook(() => useFlowVersions(args));
    await waitFor(() => expect(mocks.getFlowVersions).toHaveBeenCalled());
    expect(args.setSelectedVersion).not.toHaveBeenCalled();
  });

  it('tolerates a non-function onSelectedVersionChange', async () => {
    mocks.getFlowVersions.mockResolvedValue({ data: { items: [1] } });
    const args = makeArgs({ onSelectedVersionChange: undefined });
    expect(() => renderHook(() => useFlowVersions(args))).not.toThrow();
    await waitFor(() => expect(mocks.getFlowVersions).toHaveBeenCalled());
  });

  it('does not update selected version when hydrate returns false', async () => {
    mocks.getFlowVersions.mockResolvedValue({ data: { items: [1] } });
    mocks.getFlowVersion.mockResolvedValue({ data: { nodes: [{ id: 'n1' }], edges: [] } });
    const args = makeArgs({ hydrateFlowData: vi.fn(() => false) });
    const { result } = renderHook(() => useFlowVersions(args));
    await act(async () => {
      await result.current.handleVersionChange('2');
    });
    expect(args.setSelectedVersion).not.toHaveBeenCalledWith('2');
  });
});
