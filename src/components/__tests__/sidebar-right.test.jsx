import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SidebarRight } from '../sidebar-right';

const onToggleExpandMock = vi.fn();
const onCloseMock = vi.fn();
const onActiveTabChangeMock = vi.fn();
const dispatchMock = vi.fn();
let panelDockValue = null;

vi.mock('@/components/ui/sidebar', () => ({
  Sidebar: ({ children, ...props }) => <aside {...props}>{children}</aside>,
  SidebarHeader: ({ children }) => <header>{children}</header>,
  useSidebar: () => ({ isMobile: false }),
}));

vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ children, onValueChange }) => (
    <div>
      <button type="button" data-testid="change-tab" onClick={() => onValueChange?.('chat')}>
        change tab
      </button>
      {children}
    </div>
  ),
  TabsList: ({ children }) => <div>{children}</div>,
  TabsTrigger: ({ children }) => <button type="button">{children}</button>,
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <div>{children}</div>,
  TooltipTrigger: ({ children }) => <button type="button">{children}</button>,
  TooltipContent: ({ children }) => <div>{children}</div>,
  TooltipProvider: ({ children }) => <div>{children}</div>,
}));

vi.mock('../flow-builder/comp/FlowBuilderPanels', () => ({
  FlowNodeDetailsSidebar: ({ onClose }) => (
    <div>
      <div>Node Details Content</div>
      <button onClick={onClose} type="button">
        Close Node
      </button>
    </div>
  ),
}));

vi.mock('../flow-builder/comp/FlowOverview', () => ({
  default: () => <div>Flow Overview Content</div>,
}));

vi.mock('../flow-builder/comp/PanelDockSelector', () => ({
  default: () => <div>Panel Dock Selector</div>,
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => dispatchMock,
  useAppSelector: (selector) => selector?.(),
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  setSelectedNode: vi.fn((v) => ({ type: 'flowBuilder/setSelectedNode', payload: v })),
  selectIsFlowHydrationLoading: () => false,
  selectPanelDock: () => panelDockValue,
}));

