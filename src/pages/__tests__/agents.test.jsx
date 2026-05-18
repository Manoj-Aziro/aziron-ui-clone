import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Agents from '../Agents';

const mocks = vi.hoisted(() => ({
  t: vi.fn((key) => key),
  location: { pathname: '/agents', search: '', state: null },
  navigate: vi.fn(),
  dispatch: vi.fn(),
  sidebarState: {
    selectedAgent: null,
    openCreateAgentDialog: vi.fn(),
    selectAgent: vi.fn(),
    clearAgentSelection: vi.fn(),
  },
  useSuspenseQuery: vi.fn(),
  queryClient: { invalidateQueries: vi.fn() },
  getAgents: vi.fn(),
  deleteAgent: vi.fn(),
  resolveHistorySelection: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  setAgentConversationHistory: vi.fn((payload) => ({ type: 'setHistory', payload })),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: mocks.t }),
}));

vi.mock('react-router-dom', () => ({
  useLocation: () => mocks.location,
  useNavigate: () => mocks.navigate,
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => mocks.dispatch,
}));

vi.mock('@/components/app-layout/useAgentSidebar', () => ({
  useAgentSidebar: () => mocks.sidebarState,
}));

vi.mock('@tanstack/react-query', () => ({
  useSuspenseQuery: (...args) => mocks.useSuspenseQuery(...args),
  useQueryClient: () => mocks.queryClient,
}));

vi.mock('@/services/apiService', () => ({
  getAgents: (...args) => mocks.getAgents(...args),
  deleteAgent: (...args) => mocks.deleteAgent(...args),
}));

vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open, onClose, onConfirm, confirmText, loading }) =>
    open ? (
      <div data-testid="confirm-dialog">
        <button onClick={() => onClose(false)}>Cancel</button>
        <button data-testid="confirm-dialog-confirm" onClick={onConfirm} disabled={loading}>
          {confirmText || 'Confirm'}
        </button>
      </div>
    ) : null,
}));

vi.mock('@/lib/conv-hist-utils', () => ({
  resolveHistorySelection: (...args) => mocks.resolveHistorySelection(...args),
}));

vi.mock('@/redux/slices/agentChatSlice', () => ({
  setAgentConversationHistory: (payload) => mocks.setAgentConversationHistory(payload),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

vi.mock('@/utils/agent-assets', () => ({
  getAgentAvatar: () => 'avatar-a',
}));

vi.mock('@/components/agent-icon', () => ({
  AgentIcon: () => <div data-testid="agent-icon" />,
}));

vi.mock('@/components/agent/AgentChatSidebar', () => ({
  default: ({ agent, onClose }) => (
    <div>
      <div data-testid="chat-sidebar">Sidebar:{agent?.name}</div>
      <button onClick={onClose}>CloseSidebar</button>
    </div>
  ),
}));

vi.mock('@/components/suspense-with-err-bry', () => ({
  default: ({ children }) => <>{children}</>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick }) => <button onClick={onClick}>{children}</button>,
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children, onClick, onKeyDown, role, tabIndex }) => (
    <div role={role} tabIndex={tabIndex} onClick={onClick} onKeyDown={onKeyDown}>
      {children}
    </div>
  ),
  CardHeader: ({ children }) => <div>{children}</div>,
  CardDescription: ({ children }) => <div>{children}</div>,
  CardFooter: ({ children }) => <div>{children}</div>,
  CardTitle: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/empty', () => ({
  Empty: ({ children }) => <div>{children}</div>,
  EmptyHeader: ({ children }) => <div>{children}</div>,
  EmptyMedia: ({ children }) => <div>{children}</div>,
  EmptyTitle: ({ children }) => <div>{children}</div>,
  EmptyDescription: ({ children }) => <div>{children}</div>,
  EmptyContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: () => <div data-testid="skeleton" />,
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <>{children}</>,
  TooltipTrigger: ({ children }) => <>{children}</>,
}));

vi.mock('@/layouts/resize-layout', () => {
  const ResizableLayout = ({ children }) => <div>{children}</div>;
  const LeftPanel = ({ children }) => <div>{children}</div>;
  const RightPanel = ({ children }) => <div>{children}</div>;

  ResizableLayout.displayName = 'ResizableLayout';
  LeftPanel.displayName = 'ResizableLayout.LeftPanel';
  RightPanel.displayName = 'ResizableLayout.RightPanel';

  ResizableLayout.LeftPanel = LeftPanel;
  ResizableLayout.RightPanel = RightPanel;
  return { ResizableLayout };
});

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/icons/provider-icon', () => ({
  ProviderIcon: ({ provider }) => <div>Provider:{provider}</div>,
}));

vi.mock('@/constants/agents-constants', () => ({
  AGNTS_KEY: 'agents-key',
}));

