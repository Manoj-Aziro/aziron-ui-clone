import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { SidebarRight } from '../sidebar-right';

const onToggleExpandMock = vi.fn();
const onCloseMock = vi.fn();
const onActiveTabChangeMock = vi.fn();

vi.mock('@/components/ui/sidebar', () => ({
  Sidebar: ({ children, ...props }) => <aside {...props}>{children}</aside>,
  SidebarHeader: ({ children }) => <header>{children}</header>,
  useSidebar: () => ({ isMobile: false }),
}));

vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ children }) => <div>{children}</div>,
  TabsList: ({ children }) => <div>{children}</div>,
  TabsTrigger: ({ children }) => <button type="button">{children}</button>,
}));

vi.mock('../flow-builder/comp/FlowBuilderPanels', () => ({
  FlowNodeDetailsSidebar: () => <div>Node Details Content</div>,
}));

vi.mock('../flow-builder/comp/FlowOverview', () => ({
  default: () => <div>Flow Overview Content</div>,
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => vi.fn(),
  useAppSelector: () => false,
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  setSelectedNode: vi.fn((v) => ({ type: 'flowBuilder/setSelectedNode', payload: v })),
  selectIsFlowHydrationLoading: () => false,
}));

describe('SidebarRight', () => {
  it('renders header actions and triggers callbacks', async () => {
    const user = userEvent.setup();

    render(
      <SidebarRight
        headerContent={<span>Panel Header</span>}
        onToggleExpand={onToggleExpandMock}
        onClose={onCloseMock}
      >
        <div>Body</div>
      </SidebarRight>
    );

    expect(screen.getByText('Panel Header')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Expand panel' }));
    await user.click(screen.getByRole('button', { name: 'Close panel' }));

    expect(onToggleExpandMock).toHaveBeenCalled();
    expect(onCloseMock).toHaveBeenCalled();
  });

  it('shows node details content when a node is selected', () => {
    render(
      <SidebarRight
        showHeader={false}
        selectedNode={{ id: 'node-1' }}
        activeTab="node"
        onActiveTabChange={onActiveTabChangeMock}
      >
        <div>Body</div>
      </SidebarRight>
    );

    // activeTab is already "node" so the auto-switch effect does not fire
    expect(onActiveTabChangeMock).not.toHaveBeenCalled();
    expect(screen.getByText('Node Details Content')).toBeInTheDocument();
  });
});