describe('SidebarRight', () => {
  beforeEach(() => {
    panelDockValue = null;
    dispatchMock.mockClear();
    onActiveTabChangeMock.mockClear();
  });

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

  it('renders with showExecuteTab and shows execute tab', () => {
    render(
      <SidebarRight
        showHeader={true}
        showExecuteTab={true}
        activeTab="execute"
        onActiveTabChange={onActiveTabChangeMock}
      >
        <div>Execute Content</div>
      </SidebarRight>
    );

    expect(screen.getByText('Execute')).toBeInTheDocument();
  });

  it('renders flow variables in the values tab', () => {
    render(
      <SidebarRight
        showHeader={false}
        activeTab="values"
        flowContext={{
          flowVariables: [
            {
              name: 'mail_subject',
              type: 'string',
              mutable: true,
              description: 'Subject template',
              value: 'Hello team',
            },
          ],
          onUpdateFlowVariables: vi.fn(),
          onSubmitFlowVariables: vi.fn(),
        }}
      >
        <div>Chat Content</div>
      </SidebarRight>
    );

    expect(screen.getByText('Values')).toBeInTheDocument();
    expect(screen.getByText('Flow variables')).toBeInTheDocument();
    expect(screen.getByLabelText('mail_subject')).toHaveValue('Hello team');
  });

  it('switches to chat tab content when activeTab is chat', () => {
    render(
      <SidebarRight
        showHeader={true}
        showExecuteTab={false}
        activeTab="chat"
        onActiveTabChange={onActiveTabChangeMock}
      >
        <div>Chat Tab Content</div>
      </SidebarRight>
    );

    expect(screen.getByText('Chat Tab Content')).toBeInTheDocument();
  });

  it('renders without header when showHeader is false', () => {
    render(
      <SidebarRight showHeader={false} activeTab="chat" onActiveTabChange={onActiveTabChangeMock}>
        <div>Body Without Header</div>
      </SidebarRight>
    );

    expect(screen.getByText('Body Without Header')).toBeInTheDocument();
  });

  it('renders with floating close button when floatingCloseIcon is true', () => {
    render(
      <SidebarRight
        floatingCloseIcon={true}
        showCloseButton={true}
        onClose={onCloseMock}
        activeTab="chat"
        onActiveTabChange={onActiveTabChangeMock}
      >
        <div>Content</div>
      </SidebarRight>
    );

    expect(screen.getByRole('button', { name: 'Close panel' })).toBeInTheDocument();
  });

  it('renders children when activeTab is not "node"', () => {
    render(
      <SidebarRight
        showExecuteTab={false}
        activeTab="chat"
        onActiveTabChange={onActiveTabChangeMock}
      >
        <div>Chat Children Content</div>
      </SidebarRight>
    );

    expect(screen.getByText('Chat Children Content')).toBeInTheDocument();
  });

  it('renders with isExpanded true and shows Minimize2 icon', async () => {
    const user = userEvent.setup();

    render(
      <SidebarRight
        isExpanded={true}
        collapseAriaLabel="Collapse panel custom"
        onToggleExpand={onToggleExpandMock}
      >
        <div>Expanded Content</div>
      </SidebarRight>
    );

    const collapseButton = screen.getByRole('button', { name: 'Collapse panel custom' });
    expect(collapseButton).toBeInTheDocument();
    await user.click(collapseButton);
    expect(onToggleExpandMock).toHaveBeenCalled();
  });

  it('auto-switches to node tab when selectedNode is set and activeTab is undefined', () => {
    render(
      <SidebarRight
        selectedNode={{ id: 'node-1' }}
        activeTab={undefined}
        onActiveTabChange={onActiveTabChangeMock}
      >
        <div>Body</div>
      </SidebarRight>
    );

    expect(onActiveTabChangeMock).toHaveBeenCalledWith('node');
  });

  it('renders without showExpandToggle when false', () => {
    render(
      <SidebarRight showExpandToggle={false} onToggleExpand={onToggleExpandMock}>
        <div>Body</div>
      </SidebarRight>
    );

    expect(screen.queryByRole('button', { name: 'Expand panel' })).not.toBeInTheDocument();
  });

  it('renders without close button when showCloseButton is false', () => {
    render(
      <SidebarRight showCloseButton={false} onClose={onCloseMock}>
        <div>Body</div>
      </SidebarRight>
    );

    expect(screen.queryByRole('button', { name: 'Close panel' })).not.toBeInTheDocument();
  });

  it('renders with headerActions as function', () => {
    render(
      <SidebarRight headerActions={() => <span>Custom Actions</span>}>
        <div>Body</div>
      </SidebarRight>
    );

    expect(screen.getByText('Custom Actions')).toBeInTheDocument();
  });

  it('renders with headerContent as function', () => {
    render(
      <SidebarRight headerContent={() => <span>Custom Header</span>}>
        <div>Body</div>
      </SidebarRight>
    );

    expect(screen.getByText('Custom Header')).toBeInTheDocument();
  });

  it('invokes the tab value change handler and propagates it', async () => {
    const user = userEvent.setup();
    render(
      <SidebarRight showHeader={false} onActiveTabChange={onActiveTabChangeMock}>
        <div>Body</div>
      </SidebarRight>
    );

    await user.click(screen.getByTestId('change-tab'));
    expect(onActiveTabChangeMock).toHaveBeenCalledWith('chat');
  });

  it('dispatches and notifies when the node details panel is closed', async () => {
    const onSelectedNodeChange = vi.fn();
    const user = userEvent.setup();

    render(
      <SidebarRight
        showHeader={false}
        selectedNode={{ id: 'node-1' }}
        activeTab="node"
        onSelectedNodeChange={onSelectedNodeChange}
        onActiveTabChange={onActiveTabChangeMock}
      >
        <div>Body</div>
      </SidebarRight>
    );

    await user.click(screen.getByRole('button', { name: 'Close Node' }));

    expect(dispatchMock).toHaveBeenCalledWith({
      type: 'flowBuilder/setSelectedNode',
      payload: null,
    });
    expect(onSelectedNodeChange).toHaveBeenCalledWith(null);
  });

  it('applies the left border class when panelDock is left', () => {
    panelDockValue = 'left';
    const { container } = render(
      <SidebarRight activeTab="chat" onActiveTabChange={onActiveTabChangeMock}>
        <div>Body</div>
      </SidebarRight>
    );

    expect(container.querySelector('.lg\\:border-r')).toBeInTheDocument();
  });

  it('applies the top border class when panelDock is top', () => {
    panelDockValue = 'top';
    const { container } = render(
      <SidebarRight activeTab="chat" onActiveTabChange={onActiveTabChangeMock}>
        <div>Body</div>
      </SidebarRight>
    );

    expect(container.querySelector('.lg\\:border-b')).toBeInTheDocument();
  });

  it('applies the bottom border class when panelDock is bottom', () => {
    panelDockValue = 'bottom';
    const { container } = render(
      <SidebarRight activeTab="chat" onActiveTabChange={onActiveTabChangeMock}>
        <div>Body</div>
      </SidebarRight>
    );

    expect(container.querySelector('.lg\\:border-t')).toBeInTheDocument();
  });

  it('uses noop fallbacks for flow variable callbacks when not provided', () => {
    render(
      <SidebarRight
        showHeader={false}
        activeTab="values"
        flowContext={{
          flowVariables: [
            { name: 'subject', type: 'string', mutable: true, value: 'Hi' },
          ],
        }}
        onActiveTabChange={onActiveTabChangeMock}
      >
        <div>Chat Content</div>
      </SidebarRight>
    );

    expect(screen.getByText('Values')).toBeInTheDocument();
  });
});
