import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowsPage } from '../useFlowsPage';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  selectedAgent: null,
  clearAgentSelection: vi.fn(),
  getFlows: vi.fn(),
  deleteFlow: vi.fn(),
  publishFlow: vi.fn(),
  unpublishFlow: vi.fn(),
  toastInfo: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  t: (k, opts) => (opts ? `${k}:${opts.name || ''}` : k),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: mocks.t }),
}));

vi.mock('sonner', () => ({
  toast: {
    info: (...a) => mocks.toastInfo(...a),
    success: (...a) => mocks.toastSuccess(...a),
    error: (...a) => mocks.toastError(...a),
  },
}));

vi.mock('@/components/app-layout', () => ({
  useAgentSidebar: () => ({
    selectedAgent: mocks.selectedAgent,
    clearAgentSelection: mocks.clearAgentSelection,
  }),
}));

vi.mock('@/components/flow-builder/normalizers', () => ({
  normalizeFlowsListResponse: vi.fn((res) => ({
    items: res?.items || [],
    metadata: res?.metadata || null,
  })),
}));

vi.mock('@/services/apiService', () => ({
  getFlows: (...a) => mocks.getFlows(...a),
  deleteFlow: (...a) => mocks.deleteFlow(...a),
  publishFlow: (...a) => mocks.publishFlow(...a),
  unpublishFlow: (...a) => mocks.unpublishFlow(...a),
}));

vi.mock('../useFlowListFilters', () => ({
  useFlowListFilters: (flows) => ({ filteredFlows: flows, total: flows.length }),
}));

const sampleFlows = [
  { id: '1', name: 'Flow One', visibility: 'private' },
  { id: '2', name: 'Flow Two', visibility: 'public' },
];

beforeEach(() => {
  mocks.selectedAgent = null;
  mocks.getFlows.mockReset();
  mocks.deleteFlow.mockReset();
  mocks.publishFlow.mockReset();
  mocks.unpublishFlow.mockReset();
});

