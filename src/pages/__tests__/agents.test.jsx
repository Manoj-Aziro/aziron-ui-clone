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
  publishAgent: vi.fn(),
  unpublishAgent: vi.fn(),
  resolveHistorySelection: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  setAgentConversationHistory: vi.fn((payload) => ({ type: 'setHistory', payload })),
  publishDialogProps: null,
  unpublishDialogProps: null,
  suspenseMode: 'children',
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
  useAppSelector: (selector) =>
    selector?.({ documentPreview: { previewData: null, selectedFiles: [] } }),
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
  publishAgent: (...args) => mocks.publishAgent(...args),
  unpublishAgent: (...args) => mocks.unpublishAgent(...args),
}));

vi.mock('@/components/agent/AgentPublishDialog', () => ({
  AgentPublishDialog: (props) => {
    mocks.publishDialogProps = props;
    return props.open ? (
      <div data-testid="publish-dialog">
        <button data-testid="publish-confirm" onClick={props.onConfirm}>
          Publish Confirm
        </button>
      </div>
    ) : null;
  },
}));

vi.mock('@/components/agent/AgentUnpublishDialog', () => ({
  AgentUnpublishDialog: (props) => {
    mocks.unpublishDialogProps = props;
    return props.open ? (
      <div data-testid="unpublish-dialog">
        <button data-testid="unpublish-confirm" onClick={props.onConfirm}>
          Unpublish Confirm
        </button>
      </div>
    ) : null;
  },
}));

vi.mock('@/components/stick-to-bottom', () => ({
  default: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/utils/agent-util', () => ({
  formatCreatedDate: (value) => (value ? `formatted:${value}` : ''),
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
  default: ({ children, fallback, errorFallback }) => {
    if (mocks.suspenseMode === 'fallback') {
      return <div data-testid="suspense-fallback">{fallback}</div>;
    }
    if (mocks.suspenseMode === 'error') {
      return (
        <div data-testid="suspense-error">
          {typeof errorFallback === 'function'
            ? errorFallback({ error: new Error('boundary error') })
            : errorFallback}
        </div>
      );
    }
    return <>{children}</>;
  },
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
    mocks.publishAgent.mockReset();
    mocks.unpublishAgent.mockReset();
    mocks.queryClient.invalidateQueries.mockReset();
    mocks.publishDialogProps = null;
    mocks.unpublishDialogProps = null;
    mocks.suspenseMode = 'children';
    mocks.setAgentConversationHistory.mockClear();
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

  it('navigates to the edit route from the options menu', async () => {
    const user = userEvent.setup();

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-edit-1'));

    expect(mocks.navigate).toHaveBeenCalledWith({
      pathname: '/agents/1/edit',
      search: '?back=/agents',
    });
  });

  it('publishes a private agent and invalidates the query', async () => {
    const user = userEvent.setup();
    mocks.publishAgent.mockResolvedValue({});

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-publish-1'));
    await user.click(screen.getByTestId('publish-confirm'));

    await waitFor(() => {
      expect(mocks.publishAgent).toHaveBeenCalledWith('1');
      expect(mocks.toastSuccess).toHaveBeenCalled();
      expect(mocks.queryClient.invalidateQueries).toHaveBeenCalledWith({
        queryKey: ['agents-key'],
      });
    });
  });

  it('keeps the publish dialog open when publishing fails', async () => {
    const user = userEvent.setup();
    mocks.publishAgent.mockRejectedValue(new Error('publish boom'));

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-publish-1'));
    await user.click(screen.getByTestId('publish-confirm'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('publish boom');
    });
    // dialog stays open
    expect(screen.getByTestId('publish-dialog')).toBeInTheDocument();
  });

  it('unpublishes a public agent', async () => {
    const user = userEvent.setup();
    mocks.unpublishAgent.mockResolvedValue({});
    mocks.useSuspenseQuery.mockReturnValue({
      data: [
        {
          id: '1',
          name: 'Public Agent',
          description: 'd',
          provider: 'OpenAI',
          model: 'gpt-4',
          isFlow: false,
          visibility: 'public',
        },
      ],
    });

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-publish-1'));
    await user.click(screen.getByTestId('unpublish-confirm'));

    await waitFor(() => {
      expect(mocks.unpublishAgent).toHaveBeenCalledWith('1');
      expect(mocks.toastSuccess).toHaveBeenCalled();
    });
  });

  it('keeps the unpublish dialog open when unpublishing fails', async () => {
    const user = userEvent.setup();
    mocks.unpublishAgent.mockRejectedValue(new Error('unpub boom'));
    mocks.useSuspenseQuery.mockReturnValue({
      data: [
        {
          id: '1',
          name: 'Public Agent',
          isFlow: false,
          visibility: 'public',
        },
      ],
    });

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-publish-1'));
    await user.click(screen.getByTestId('unpublish-confirm'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('unpub boom');
    });
    expect(screen.getByTestId('unpublish-dialog')).toBeInTheDocument();
  });

  it('falls back to default name/description and omits provider/model when missing', () => {
    mocks.useSuspenseQuery.mockReturnValue({
      data: [{ id: '9', isFlow: false }],
    });

    render(<Agents />);

    expect(screen.getByText('untitledAgent')).toBeInTheDocument();
    expect(screen.getByText('noDescription')).toBeInTheDocument();
  });

  it('exercises the suspense query function for agents', async () => {
    mocks.getAgents.mockResolvedValue({ data: [{ id: 'x', isFlow: false }] });

    render(<Agents />);

    // grab the queryFn passed into useSuspenseQuery and run it
    const queryArg = mocks.useSuspenseQuery.mock.calls.at(-1)[0];
    const result = await queryArg.queryFn({ signal: undefined });
    expect(mocks.getAgents).toHaveBeenCalled();
    expect(result).toEqual([{ id: 'x', isFlow: false }]);

    // non-array response falls back to []
    mocks.getAgents.mockResolvedValue({ data: null });
    const empty = await queryArg.queryFn({ signal: undefined });
    expect(empty).toEqual([]);
  });

  it('ignores non-activation keys on an agent card', async () => {
    render(<Agents />);

    const card = screen.getByRole('button', { name: /Agent One/i });
    mocks.sidebarState.selectAgent.mockClear();
    fireEvent.keyDown(card, { key: 'Tab' });
    fireEvent.keyDown(card, { key: 'a' });

    expect(mocks.sidebarState.selectAgent).not.toHaveBeenCalled();
  });

  it('does nothing when pending history resolves to no selection', async () => {
    mocks.location.state = { pendingHistorySelection: { id: 'pending-empty' } };
    mocks.resolveHistorySelection.mockResolvedValue(null);

    render(<Agents />);

    await waitFor(() => {
      expect(mocks.resolveHistorySelection).toHaveBeenCalled();
    });
    expect(mocks.setAgentConversationHistory).not.toHaveBeenCalled();
  });

  it('skips history resolution when there is no pending selection id', () => {
    mocks.location.state = { pendingHistorySelection: {} };

    render(<Agents />);

    expect(mocks.resolveHistorySelection).not.toHaveBeenCalled();
  });

  it('renders the loading skeleton fallback', () => {
    mocks.suspenseMode = 'fallback';

    render(<Agents />);

    expect(screen.getByTestId('suspense-fallback')).toBeInTheDocument();
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });

  it('renders the error fallback with the error message', () => {
    mocks.suspenseMode = 'error';

    render(<Agents />);

    expect(screen.getByTestId('suspense-error')).toBeInTheDocument();
    expect(screen.getByText('boundary error')).toBeInTheDocument();
  });
});
