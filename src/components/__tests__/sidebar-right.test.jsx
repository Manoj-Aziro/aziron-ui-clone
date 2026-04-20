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

vi.mock('../flow-builder/FlowBuilderPanels', () => ({
  FlowNodeDetailsSidebar: () => <div>Node Details Content</div>,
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

  it('switches to node tab when selected node is provided', () => {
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

    expect(onActiveTabChangeMock).toHaveBeenCalledWith('node');
    expect(screen.getByText('Node Details Content')).toBeInTheDocument();
  });
});