describe('useFlowsPage', () => {
  it('loads flows on mount', async () => {
    mocks.getFlows.mockResolvedValue({ items: sampleFlows });
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.hasFlows).toBe(true);
    expect(result.current.error).toBeNull();
  });

  it('sets error when fetch fails', async () => {
    mocks.getFlows.mockRejectedValue(new Error('load failed'));
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.error).toBe('load failed'));
  });

  it('clears stale flow agent selection', async () => {
    mocks.selectedAgent = { isFlow: true };
    mocks.getFlows.mockResolvedValue({ items: [] });
    renderHook(() => useFlowsPage());
    await waitFor(() => expect(mocks.clearAgentSelection).toHaveBeenCalled());
  });

  it('navigates for create/open/edit handlers', async () => {
    mocks.getFlows.mockResolvedValue({ items: sampleFlows });
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.handleCreateFlow());
    act(() => result.current.handleOpenFlow(sampleFlows[0]));
    act(() => result.current.handleEditFlow(sampleFlows[0]));
    expect(mocks.navigate).toHaveBeenCalledWith('/create-flow');
    expect(mocks.navigate).toHaveBeenCalledWith('/flows/1', expect.any(Object));
  });

  it('forks a flow with an info toast', async () => {
    mocks.getFlows.mockResolvedValue({ items: sampleFlows });
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.handleForkFlow(sampleFlows[0]));
    expect(mocks.toastInfo).toHaveBeenCalled();
  });

  it('runs the delete state machine', async () => {
    mocks.getFlows.mockResolvedValue({ items: sampleFlows });
    mocks.deleteFlow.mockResolvedValue({});
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.handleDeleteFlow(sampleFlows[0]));
    expect(result.current.flowPendingDelete).toEqual(sampleFlows[0]);

    await act(async () => {
      await result.current.handleConfirmDeleteFlow();
    });
    expect(mocks.deleteFlow).toHaveBeenCalledWith('1');
    expect(mocks.toastSuccess).toHaveBeenCalled();

    act(() => result.current.handleDeleteDialogOpenChange(false));
  });

  it('toasts on delete failure', async () => {
    mocks.getFlows.mockResolvedValue({ items: sampleFlows });
    mocks.deleteFlow.mockRejectedValue(new Error('del fail'));
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.handleDeleteFlow(sampleFlows[0]));
    await act(async () => {
      await result.current.handleConfirmDeleteFlow();
    });
    expect(mocks.toastError).toHaveBeenCalledWith('del fail');
  });

  it('runs the publish state machine', async () => {
    mocks.getFlows.mockResolvedValue({ items: sampleFlows });
    mocks.publishFlow.mockResolvedValue({});
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.handlePublishFlow(sampleFlows[0]));
    expect(result.current.flowPendingPublish).toEqual(sampleFlows[0]);
    await act(async () => {
      await result.current.handleConfirmPublishFlow('2');
    });
    expect(mocks.publishFlow).toHaveBeenCalledWith('1', { version_number: '2' });
    act(() => result.current.handlePublishDialogOpenChange(false));
  });

  it('runs the unpublish state machine', async () => {
    mocks.getFlows.mockResolvedValue({ items: sampleFlows });
    mocks.unpublishFlow.mockResolvedValue({});
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.handleUnpublishFlow(sampleFlows[1]));
    expect(result.current.flowPendingUnpublish).toEqual(sampleFlows[1]);
    await act(async () => {
      await result.current.handleConfirmUnpublishFlow();
    });
    expect(mocks.unpublishFlow).toHaveBeenCalledWith('2');
    act(() => result.current.handleUnpublishDialogOpenChange(false));
  });

  it('rethrows publish failure and toasts', async () => {
    mocks.getFlows.mockResolvedValue({ items: sampleFlows });
    mocks.publishFlow.mockRejectedValue(new Error('pub fail'));
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.handlePublishFlow(sampleFlows[0]));
    await act(async () => {
      await expect(result.current.handleConfirmPublishFlow('1')).rejects.toThrow('pub fail');
    });
    expect(mocks.toastError).toHaveBeenCalledWith('pub fail');
  });

  it('rethrows unpublish failure and toasts', async () => {
    mocks.getFlows.mockResolvedValue({ items: sampleFlows });
    mocks.unpublishFlow.mockRejectedValue(new Error('unpub fail'));
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.handleUnpublishFlow(sampleFlows[1]));
    await act(async () => {
      await expect(result.current.handleConfirmUnpublishFlow()).rejects.toThrow('unpub fail');
    });
    expect(mocks.toastError).toHaveBeenCalledWith('unpub fail');
  });

  it('no-ops confirm handlers without a pending flow', async () => {
    mocks.getFlows.mockResolvedValue({ items: sampleFlows });
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.handleConfirmDeleteFlow();
      await result.current.handleConfirmPublishFlow('1');
      await result.current.handleConfirmUnpublishFlow();
    });
    expect(mocks.deleteFlow).not.toHaveBeenCalled();
    expect(mocks.publishFlow).not.toHaveBeenCalled();
    expect(mocks.unpublishFlow).not.toHaveBeenCalled();
  });

  it('handles null flow in open/edit handlers', async () => {
    mocks.getFlows.mockResolvedValue({ items: sampleFlows });
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(() => {
      act(() => result.current.handleOpenFlow(null));
    }).toThrow();
    expect(() => {
      act(() => result.current.handleEditFlow(null));
    }).toThrow();
  });

  it('uses default-name fallbacks for unnamed flows across state machines', async () => {
    mocks.getFlows.mockResolvedValue({ items: [{ id: '9' }] });
    mocks.deleteFlow.mockResolvedValue({});
    mocks.publishFlow.mockResolvedValue({});
    mocks.unpublishFlow.mockResolvedValue({});
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.loading).toBe(false));

    const unnamed = { id: '9' };
    act(() => result.current.handleDeleteFlow(unnamed));
    await act(async () => {
      await result.current.handleConfirmDeleteFlow();
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      expect.stringContaining('deleteDialog.success')
    );

    act(() => result.current.handlePublishFlow(unnamed));
    await act(async () => {
      await result.current.handleConfirmPublishFlow('1');
    });

    act(() => result.current.handleUnpublishFlow(unnamed));
    await act(async () => {
      await result.current.handleConfirmUnpublishFlow();
    });
    expect(mocks.unpublishFlow).toHaveBeenCalledWith('9');
  });

  it('uses non-Error fallback messages on delete/publish/unpublish failures', async () => {
    mocks.getFlows.mockResolvedValue({ items: sampleFlows });
    mocks.deleteFlow.mockRejectedValue('plain string');
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.handleDeleteFlow(sampleFlows[0]));
    await act(async () => {
      await result.current.handleConfirmDeleteFlow();
    });
    expect(mocks.toastError).toHaveBeenCalledWith('deleteDialog.error');

    mocks.publishFlow.mockRejectedValue('boom');
    act(() => result.current.handlePublishFlow(sampleFlows[0]));
    await act(async () => {
      await expect(result.current.handleConfirmPublishFlow('1')).rejects.toBeTruthy();
    });
    expect(mocks.toastError).toHaveBeenCalledWith('publishDialog.error');

    mocks.unpublishFlow.mockRejectedValue('boom2');
    act(() => result.current.handleUnpublishFlow(sampleFlows[1]));
    await act(async () => {
      await expect(result.current.handleConfirmUnpublishFlow()).rejects.toBeTruthy();
    });
    expect(mocks.toastError).toHaveBeenCalledWith('unpublishDialog.error');
  });

  it('open-change handlers leave pending flow set while an op is running', async () => {
    mocks.getFlows.mockResolvedValue({ items: sampleFlows });
    let resolveDelete;
    mocks.deleteFlow.mockReturnValue(
      new Promise((r) => {
        resolveDelete = r;
      })
    );
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.handleDeleteFlow(sampleFlows[0]));
    let pending;
    act(() => {
      pending = result.current.handleConfirmDeleteFlow();
    });
    await waitFor(() => expect(result.current.deletingFlowId).toBe('1'));
    act(() => result.current.handleDeleteDialogOpenChange(false));
    expect(result.current.flowPendingDelete).not.toBeNull();
    act(() => result.current.handleUnpublishDialogOpenChange(false));
    await act(async () => {
      resolveDelete({});
      await pending;
    });
  });

  it('uses fallback message for non-Error fetch rejection', async () => {
    mocks.getFlows.mockRejectedValue('string error');
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.error).toBe('list.error.loadFailed'));
  });

  it('keeps dialogs open while an operation is in flight', async () => {
    mocks.getFlows.mockResolvedValue({ items: sampleFlows });
    // never resolves -> publishingFlowId stays set
    let resolvePublish;
    mocks.publishFlow.mockReturnValue(
      new Promise((res) => {
        resolvePublish = res;
      })
    );
    const { result } = renderHook(() => useFlowsPage());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.handlePublishFlow(sampleFlows[0]));
    let pending;
    act(() => {
      pending = result.current.handleConfirmPublishFlow('1');
    });
    await waitFor(() => expect(result.current.publishingFlowId).toBe('1'));
    // open-change should be ignored while publishing
    act(() => result.current.handlePublishDialogOpenChange(false));
    expect(result.current.flowPendingPublish).not.toBeNull();
    await act(async () => {
      resolvePublish({});
      await pending;
    });
  });
});