describe('Agents page', () => {
  beforeEach(() => {
    mocks.location = { pathname: '/agents', search: '', state: null };
    mocks.navigate.mockReset();
    mocks.dispatch.mockReset();
    mocks.resolveHistorySelection.mockReset();
    mocks.toastError.mockReset();
    mocks.toastSuccess.mockReset();
    mocks.deleteAgent.mockReset();
    mocks.queryClient.invalidateQueries.mockReset();
    mocks.sidebarState = {
      selectedAgent: null,
      openCreateAgentDialog: vi.fn(),
      selectAgent: vi.fn(),
      clearAgentSelection: vi.fn(),
    };
    mocks.useSuspenseQuery.mockReturnValue({
      data: [
        {
          id: '1',
          name: 'Agent One',
          description: 'desc',
          provider: 'OpenAI',
          model: 'gpt-4-20250101',
          isFlow: false,
          created_at: '2025-01-02',
        },
        {
          id: '2',
          name: 'Flow Agent',
          isFlow: true,
        },
      ],
    });
  });

  it('renders list title and non-flow agents only', () => {
    render(<Agents />);

    expect(screen.getByText('listTitle')).toBeInTheDocument();
    expect(screen.getByText('Agent One')).toBeInTheDocument();
    expect(screen.queryByText('Flow Agent')).not.toBeInTheDocument();
  });

  it('opens create dialog from page header button', async () => {
    const user = userEvent.setup();

    render(<Agents />);

    await user.click(screen.getAllByRole('button', { name: 'createButton' })[0]);

    expect(mocks.sidebarState.openCreateAgentDialog).toHaveBeenCalled();
  });

  it('selects agent via click and keyboard interactions', async () => {
    const user = userEvent.setup();

    render(<Agents />);

    await user.click(screen.getByRole('button', { name: /Agent One/i }));
    expect(mocks.sidebarState.selectAgent).toHaveBeenCalledWith(
      expect.objectContaining({ id: '1' })
    );

    const card = screen.getByRole('button', { name: /Agent One/i });
    fireEvent.keyDown(card, { key: 'Enter' });
    fireEvent.keyDown(card, { key: ' ' });

    expect(mocks.sidebarState.selectAgent).toHaveBeenCalledTimes(3);
  });

  it('shows empty state when no agents are available', () => {
    mocks.useSuspenseQuery.mockReturnValue({ data: [] });

    render(<Agents />);

    expect(screen.getByText('noAgents')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'createButton' }).length).toBeGreaterThan(0);
  });

  it('renders right sidebar when an agent is selected', () => {
    mocks.sidebarState.selectedAgent = { id: '1', name: 'Agent One' };

    render(<Agents />);

    expect(screen.getByTestId('chat-sidebar')).toHaveTextContent('Sidebar:Agent One');
  });

  it('resolves pending history selection and dispatches conversation history', async () => {
    mocks.location.state = { pendingHistorySelection: { id: 'pending-1' } };
    mocks.resolveHistorySelection.mockResolvedValue({
      agent: { id: 'A1', name: 'Pending Agent' },
      normalizedMessages: [{ role: 'user', content: 'hi' }],
      conversationData: { id: 'conv-1' },
    });

    render(<Agents />);

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith(
        { pathname: '/agents', search: '' },
        { replace: true, state: null }
      );
    });

    await waitFor(() => {
      expect(mocks.sidebarState.selectAgent).toHaveBeenCalledWith({
        id: 'A1',
        name: 'Pending Agent',
      });
      expect(mocks.setAgentConversationHistory).toHaveBeenCalledWith({
        agentId: 'A1',
        messages: [{ role: 'user', content: 'hi' }],
        conversationId: 'conv-1',
      });
      expect(mocks.dispatch).toHaveBeenCalledWith({
        type: 'setHistory',
        payload: {
          agentId: 'A1',
          messages: [{ role: 'user', content: 'hi' }],
          conversationId: 'conv-1',
        },
      });
    });
  });

  it('shows toast on pending history resolve failure', async () => {
    mocks.location.state = { pendingHistorySelection: { id: 'pending-2' } };
    mocks.resolveHistorySelection.mockRejectedValue(new Error('load failed'));

    render(<Agents />);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('load failed');
    });
  });

  it('clicking delete option opens the confirm dialog', async () => {
    const user = userEvent.setup();

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-delete-1'));

    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
  });

  it('confirming deletion calls deleteAgent and invalidates query', async () => {
    const user = userEvent.setup();
    mocks.deleteAgent.mockResolvedValue({});

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-delete-1'));
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(mocks.deleteAgent).toHaveBeenCalledWith('1');
      expect(mocks.queryClient.invalidateQueries).toHaveBeenCalledWith({
        queryKey: ['agents-key'],
      });
      expect(mocks.toastSuccess).toHaveBeenCalled();
    });
  });

  it('cancelling the confirm dialog does not call deleteAgent', async () => {
    const user = userEvent.setup();

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-delete-1'));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(mocks.deleteAgent).not.toHaveBeenCalled();
  });

  it('deleting the selected agent clears the sidebar selection', async () => {
    const user = userEvent.setup();
    mocks.deleteAgent.mockResolvedValue({});
    mocks.sidebarState.selectedAgent = { id: '1', name: 'Agent One' };

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-delete-1'));
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(mocks.sidebarState.clearAgentSelection).toHaveBeenCalled();
    });
  });

  it('deleteAgent failure shows an error toast', async () => {
    const user = userEvent.setup();
    mocks.deleteAgent.mockRejectedValue(new Error('server error'));

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-delete-1'));
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('server error');
    });
  });
});
