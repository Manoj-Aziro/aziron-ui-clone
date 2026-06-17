import { renderHook, act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  getFlowsMock,
  deleteFlowMock,
  publishFlowMock,
  unpublishFlowMock,
  navigateMock,
  clearAgentSelectionMock,
  toastMock,
  selectedAgentRef,
} = vi.hoisted(() => ({
  getFlowsMock: vi.fn(),
  deleteFlowMock: vi.fn(),
  publishFlowMock: vi.fn(),
  unpublishFlowMock: vi.fn(),
  navigateMock: vi.fn(),
  clearAgentSelectionMock: vi.fn(),
  toastMock: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
  selectedAgentRef: { current: null },
}));

vi.mock('@/services/apiService', () => ({
  __esModule: true,
  getFlows: getFlowsMock,
  deleteFlow: deleteFlowMock,
  publishFlow: publishFlowMock,
  unpublishFlow: unpublishFlowMock,
}));

vi.mock('react-router-dom', () => ({
  __esModule: true,
  useNavigate: () => navigateMock,
}));

vi.mock('react-i18next', () => {
  // Stable t reference so the [t]-dependent fetch effect runs only once.
  const t = (key, opts) => {
    if (opts?.defaultValue) return opts.defaultValue;
    if (opts?.name) return `${key}:${opts.name}`;
    return key;
  };
  return {
    __esModule: true,
    useTranslation: () => ({ t }),
  };
});

vi.mock('sonner', () => ({
  __esModule: true,
  toast: toastMock,
}));

vi.mock('@/components/app-layout', () => ({
  __esModule: true,
  useAgentSidebar: () => ({
    selectedAgent: selectedAgentRef.current,
    clearAgentSelection: clearAgentSelectionMock,
  }),
}));

// Use the real normalizers + useFlowListFilters for natural integration coverage.

import { useFlowsPage } from '../useFlowsPage';

const flowFixture = (overrides = {}) => ({
  id: 'flow-1',
  name: 'My Flow',
  description: 'A flow description',
  latest_version: 2,
  latestVersion: 2,
  version: 1,
  visibility: 'private',
  ...overrides,
});

const renderFlowsPage = async () => {
  const utils = renderHook(() => useFlowsPage());
  await waitFor(() => expect(utils.result.current.loading).toBe(false));
  return utils;
};

beforeEach(() => {
  vi.clearAllMocks();
  selectedAgentRef.current = null;
  getFlowsMock.mockResolvedValue({
    data: {
      items: [],
      metadata: null,
    },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useFlowsPage - list load', () => {
  it('starts in a loading state', () => {
    getFlowsMock.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useFlowsPage());
    expect(result.current.loading).toBe(true);
    expect(result.current.error).toBeNull();
    expect(result.current.hasFlows).toBe(false);
  });

  it('loads flows and exposes filter-derived state on success', async () => {
    const flows = [
      flowFixture({ id: 'f1', name: 'Alpha', visibility: 'public' }),
      flowFixture({ id: 'f2', name: 'Beta', visibility: 'private' }),
      flowFixture({ id: 'f3', name: 'Gamma', visibility: 'private', status: 'error' }),
    ];
    getFlowsMock.mockResolvedValue({
      data: {
        items: flows,
        metadata: {
          total_items: 3,
          total_public_flows: 1,
          total_private_flows: 2,
          flows_execution_in_failed_count: 1,
        },
      },
    });

    const { result } = await renderFlowsPage();

    expect(getFlowsMock).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
    expect(result.current.hasFlows).toBe(true);
    expect(result.current.total).toBe(3);
    expect(result.current.publicN).toBe(1);
    expect(result.current.privateN).toBe(2);
    expect(result.current.errorN).toBe(1);
    expect(result.current.filteredFlows).toHaveLength(3);
  });

  it('sets error message from Error instance on fetch failure', async () => {
    getFlowsMock.mockRejectedValue(new Error('network down'));

    const { result } = await renderFlowsPage();

    expect(result.current.error).toBe('network down');
    expect(result.current.hasFlows).toBe(false);
  });

  it('falls back to translated error when failure is not an Error', async () => {
    getFlowsMock.mockRejectedValue('boom');

    const { result } = await renderFlowsPage();

    expect(result.current.error).toBe('list.error.loadFailed');
  });

  it('does not update state after unmount during fetch', async () => {
    let resolveFetch;
    getFlowsMock.mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve;
      })
    );

    const { result, unmount } = renderHook(() => useFlowsPage());
    expect(result.current.loading).toBe(true);

    unmount();

    await act(async () => {
      resolveFetch({ data: { items: [flowFixture()], metadata: null } });
      await Promise.resolve();
    });

    // No assertion error from state-after-unmount; loading remains true on the
    // detached result snapshot.
    expect(result.current.loading).toBe(true);
  });
});

