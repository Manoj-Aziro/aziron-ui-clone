import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

// --- Mocks ---------------------------------------------------------------
const setHeaderRightContent = vi.fn();
const setBreadcrumbOverride = vi.fn();

vi.mock('@/components/app-layout', () => ({
  useHeaderActions: () => ({
    setHeaderRightContent,
    setBreadcrumbOverride,
  }),
}));

vi.mock('@/components/flow-builder/comp/FlowBuilderHeaderActions', () => ({
  FlowBuilderHeaderActions: (props) => (
    <div data-testid="header-actions" data-props={JSON.stringify({
      hasConfig: !!props.flowHeaderConfig,
      isBuilderChatSidebarOpen: props.isBuilderChatSidebarOpen,
    })} />
  ),
  FlowBuilderBreadcrumbNode: (props) => (
    <div data-testid="breadcrumb-node" data-has-config={!!props.flowHeaderConfig} />
  ),
}));

import { useFlowBuilderHeaderActions } from '../useFlowBuilderHeaderActions';

beforeEach(() => {
  setHeaderRightContent.mockClear();
  setBreadcrumbOverride.mockClear();
});

describe('useFlowBuilderHeaderActions', () => {
  it('clears header content/breadcrumb when not in builder view', () => {
    renderHook(() =>
      useFlowBuilderHeaderActions({
        isBuilderView: false,
        flowHeaderConfig: { name: 'x' },
        isBuilderChatSidebarOpen: false,
        onToggleBuilderSidebar: vi.fn(),
      })
    );

    expect(setHeaderRightContent).toHaveBeenCalledWith(null);
    expect(setBreadcrumbOverride).toHaveBeenCalledWith(null);
  });

  it('clears header content/breadcrumb when flowHeaderConfig is missing', () => {
    renderHook(() =>
      useFlowBuilderHeaderActions({
        isBuilderView: true,
        flowHeaderConfig: null,
        isBuilderChatSidebarOpen: false,
        onToggleBuilderSidebar: vi.fn(),
      })
    );

    expect(setHeaderRightContent).toHaveBeenCalledWith(null);
    expect(setBreadcrumbOverride).toHaveBeenCalledWith(null);
  });

  it('sets header right content and breadcrumb override when in builder view with config', () => {
    const onToggle = vi.fn();
    const flowHeaderConfig = { name: 'Flow A', id: '42' };

    const { result } = renderHook(() =>
      useFlowBuilderHeaderActions({
        isBuilderView: true,
        flowHeaderConfig,
        isBuilderChatSidebarOpen: true,
        onToggleBuilderSidebar: onToggle,
      })
    );

    // Hook returns an empty object
    expect(result.current).toEqual({});

    // setHeaderRightContent called with a FlowBuilderHeaderActions element
    expect(setHeaderRightContent).toHaveBeenCalledTimes(1);
    const headerArg = setHeaderRightContent.mock.calls[0][0];
    expect(React.isValidElement(headerArg)).toBe(true);
    expect(headerArg.props.flowHeaderConfig).toBe(flowHeaderConfig);
    expect(headerArg.props.isBuilderChatSidebarOpen).toBe(true);
    expect(headerArg.props.onToggleBuilderSidebar).toBe(onToggle);

    // setBreadcrumbOverride called with { node: <FlowBuilderBreadcrumbNode/> }
    expect(setBreadcrumbOverride).toHaveBeenCalledTimes(1);
    const breadcrumbArg = setBreadcrumbOverride.mock.calls[0][0];
    expect(breadcrumbArg).toHaveProperty('node');
    expect(React.isValidElement(breadcrumbArg.node)).toBe(true);
    expect(breadcrumbArg.node.props.flowHeaderConfig).toBe(flowHeaderConfig);
  });

  it('runs cleanup (sets null) on unmount after being active', () => {
    const { unmount } = renderHook(() =>
      useFlowBuilderHeaderActions({
        isBuilderView: true,
        flowHeaderConfig: { name: 'Flow B' },
        isBuilderChatSidebarOpen: false,
        onToggleBuilderSidebar: vi.fn(),
      })
    );

    setHeaderRightContent.mockClear();
    setBreadcrumbOverride.mockClear();

    unmount();

    // Cleanup function resets both to null
    expect(setHeaderRightContent).toHaveBeenCalledWith(null);
    expect(setBreadcrumbOverride).toHaveBeenCalledWith(null);
  });

  it('re-runs effect when dependencies change (active -> inactive)', () => {
    const { rerender } = renderHook(
      (props) => useFlowBuilderHeaderActions(props),
      {
        initialProps: {
          isBuilderView: true,
          flowHeaderConfig: { name: 'Flow C' },
          isBuilderChatSidebarOpen: false,
          onToggleBuilderSidebar: vi.fn(),
        },
      }
    );

    // Initially active -> a non-null element was set
    expect(setHeaderRightContent).toHaveBeenCalledTimes(1);
    expect(React.isValidElement(setHeaderRightContent.mock.calls[0][0])).toBe(true);

    setHeaderRightContent.mockClear();
    setBreadcrumbOverride.mockClear();

    // Switch to inactive -> cleanup runs (null) then effect sets null
    rerender({
      isBuilderView: false,
      flowHeaderConfig: { name: 'Flow C' },
      isBuilderChatSidebarOpen: false,
      onToggleBuilderSidebar: vi.fn(),
    });

    expect(setHeaderRightContent).toHaveBeenCalledWith(null);
    expect(setBreadcrumbOverride).toHaveBeenCalledWith(null);
  });
});
