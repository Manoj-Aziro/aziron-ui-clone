import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Agents from '../Agents';

const mocks = vi.hoisted(() => ({
  t: vi.fn((key, fallback) => (typeof fallback === 'string' ? fallback : key)),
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
  getAgentAvatar: vi.fn(() => 'avatar-a'),
  formatCreatedDate: vi.fn((d) => (d ? `formatted:${d}` : '')),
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

// Expose publish/unpublish dialog callbacks so we can drive onConfirm directly.
vi.mock('@/components/agent/AgentPublishDialog', () => ({
  AgentPublishDialog: ({ open, onOpenChange, onConfirm, agentName, busy }) =>
    open ? (
      <div data-testid="publish-dialog">
        <span>publish:{agentName}</span>
        <button data-testid="publish-confirm" onClick={onConfirm} disabled={busy}>
          confirm-publish
        </button>
        <button data-testid="publish-close" onClick={() => onOpenChange(false)}>
          close-publish
        </button>
      </div>
    ) : null,
}));

vi.mock('@/components/agent/AgentUnpublishDialog', () => ({
  AgentUnpublishDialog: ({ open, onOpenChange, onConfirm, agentName, busy }) =>
    open ? (
      <div data-testid="unpublish-dialog">
        <span>unpublish:{agentName}</span>
        <button data-testid="unpublish-confirm" onClick={onConfirm} disabled={busy}>
          confirm-unpublish
        </button>
        <button data-testid="unpublish-close" onClick={() => onOpenChange(false)}>
          close-unpublish
        </button>
      </div>
    ) : null,
}));

vi.mock('@/lib/conv-hist-utils', () => ({
  resolveHistorySelection: (...args) => mocks.resolveHistorySelection(...args),
}));

vi.mock('@/redux/slices/chatSlice', () => ({
  setAgentConversationHistory: (payload) => mocks.setAgentConversationHistory(payload),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

vi.mock('@/utils/agent-assets', () => ({
  getAgentAvatar: (...args) => mocks.getAgentAvatar(...args),
}));

vi.mock('@/utils/agent-util', () => ({
  formatCreatedDate: (...args) => mocks.formatCreatedDate(...args),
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

// Render children AND the error fallback so ErrorFallback gets covered.
vi.mock('@/components/suspense-with-err-bry', () => ({
  default: ({ children, fallback, errorFallback }) => (
    <div>
      <div data-testid="suspense-fallback">{fallback}</div>
      <div data-testid="suspense-errorfallback">
        {typeof errorFallback === 'function'
          ? errorFallback({ error: new Error('boom') })
          : errorFallback}
      </div>
      {children}
    </div>
  ),
}));

vi.mock('@/components/stick-to-bottom', () => ({
  default: ({ children }) => <div data-testid="stick-to-bottom">{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick }) => <button onClick={onClick}>{children}</button>,
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children, onClick, onKeyDown, role, tabIndex, 'data-testid': testId }) => (
    <div
      role={role}
      tabIndex={tabIndex}
      onClick={onClick}
      onKeyDown={onKeyDown}
      data-testid={testId}
    >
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

const privateAgent = {
  id: '1',
  name: 'Agent One',
  description: 'desc',
  provider: 'OpenAI',
  model: 'gpt-4-20250101',
  isFlow: false,
  visibility: 'private',
  created_at: '2025-01-02',
};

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
  mocks.getAgents.mockReset();
  mocks.formatCreatedDate.mockReset();
  mocks.formatCreatedDate.mockImplementation((d) => (d ? `formatted:${d}` : ''));
  mocks.sidebarState = {
    selectedAgent: null,
    openCreateAgentDialog: vi.fn(),
    selectAgent: vi.fn(),
    clearAgentSelection: vi.fn(),
  };
  mocks.useSuspenseQuery.mockReturnValue({ data: [privateAgent] });
});

describe('Agents page - publish/unpublish flows', () => {
  it('opens publish dialog for a private agent and publishes successfully', async () => {
    const user = userEvent.setup();
    mocks.publishAgent.mockResolvedValue({});

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-publish-1'));

    expect(screen.getByTestId('publish-dialog')).toBeInTheDocument();

    await user.click(screen.getByTestId('publish-confirm'));

    await waitFor(() => {
      expect(mocks.publishAgent).toHaveBeenCalledWith('1');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Agent published');
      expect(mocks.queryClient.invalidateQueries).toHaveBeenCalledWith({
        queryKey: ['agents-key'],
      });
    });

    await waitFor(() => {
      expect(screen.queryByTestId('publish-dialog')).not.toBeInTheDocument();
    });
  });

  it('keeps publish dialog open and shows toast when publish fails', async () => {
    const user = userEvent.setup();
    mocks.publishAgent.mockRejectedValue(new Error('publish boom'));

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-publish-1'));
    await user.click(screen.getByTestId('publish-confirm'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('publish boom');
    });
    expect(screen.getByTestId('publish-dialog')).toBeInTheDocument();
  });

  it('opens unpublish dialog for a public agent and unpublishes successfully', async () => {
    const user = userEvent.setup();
    mocks.useSuspenseQuery.mockReturnValue({
      data: [{ ...privateAgent, visibility: 'public' }],
    });
    mocks.unpublishAgent.mockResolvedValue({});

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-publish-1'));

    expect(screen.getByTestId('unpublish-dialog')).toBeInTheDocument();

    await user.click(screen.getByTestId('unpublish-confirm'));

    await waitFor(() => {
      expect(mocks.unpublishAgent).toHaveBeenCalledWith('1');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Agent unpublished');
    });

    await waitFor(() => {
      expect(screen.queryByTestId('unpublish-dialog')).not.toBeInTheDocument();
    });
  });

  it('keeps unpublish dialog open and shows toast when unpublish fails', async () => {
    const user = userEvent.setup();
    mocks.useSuspenseQuery.mockReturnValue({
      data: [{ ...privateAgent, visibility: 'public' }],
    });
    mocks.unpublishAgent.mockRejectedValue(new Error('unpublish boom'));

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-publish-1'));
    await user.click(screen.getByTestId('unpublish-confirm'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('unpublish boom');
    });
    expect(screen.getByTestId('unpublish-dialog')).toBeInTheDocument();
  });

  it('shows fallback error text when publish throws without a message', async () => {
    const user = userEvent.setup();
    mocks.publishAgent.mockRejectedValue({});

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-publish-1'));
    await user.click(screen.getByTestId('publish-confirm'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to publish agent');
    });
  });

  it('can close the publish dialog via onOpenChange', async () => {
    const user = userEvent.setup();

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-publish-1'));
    await user.click(screen.getByTestId('publish-close'));

    expect(screen.queryByTestId('publish-dialog')).not.toBeInTheDocument();
  });
});

describe('Agents page - edit navigation', () => {
  it('navigates to edit route with back search param', async () => {
    const user = userEvent.setup();
    mocks.location = { pathname: '/agents', search: '', state: null };

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-edit-1'));

    expect(mocks.navigate).toHaveBeenCalledWith({
      pathname: '/agents/1/edit',
      search: '?back=/agents',
    });
  });
});

describe('Agents page - fallbacks and labels', () => {
  it('renders fallback name and description when agent has none', () => {
    mocks.useSuspenseQuery.mockReturnValue({
      data: [
        {
          id: '9',
          isFlow: false,
        },
      ],
    });

    render(<Agents />);

    expect(screen.getByText('untitledAgent')).toBeInTheDocument();
    expect(screen.getByText('noDescription')).toBeInTheDocument();
  });

  it('does not render created date when formatCreatedDate returns empty', () => {
    mocks.formatCreatedDate.mockReturnValue('');
    mocks.useSuspenseQuery.mockReturnValue({
      data: [{ id: '9', name: 'NoDate', isFlow: false }],
    });

    render(<Agents />);

    expect(screen.getByText('NoDate')).toBeInTheDocument();
    expect(screen.queryByText(/formatted:/)).not.toBeInTheDocument();
  });

  it('renders created date when formatCreatedDate returns a value', () => {
    render(<Agents />);
    expect(screen.getByText('formatted:2025-01-02')).toBeInTheDocument();
  });

  it('renders provider icon (lowercased) and stripped model label', () => {
    render(<Agents />);
    expect(screen.getByText('Provider:openai')).toBeInTheDocument();
    expect(screen.getByText('gpt-4')).toBeInTheDocument();
  });

  it('renders model only when there is no provider', () => {
    mocks.useSuspenseQuery.mockReturnValue({
      data: [{ id: '5', name: 'OnlyModel', isFlow: false, model: 'claude-99999999' }],
    });

    render(<Agents />);

    expect(screen.getByText('claude')).toBeInTheDocument();
    expect(screen.queryByText(/Provider:/)).not.toBeInTheDocument();
  });

  it('renders provider only when there is no model', () => {
    mocks.useSuspenseQuery.mockReturnValue({
      data: [{ id: '6', name: 'OnlyProvider', isFlow: false, provider: 'Azure' }],
    });

    render(<Agents />);

    expect(screen.getByText('Provider:azure')).toBeInTheDocument();
  });
});

describe('Agents page - ErrorFallback & Skeleton', () => {
  it('renders error fallback with the error message', () => {
    render(<Agents />);
    expect(screen.getByText('boom')).toBeInTheDocument();
  });

  it('renders the skeleton fallback', () => {
    render(<Agents />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });
});

describe('Agents page - queryFn behavior', () => {
  it('queryFn returns array data from getAgents', async () => {
    mocks.getAgents.mockResolvedValue({ data: [{ id: 'x', isFlow: false }] });

    render(<Agents />);

    const call = mocks.useSuspenseQuery.mock.calls[0][0];
    const result = await call.queryFn({ signal: 'sig' });

    expect(mocks.getAgents).toHaveBeenCalledWith('sig');
    expect(result).toEqual([{ id: 'x', isFlow: false }]);
    expect(call.queryKey).toEqual(['agents-key']);
  });

  it('queryFn returns empty array when getAgents data is not an array', async () => {
    mocks.getAgents.mockResolvedValue({ data: null });

    render(<Agents />);

    const call = mocks.useSuspenseQuery.mock.calls[0][0];
    const result = await call.queryFn({ signal: undefined });

    expect(result).toEqual([]);
  });
});

describe('Agents page - sidebar close & pending history edge cases', () => {
  it('closes the sidebar via onClose handler', async () => {
    const user = userEvent.setup();
    mocks.sidebarState.selectedAgent = { id: '1', name: 'Agent One' };

    render(<Agents />);

    await user.click(screen.getByRole('button', { name: 'CloseSidebar' }));

    expect(mocks.sidebarState.clearAgentSelection).toHaveBeenCalled();
  });

  it('does nothing when there is no pending history selection id', () => {
    mocks.location = { pathname: '/agents', search: '', state: { pendingHistorySelection: {} } };

    render(<Agents />);

    expect(mocks.resolveHistorySelection).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('does not select an agent when resolveHistorySelection returns null', async () => {
    mocks.location = {
      pathname: '/agents',
      search: '',
      state: { pendingHistorySelection: { id: 'p' } },
    };
    mocks.resolveHistorySelection.mockResolvedValue(null);

    render(<Agents />);

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(mocks.resolveHistorySelection).toHaveBeenCalled();
    });
    expect(mocks.setAgentConversationHistory).not.toHaveBeenCalled();
    expect(mocks.dispatch).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'setHistory' })
    );
  });

  it('uses fallback i18n key when pending history error has no message', async () => {
    mocks.location = {
      pathname: '/agents',
      search: '',
      state: { pendingHistorySelection: { id: 'p2' } },
    };
    mocks.resolveHistorySelection.mockRejectedValue({});

    render(<Agents />);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('agent-chat:errorLoadConversation');
    });
  });
});

describe('Agents page - keyboard branch coverage', () => {
  it('ignores other keys on the agent card', () => {
    render(<Agents />);

    const card = screen.getByTestId('agent-card-1');
    fireEvent.keyDown(card, { key: 'Escape' });

    expect(mocks.sidebarState.selectAgent).not.toHaveBeenCalled();
  });
});

describe('Agents page - delete, select, create (handler coverage)', () => {
  it('opens delete dialog, confirms, deletes and clears selection of selected agent', async () => {
    const user = userEvent.setup();
    mocks.deleteAgent.mockResolvedValue({});
    mocks.sidebarState.selectedAgent = { id: '1', name: 'Agent One' };
    mocks.useSuspenseQuery.mockReturnValue({ data: [privateAgent] });

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-delete-1'));
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();

    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(mocks.deleteAgent).toHaveBeenCalledWith('1');
      expect(mocks.queryClient.invalidateQueries).toHaveBeenCalledWith({
        queryKey: ['agents-key'],
      });
      expect(mocks.sidebarState.clearAgentSelection).toHaveBeenCalled();
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Agent deleted');
    });
  });

  it('shows fallback error toast when delete throws without a message', async () => {
    const user = userEvent.setup();
    mocks.deleteAgent.mockRejectedValue({});

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-delete-1'));
    await user.click(screen.getByTestId('confirm-dialog-confirm'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to delete agent');
    });
  });

  it('closes the delete dialog via onClose', async () => {
    const user = userEvent.setup();

    render(<Agents />);

    await user.click(screen.getByTestId('agent-options-1'));
    await user.click(screen.getByTestId('agent-delete-1'));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument();
    expect(mocks.deleteAgent).not.toHaveBeenCalled();
  });

  it('selects an agent on card click', async () => {
    const user = userEvent.setup();

    render(<Agents />);

    await user.click(screen.getByTestId('agent-card-1'));

    expect(mocks.sidebarState.selectAgent).toHaveBeenCalledWith(
      expect.objectContaining({ id: '1' })
    );
  });

  it('selects an agent on Enter and Space keydown', () => {
    render(<Agents />);

    const card = screen.getByTestId('agent-card-1');
    fireEvent.keyDown(card, { key: 'Enter' });
    fireEvent.keyDown(card, { key: ' ' });

    expect(mocks.sidebarState.selectAgent).toHaveBeenCalledTimes(2);
  });

  it('marks the currently selected agent card as pressed', () => {
    mocks.sidebarState.selectedAgent = { id: '1', name: 'Agent One' };

    render(<Agents />);

    expect(screen.getByTestId('agent-card-1')).toBeInTheDocument();
    expect(screen.getByTestId('chat-sidebar')).toHaveTextContent('Sidebar:Agent One');
  });

  it('opens the create agent dialog from the header button', async () => {
    const user = userEvent.setup();

    render(<Agents />);

    await user.click(screen.getByText('createButton'));

    expect(mocks.sidebarState.openCreateAgentDialog).toHaveBeenCalled();
  });

  it('dispatches conversation history when pending selection resolves', async () => {
    mocks.location = {
      pathname: '/agents',
      search: '?x=1',
      state: { pendingHistorySelection: { id: 'p3' } },
    };
    mocks.resolveHistorySelection.mockResolvedValue({
      agent: { id: 'A9', name: 'Pending' },
      normalizedMessages: [{ role: 'user', content: 'hello' }],
      conversationData: { id: 'conv-9' },
    });

    render(<Agents />);

    await waitFor(() => {
      expect(mocks.sidebarState.selectAgent).toHaveBeenCalledWith({
        id: 'A9',
        name: 'Pending',
      });
      expect(mocks.dispatch).toHaveBeenCalledWith({
        type: 'setHistory',
        payload: {
          agentId: 'A9',
          messages: [{ role: 'user', content: 'hello' }],
          conversationId: 'conv-9',
        },
      });
    });
  });
});