describe('useFlowsPage - stale agent selection cleanup', () => {
  it('clears agent selection when the selected agent is a flow', async () => {
    selectedAgentRef.current = { id: 'agent-1', isFlow: true };

    await renderFlowsPage();

    expect(clearAgentSelectionMock).toHaveBeenCalled();
  });

  it('does not clear agent selection for non-flow agents', async () => {
    selectedAgentRef.current = { id: 'agent-1', isFlow: false };

    await renderFlowsPage();

    expect(clearAgentSelectionMock).not.toHaveBeenCalled();
  });
});

describe('useFlowsPage - navigation handlers', () => {
  it('navigates to create flow', async () => {
    const { result } = await renderFlowsPage();

    act(() => result.current.handleCreateFlow());

    expect(navigateMock).toHaveBeenCalledWith('/create-flow');
  });

  it('opens a flow with a summary payload', async () => {
    const { result } = await renderFlowsPage();
    const flow = flowFixture({ id: 'open-1' });

    act(() => result.current.handleOpenFlow(flow));

    expect(navigateMock).toHaveBeenCalledWith('/flows/open-1', {
      state: {
        flowData: {
          id: 'open-1',
          name: flow.name,
          description: flow.description,
          latest_version: flow.latest_version,
          latestVersion: flow.latestVersion,
          version: flow.version,
        },
        from: 'flows',
      },
    });
  });

  it('edits a flow with edit page mode', async () => {
    const { result } = await renderFlowsPage();
    const flow = flowFixture({ id: 'edit-1' });

    act(() => result.current.handleEditFlow(flow));

    expect(navigateMock).toHaveBeenCalledWith('/flows/edit-1', {
      state: { flowData: expect.objectContaining({ id: 'edit-1' }), pageMode: 'edit', from: 'flows' },
    });
  });

  it('shows a coming-soon toast when forking a flow', async () => {
    const { result } = await renderFlowsPage();

    act(() => result.current.handleForkFlow({ name: 'Forkable' }));

    expect(toastMock.info).toHaveBeenCalledWith('Fork flow: Forkable (Coming soon)');
  });
});

