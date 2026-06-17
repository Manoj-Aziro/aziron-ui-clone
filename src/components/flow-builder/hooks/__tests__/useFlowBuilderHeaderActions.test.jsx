import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useFlowBuilderHeaderActions } from '../useFlowBuilderHeaderActions';

const setHeaderRightContent = vi.fn();
const setBreadcrumbOverride = vi.fn();
vi.mock('@/components/app-layout', () => ({
  useHeaderActions: () => ({ setHeaderRightContent, setBreadcrumbOverride }),
}));
vi.mock('@/components/flow-builder/comp/FlowBuilderHeaderActions', () => ({
  FlowBuilderBreadcrumbNode: () => null,
  FlowBuilderHeaderActions: () => null,
}));

const CONFIG = { onExecuteFlow: () => {} };

describe('useFlowBuilderHeaderActions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('clears header content when not builder view', () => {
    renderHook(() =>
      useFlowBuilderHeaderActions({
        isBuilderView: false,
        flowHeaderConfig: CONFIG,
        isBuilderChatSidebarOpen: false,
        onToggleBuilderSidebar: vi.fn(),
      })
    );
    expect(setHeaderRightContent).toHaveBeenCalledWith(null);
    expect(setBreadcrumbOverride).toHaveBeenCalledWith(null);
  });

  it('clears header content when no flowHeaderConfig', () => {
    renderHook(() =>
      useFlowBuilderHeaderActions({
        isBuilderView: true,
        flowHeaderConfig: null,
        isBuilderChatSidebarOpen: false,
        onToggleBuilderSidebar: vi.fn(),
      })
    );
    expect(setHeaderRightContent).toHaveBeenLastCalledWith(null);
  });

  it('sets header content and breadcrumb when builder view with config', () => {
    renderHook(() =>
      useFlowBuilderHeaderActions({
        isBuilderView: true,
        flowHeaderConfig: CONFIG,
        isBuilderChatSidebarOpen: true,
        onToggleBuilderSidebar: vi.fn(),
      })
    );
    const lastRight = setHeaderRightContent.mock.calls.at(-1)[0];
    expect(lastRight).not.toBeNull();
    const lastBc = setBreadcrumbOverride.mock.calls.at(-1)[0];
    expect(lastBc).toHaveProperty('node');
  });

  it('cleanup clears header content on unmount', () => {
    const { unmount } = renderHook(() =>
      useFlowBuilderHeaderActions({
        isBuilderView: true,
        flowHeaderConfig: CONFIG,
        isBuilderChatSidebarOpen: false,
        onToggleBuilderSidebar: vi.fn(),
      })
    );
    setHeaderRightContent.mockClear();
    setBreadcrumbOverride.mockClear();
    unmount();
    expect(setHeaderRightContent).toHaveBeenCalledWith(null);
    expect(setBreadcrumbOverride).toHaveBeenCalledWith(null);
  });
});