describe('useFlowsPage - delete state machine', () => {
  it('stages a flow for deletion', async () => {
    const { result } = await renderFlowsPage();
    const flow = flowFixture({ id: 'del-1' });

    act(() => result.current.handleDeleteFlow(flow));

    expect(result.current.flowPendingDelete).toEqual(flow);
  });

  it('confirms deletion, removes the flow and shows success toast', async () => {
    getFlowsMock.mockResolvedValue({
      data: {
        items: [flowFixture({ id: 'del-1', name: 'Doomed' }), flowFixture({ id: 'keep-1' })],
        metadata: null,
      },
    });
    deleteFlowMock.mockResolvedValue({});

    const { result } = await renderFlowsPage();

    act(() => result.current.handleDeleteFlow(flowFixture({ id: 'del-1', name: 'Doomed' })));

    await act(async () => {
      await result.current.handleConfirmDeleteFlow();
    });

    expect(deleteFlowMock).toHaveBeenCalledWith('del-1');
    expect(result.current.filteredFlows.map((f) => f.id)).toEqual(['keep-1']);
    expect(result.current.flowPendingDelete).toBeNull();
    expect(result.current.deletingFlowId).toBeNull();
    expect(toastMock.success).toHaveBeenCalledWith('deleteDialog.success:Doomed');
  });

  it('uses default flow name when deleting a flow without a name', async () => {
    getFlowsMock.mockResolvedValue({
      data: { items: [flowFixture({ id: 'del-2', name: undefined })], metadata: null },
    });
    deleteFlowMock.mockResolvedValue({});

    const { result } = await renderFlowsPage();

    act(() => result.current.handleDeleteFlow({ id: 'del-2' }));
    await act(async () => {
      await result.current.handleConfirmDeleteFlow();
    });

    expect(toastMock.success).toHaveBeenCalledWith('deleteDialog.success:deleteDialog.defaultFlowName');
  });

  it('returns early from confirm when no flow is pending', async () => {
    const { result } = await renderFlowsPage();

    await act(async () => {
      await result.current.handleConfirmDeleteFlow();
    });

    expect(deleteFlowMock).not.toHaveBeenCalled();
  });

  it('shows an error toast (Error message) when deletion fails', async () => {
    getFlowsMock.mockResolvedValue({
      data: { items: [flowFixture({ id: 'del-3' })], metadata: null },
    });
    deleteFlowMock.mockRejectedValue(new Error('cannot delete'));

    const { result } = await renderFlowsPage();

    act(() => result.current.handleDeleteFlow(flowFixture({ id: 'del-3' })));
    await act(async () => {
      await result.current.handleConfirmDeleteFlow();
    });

    expect(toastMock.error).toHaveBeenCalledWith('cannot delete');
    expect(result.current.deletingFlowId).toBeNull();
  });

  it('falls back to translated error when deletion fails with non-Error', async () => {
    getFlowsMock.mockResolvedValue({
      data: { items: [flowFixture({ id: 'del-4' })], metadata: null },
    });
    deleteFlowMock.mockRejectedValue('plain string');

    const { result } = await renderFlowsPage();

    act(() => result.current.handleDeleteFlow(flowFixture({ id: 'del-4' })));
    await act(async () => {
      await result.current.handleConfirmDeleteFlow();
    });

    expect(toastMock.error).toHaveBeenCalledWith('deleteDialog.error');
  });

  it('clears pending delete when the dialog closes while idle', async () => {
    const { result } = await renderFlowsPage();

    act(() => result.current.handleDeleteFlow(flowFixture({ id: 'del-5' })));
    expect(result.current.flowPendingDelete).not.toBeNull();

    act(() => result.current.handleDeleteDialogOpenChange(false));
    expect(result.current.flowPendingDelete).toBeNull();
  });

  it('keeps pending delete when the dialog is opened', async () => {
    const { result } = await renderFlowsPage();

    act(() => result.current.handleDeleteFlow(flowFixture({ id: 'del-6' })));
    act(() => result.current.handleDeleteDialogOpenChange(true));

    expect(result.current.flowPendingDelete).not.toBeNull();
  });
});

describe('useFlowsPage - publish state machine', () => {
  it('stages a flow for publishing', async () => {
    const { result } = await renderFlowsPage();
    const flow = flowFixture({ id: 'pub-1' });

    act(() => result.current.handlePublishFlow(flow));

    expect(result.current.flowPendingPublish).toEqual(flow);
  });

  it('confirms publishing and marks the flow public', async () => {
    getFlowsMock.mockResolvedValue({
      data: { items: [flowFixture({ id: 'pub-1', name: 'Publishable', visibility: 'private' })], metadata: null },
    });
    publishFlowMock.mockResolvedValue({});

    const { result } = await renderFlowsPage();

    act(() => result.current.handlePublishFlow(flowFixture({ id: 'pub-1', name: 'Publishable' })));
    await act(async () => {
      await result.current.handleConfirmPublishFlow(3);
    });

    expect(publishFlowMock).toHaveBeenCalledWith('pub-1', { version_number: 3 });
    expect(result.current.filteredFlows[0].visibility).toBe('public');
    expect(result.current.flowPendingPublish).toBeNull();
    expect(toastMock.success).toHaveBeenCalledWith('publishDialog.success:Publishable');
  });

  it('uses default publish name when flow lacks a name', async () => {
    publishFlowMock.mockResolvedValue({});
    const { result } = await renderFlowsPage();

    act(() => result.current.handlePublishFlow({ id: 'pub-2' }));
    await act(async () => {
      await result.current.handleConfirmPublishFlow(1);
    });

    expect(toastMock.success).toHaveBeenCalledWith('publishDialog.success:publishDialog.defaultName');
  });

  it('returns early from confirm publish when nothing is pending', async () => {
    const { result } = await renderFlowsPage();

    await act(async () => {
      await result.current.handleConfirmPublishFlow(1);
    });

    expect(publishFlowMock).not.toHaveBeenCalled();
  });

  it('rethrows and toasts an Error when publishing fails', async () => {
    publishFlowMock.mockRejectedValue(new Error('publish failed'));
    const { result } = await renderFlowsPage();

    act(() => result.current.handlePublishFlow(flowFixture({ id: 'pub-3' })));

    await act(async () => {
      await expect(result.current.handleConfirmPublishFlow(1)).rejects.toThrow('publish failed');
    });

    expect(toastMock.error).toHaveBeenCalledWith('publish failed');
    expect(result.current.publishingFlowId).toBeNull();
  });

  it('falls back to translated publish error for non-Error rejections', async () => {
    publishFlowMock.mockRejectedValue('nope');
    const { result } = await renderFlowsPage();

    act(() => result.current.handlePublishFlow(flowFixture({ id: 'pub-4' })));

    await act(async () => {
      await expect(result.current.handleConfirmPublishFlow(1)).rejects.toBe('nope');
    });

    expect(toastMock.error).toHaveBeenCalledWith('publishDialog.error');
  });

  it('clears pending publish when the dialog closes while idle', async () => {
    const { result } = await renderFlowsPage();

    act(() => result.current.handlePublishFlow(flowFixture({ id: 'pub-5' })));
    act(() => result.current.handlePublishDialogOpenChange(false));

    expect(result.current.flowPendingPublish).toBeNull();
  });

  it('keeps pending publish when the dialog opens', async () => {
    const { result } = await renderFlowsPage();

    act(() => result.current.handlePublishFlow(flowFixture({ id: 'pub-6' })));
    act(() => result.current.handlePublishDialogOpenChange(true));

    expect(result.current.flowPendingPublish).not.toBeNull();
  });
});

describe('useFlowsPage - unpublish state machine', () => {
  it('stages a flow for unpublishing', async () => {
    const { result } = await renderFlowsPage();
    const flow = flowFixture({ id: 'unpub-1' });

    act(() => result.current.handleUnpublishFlow(flow));

    expect(result.current.flowPendingUnpublish).toEqual(flow);
  });

  it('confirms unpublishing and marks the flow private', async () => {
    getFlowsMock.mockResolvedValue({
      data: { items: [flowFixture({ id: 'unpub-1', name: 'Unpub', visibility: 'public' })], metadata: null },
    });
    unpublishFlowMock.mockResolvedValue({});

    const { result } = await renderFlowsPage();

    act(() => result.current.handleUnpublishFlow(flowFixture({ id: 'unpub-1', name: 'Unpub' })));
    await act(async () => {
      await result.current.handleConfirmUnpublishFlow();
    });

    expect(unpublishFlowMock).toHaveBeenCalledWith('unpub-1');
    expect(result.current.filteredFlows[0].visibility).toBe('private');
    expect(result.current.flowPendingUnpublish).toBeNull();
    expect(toastMock.success).toHaveBeenCalledWith('unpublishDialog.success:Unpub');
  });

  it('uses default unpublish name when flow lacks a name', async () => {
    unpublishFlowMock.mockResolvedValue({});
    const { result } = await renderFlowsPage();

    act(() => result.current.handleUnpublishFlow({ id: 'unpub-2' }));
    await act(async () => {
      await result.current.handleConfirmUnpublishFlow();
    });

    expect(toastMock.success).toHaveBeenCalledWith(
      'unpublishDialog.success:unpublishDialog.defaultName'
    );
  });

  it('returns early from confirm unpublish when nothing is pending', async () => {
    const { result } = await renderFlowsPage();

    await act(async () => {
      await result.current.handleConfirmUnpublishFlow();
    });

    expect(unpublishFlowMock).not.toHaveBeenCalled();
  });

  it('rethrows and toasts an Error when unpublishing fails', async () => {
    unpublishFlowMock.mockRejectedValue(new Error('unpublish failed'));
    const { result } = await renderFlowsPage();

    act(() => result.current.handleUnpublishFlow(flowFixture({ id: 'unpub-3' })));

    await act(async () => {
      await expect(result.current.handleConfirmUnpublishFlow()).rejects.toThrow('unpublish failed');
    });

    expect(toastMock.error).toHaveBeenCalledWith('unpublish failed');
    expect(result.current.publishingFlowId).toBeNull();
  });

  it('falls back to translated unpublish error for non-Error rejections', async () => {
    unpublishFlowMock.mockRejectedValue('nope');
    const { result } = await renderFlowsPage();

    act(() => result.current.handleUnpublishFlow(flowFixture({ id: 'unpub-4' })));

    await act(async () => {
      await expect(result.current.handleConfirmUnpublishFlow()).rejects.toBe('nope');
    });

    expect(toastMock.error).toHaveBeenCalledWith('unpublishDialog.error');
  });

  it('clears pending unpublish when the dialog closes while idle', async () => {
    const { result } = await renderFlowsPage();

    act(() => result.current.handleUnpublishFlow(flowFixture({ id: 'unpub-5' })));
    act(() => result.current.handleUnpublishDialogOpenChange(false));

    expect(result.current.flowPendingUnpublish).toBeNull();
  });

  it('keeps pending unpublish when the dialog opens', async () => {
    const { result } = await renderFlowsPage();

    act(() => result.current.handleUnpublishFlow(flowFixture({ id: 'unpub-6' })));
    act(() => result.current.handleUnpublishDialogOpenChange(true));

    expect(result.current.flowPendingUnpublish).not.toBeNull();
  });
});

describe('useFlowsPage - filtering integration', () => {
  it('filters flows by search query and stat filter', async () => {
    getFlowsMock.mockResolvedValue({
      data: {
        items: [
          flowFixture({ id: 'a', name: 'Alpha', visibility: 'public' }),
          flowFixture({ id: 'b', name: 'Beta', visibility: 'private' }),
        ],
        metadata: null,
      },
    });

    const { result } = await renderFlowsPage();

    expect(result.current.filteredFlows).toHaveLength(2);

    act(() => result.current.setSearchQuery('alpha'));
    await waitFor(() => expect(result.current.filteredFlows).toHaveLength(1));
    expect(result.current.filteredFlows[0].id).toBe('a');

    act(() => result.current.setSearchQuery(''));
    act(() => result.current.toggleStatFilter('public'));
    await waitFor(() => expect(result.current.statFilter).toBe('public'));
    expect(result.current.filteredFlows.map((f) => f.id)).toEqual(['a']);

    // toggling the same filter again clears it
    act(() => result.current.toggleStatFilter('public'));
    await waitFor(() => expect(result.current.statFilter).toBeNull());
  });
});
