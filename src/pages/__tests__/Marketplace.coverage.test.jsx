import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import Marketplace from '../Marketplace';

// Simple translation that returns the defaultValue when provided, else the key,
// with interpolation of {{token}} placeholders.
function t(key, second, third) {
  // Mirror i18next: t(key), t(key, defaultStr), t(key, opts),
  // t(key, defaultStr, opts).
  let defaultValue;
  let options = {};

  if (typeof second === 'string') {
    defaultValue = second;
    if (third && typeof third === 'object') options = third;
  } else if (second && typeof second === 'object') {
    options = second;
    if (typeof options.defaultValue === 'string') defaultValue = options.defaultValue;
  }

  const base = typeof defaultValue === 'string' ? defaultValue : key;
  if (typeof base !== 'string') return String(base);
  return base.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, token) => String(options?.[token] ?? ''));
}

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  sidebarState: {
    selectedAgent: null,
    selectAgent: vi.fn(),
    clearAgentSelection: vi.fn(),
  },
  getMarketplaceAssets: vi.fn(),
  forkMarketplaceAgent: vi.fn(),
  forkMarketplaceFlow: vi.fn(),
  unpublishAgent: vi.fn(),
  unpublishFlow: vi.fn(),
  toast: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  useMarketplaceSkills: vi.fn(),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t }),
}));

vi.mock('@/services/apiService', () => ({
  getMarketplaceAssets: (...args) => mocks.getMarketplaceAssets(...args),
  forkMarketplaceAgent: (...args) => mocks.forkMarketplaceAgent(...args),
  forkMarketplaceFlow: (...args) => mocks.forkMarketplaceFlow(...args),
  unpublishAgent: (...args) => mocks.unpublishAgent(...args),
  unpublishFlow: (...args) => mocks.unpublishFlow(...args),
}));

vi.mock('@/components/app-layout/useAgentSidebar', () => ({
  useAgentSidebar: () => mocks.sidebarState,
}));

vi.mock('@/components/marketplace/hooks/useMarketplaceSkills', () => ({
  useMarketplaceSkills: (...args) => mocks.useMarketplaceSkills(...args),
}));

vi.mock('@/hooks/use-slash-focus', () => ({
  useSlashFocus: () => {},
}));

vi.mock('@/components/agent/AgentChatSidebar', () => ({
  default: ({ agent, onClose }) => (
    <div>
      <div data-testid="chat-sidebar">Sidebar:{agent?.name}</div>
      <button onClick={onClose}>CloseSidebar</button>
    </div>
  ),
}));

vi.mock('@/layouts/resize-layout', () => {
  const ResizableLayout = ({ children }) => <div>{children}</div>;
  ResizableLayout.LeftPanel = ({ children }) => <div>{children}</div>;
  ResizableLayout.RightPanel = ({ children }) => <div>{children}</div>;
  return { ResizableLayout };
});

vi.mock('@/components/stick-to-bottom', () => ({
  default: ({ children }) => <div>{children}</div>,
}));

// Lightweight stubs that expose all the callback wiring we want to exercise.
vi.mock('@/components/marketplace/marketplace-agent-card', () => ({
  MarketplaceAgentCard: ({ agent, onFork, onUnpublish, onSelect }) => (
    <div data-testid={`agent-card-${agent.id}`}>
      <span>{agent.name}</span>
      <button onClick={() => onFork(agent, 'agent')}>fork-agent-{agent.id}</button>
      <button onClick={() => onSelect(agent)}>select-agent-{agent.id}</button>
      <button onClick={() => onUnpublish(agent, 'agent')}>unpublish-agent-{agent.id}</button>
    </div>
  ),
}));

vi.mock('@/components/marketplace/marketplace-flow-card', () => ({
  MarketplaceFlowCard: ({ flow, onFork, onUnpublish, onSelect }) => (
    <div data-testid={`flow-card-${flow.id}`}>
      <span>{flow.name}</span>
      <button onClick={() => onFork(flow, 'flows')}>fork-flow-{flow.id}</button>
      <button onClick={() => onSelect(flow)}>select-flow-{flow.id}</button>
      <button onClick={() => onUnpublish(flow, 'flows')}>unpublish-flow-{flow.id}</button>
    </div>
  ),
}));

vi.mock('@/components/marketplace/marketplace-toolbar', () => ({
  MarketplaceToolbar: ({ mode, onModeChange }) => (
    <div data-testid="toolbar">
      <span>mode:{mode}</span>
      <button onClick={() => onModeChange('agent')}>set-agent</button>
      <button onClick={() => onModeChange('flows')}>set-flows</button>
      <button onClick={() => onModeChange('all')}>set-all</button>
    </div>
  ),
}));

vi.mock('@/components/marketplace/fork-asset-modal', () => ({
  ForkAssetModal: ({ asset, open, isSubmitting, error, onOpenChange, onSubmit }) =>
    open ? (
      <div data-testid="fork-modal">
        <span data-testid="fork-modal-name">{asset?.name}</span>
        {error ? <span data-testid="fork-modal-error">{error}</span> : null}
        {isSubmitting ? <span data-testid="fork-modal-submitting">submitting</span> : null}
        <button onClick={() => onSubmit({ name: 'New Name', description: 'New Desc' })}>
          submit-fork
        </button>
        <button onClick={() => onOpenChange(false)}>close-fork</button>
      </div>
    ) : null,
}));

vi.mock('@/components/marketplace/marketplace-precheck-modal', () => ({
  MarketplacePrecheckModal: ({ open, action, asset, executeMessage, onClose, onContinue }) =>
    open ? (
      <div data-testid="precheck-modal">
        <span data-testid="precheck-action">{action}</span>
        <span data-testid="precheck-asset-type">{asset?.type}</span>
        <span data-testid="precheck-asset-name">{asset?.name}</span>
        <span data-testid="precheck-msg">{executeMessage}</span>
        <button onClick={onContinue}>precheck-continue</button>
        <button onClick={onClose}>precheck-close</button>
      </div>
    ) : null,
}));

vi.mock('@/components/agent/AgentUnpublishDialog', () => ({
  AgentUnpublishDialog: ({ open, onOpenChange, agentName, busy, onConfirm }) =>
    open ? (
      <div data-testid="unpublish-dialog">
        <span data-testid="unpublish-name">{agentName}</span>
        {busy ? <span data-testid="unpublish-busy">busy</span> : null}
        <button onClick={onConfirm}>unpublish-confirm</button>
        <button onClick={() => onOpenChange(false)}>unpublish-cancel</button>
      </div>
    ) : null,
}));

vi.mock('sonner', () => {
  const toastFn = (...args) => mocks.toast(...args);
  toastFn.success = (...args) => mocks.toastSuccess(...args);
  toastFn.error = (...args) => mocks.toastError(...args);
  toastFn.info = (...args) => mocks.toastInfo(...args);
  return { toast: toastFn };
});

function listResponse({ agents = [], flows = [], metadata } = {}) {
  return {
    data: {
      agents,
      flows,
      metadata: metadata ?? {
        totals: {
          agents: agents.length,
          flows: flows.length,
          combined: agents.length + flows.length,
        },
        returned: {
          agents: agents.length,
          flows: flows.length,
          combined: agents.length + flows.length,
        },
      },
    },
  };
}

const AGENT = {
  id: 'a-1',
  name: 'Agent One',
  description: 'Agent description',
  type: 'agent',
};

const FLOW = {
  id: 'f-1',
  name: 'Flow One',
  description: 'Flow description',
  latest_version: '2',
  type: 'flow',
};

function renderMarketplace(initialEntry = '/marketplace') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/marketplace" element={<Marketplace />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.sidebarState = {
    selectedAgent: null,
    selectAgent: vi.fn(),
    clearAgentSelection: vi.fn(),
  };
  mocks.getMarketplaceAssets.mockResolvedValue(listResponse({ agents: [AGENT], flows: [FLOW] }));
  mocks.useMarketplaceSkills.mockReturnValue({ skills: [], loading: false, error: null });
});

describe('Marketplace coverage (helpers and message resolvers)', () => {
  it('renders the default loaded listing', async () => {
    renderMarketplace('/marketplace');
    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());
    expect(screen.getByText('Flow One')).toBeInTheDocument();
  });

  it.each([
    [400, 'errors.list400'],
    [401, 'errors.list401'],
    [403, 'errors.list403'],
    [404, 'errors.list404'],
  ])('shows mapped list error message for status %s', async (status, expectedKey) => {
    mocks.getMarketplaceAssets.mockRejectedValueOnce({ response: { status } });
    renderMarketplace('/marketplace');
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(expectedKey);
    });
  });

  it('uses response.data.message for unmapped list error status', async () => {
    mocks.getMarketplaceAssets.mockRejectedValueOnce({
      response: { status: 500, data: { message: 'server boom' } },
    });
    renderMarketplace('/marketplace');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('server boom'));
  });

  it('uses response.data.error for unmapped list error when message missing', async () => {
    mocks.getMarketplaceAssets.mockRejectedValueOnce({
      response: { status: 500, data: { error: 'data error field' } },
    });
    renderMarketplace('/marketplace');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('data error field'));
  });

  it('uses error.message for unmapped list error when response data empty', async () => {
    mocks.getMarketplaceAssets.mockRejectedValueOnce({
      response: { status: 500, data: {} },
      message: 'raw message',
    });
    renderMarketplace('/marketplace');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('raw message'));
  });

  it('falls back to listFallback when there is no usable error info', async () => {
    mocks.getMarketplaceAssets.mockRejectedValueOnce({});
    renderMarketplace('/marketplace');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('errors.listFallback'));
  });

  it('clears agents and flows on error at offset 0', async () => {
    mocks.getMarketplaceAssets.mockRejectedValueOnce({});
    renderMarketplace('/marketplace');
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(screen.queryByText('Agent One')).not.toBeInTheDocument();
  });
});

describe('Marketplace coverage (getCombinedCount branches)', () => {
  it('uses metadata.totals.combined when finite', async () => {
    mocks.getMarketplaceAssets.mockResolvedValueOnce(
      listResponse({
        agents: [AGENT],
        flows: [FLOW],
        metadata: {
          totals: { combined: 7 },
          returned: { combined: 2 },
        },
      })
    );
    renderMarketplace('/marketplace');
    await waitFor(() => expect(screen.getByText('results.loadMore')).toBeInTheDocument());
  });

  it('sums agents+flows when combined is missing in totals', async () => {
    mocks.getMarketplaceAssets.mockResolvedValueOnce(
      listResponse({
        agents: [AGENT],
        flows: [FLOW],
        metadata: {
          totals: { agents: 3, flows: 4 },
          returned: { agents: 1, flows: 1 },
        },
      })
    );
    renderMarketplace('/marketplace');
    await waitFor(() => expect(screen.getByText('results.loadMore')).toBeInTheDocument());
  });

  it('falls back to loaded counts when totals bucket missing entirely', async () => {
    mocks.getMarketplaceAssets.mockResolvedValueOnce(
      listResponse({
        agents: [AGENT],
        flows: [FLOW],
        metadata: { returned: {} },
      })
    );
    renderMarketplace('/marketplace');
    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText('results.endReached')).toBeInTheDocument());
  });
});

describe('Marketplace coverage (unpublish flow)', () => {
  it('unpublishes an agent successfully and removes it', async () => {
    const user = userEvent.setup();
    mocks.unpublishAgent.mockResolvedValueOnce({});
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());
    await user.click(screen.getByText('unpublish-agent-a-1'));

    expect(screen.getByTestId('unpublish-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('unpublish-name')).toHaveTextContent('Agent One');

    await user.click(screen.getByText('unpublish-confirm'));

    await waitFor(() => expect(mocks.unpublishAgent).toHaveBeenCalledWith('a-1'));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Unpublished successfully.')
    );
    await waitFor(() => expect(screen.queryByTestId('agent-card-a-1')).not.toBeInTheDocument());
  });

  it('unpublishes a flow successfully and removes it', async () => {
    const user = userEvent.setup();
    mocks.unpublishFlow.mockResolvedValueOnce({});
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Flow One')).toBeInTheDocument());
    await user.click(screen.getByText('unpublish-flow-f-1'));
    await user.click(screen.getByText('unpublish-confirm'));

    await waitFor(() => expect(mocks.unpublishFlow).toHaveBeenCalledWith('f-1'));
    await waitFor(() => expect(screen.queryByTestId('flow-card-f-1')).not.toBeInTheDocument());
  });

  it('shows error toast when unpublish fails (response.data.message)', async () => {
    const user = userEvent.setup();
    mocks.unpublishAgent.mockRejectedValueOnce({
      response: { data: { message: 'cannot unpublish' } },
    });
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());
    await user.click(screen.getByText('unpublish-agent-a-1'));
    await user.click(screen.getByText('unpublish-confirm'));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('cannot unpublish'));
    expect(screen.getByTestId('agent-card-a-1')).toBeInTheDocument();
  });

  it('shows error toast using error.message when response data missing', async () => {
    const user = userEvent.setup();
    mocks.unpublishFlow.mockRejectedValueOnce({ message: 'plain error' });
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Flow One')).toBeInTheDocument());
    await user.click(screen.getByText('unpublish-flow-f-1'));
    await user.click(screen.getByText('unpublish-confirm'));

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('plain error'));
  });

  it('closes the unpublish dialog via onOpenChange when not busy', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());
    await user.click(screen.getByText('unpublish-agent-a-1'));
    expect(screen.getByTestId('unpublish-dialog')).toBeInTheDocument();

    await user.click(screen.getByText('unpublish-cancel'));
    await waitFor(() => expect(screen.queryByTestId('unpublish-dialog')).not.toBeInTheDocument());
  });

  it('does not call unpublish before a target is opened', async () => {
    renderMarketplace('/marketplace');
    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());
    expect(mocks.unpublishAgent).not.toHaveBeenCalled();
    expect(mocks.unpublishFlow).not.toHaveBeenCalled();
  });
});

describe('Marketplace coverage (precheck gate paths)', () => {
  it('opens fork modal for agent after precheck continue', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());
    await user.click(screen.getByText('fork-agent-a-1'));

    expect(screen.getByTestId('precheck-modal')).toBeInTheDocument();
    expect(screen.getByTestId('precheck-action')).toHaveTextContent('fork');
    expect(screen.getByTestId('precheck-asset-type')).toHaveTextContent('agent');

    await user.click(screen.getByText('precheck-continue'));

    await waitFor(() => expect(screen.getByTestId('fork-modal')).toBeInTheDocument());
    expect(screen.getByTestId('fork-modal-name')).toHaveTextContent('Agent One');
  });

  it('does not open fork modal when agent precheck is cancelled', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());
    await user.click(screen.getByText('fork-agent-a-1'));

    expect(screen.getByTestId('precheck-modal')).toBeInTheDocument();
    await user.click(screen.getByText('precheck-close'));

    await waitFor(() => expect(screen.queryByTestId('precheck-modal')).not.toBeInTheDocument());
    expect(screen.queryByTestId('fork-modal')).not.toBeInTheDocument();
  });

  it('opens fork modal directly for flows (no precheck for flow fork)', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Flow One')).toBeInTheDocument());
    await user.click(screen.getByText('fork-flow-f-1'));

    await waitFor(() => expect(screen.getByTestId('fork-modal')).toBeInTheDocument());
    expect(screen.queryByTestId('precheck-modal')).not.toBeInTheDocument();
  });

  it('selects agent after execute precheck continue', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());
    await user.click(screen.getByText('select-agent-a-1'));

    expect(screen.getByTestId('precheck-action')).toHaveTextContent('execute');
    await user.click(screen.getByText('precheck-continue'));

    await waitFor(() =>
      expect(mocks.sidebarState.selectAgent).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'a-1' })
      )
    );
  });

  it('does not select agent when execute precheck is cancelled', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());
    await user.click(screen.getByText('select-agent-a-1'));
    await user.click(screen.getByText('precheck-close'));

    await waitFor(() => expect(screen.queryByTestId('precheck-modal')).not.toBeInTheDocument());
    expect(mocks.sidebarState.selectAgent).not.toHaveBeenCalled();
  });

  it('navigates to flow editor after execute precheck continue', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Flow One')).toBeInTheDocument());
    await user.click(screen.getByText('select-flow-f-1'));

    expect(screen.getByTestId('precheck-action')).toHaveTextContent('execute');
    expect(screen.getByTestId('precheck-asset-type')).toHaveTextContent('flow');
    await user.click(screen.getByText('precheck-continue'));

    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith(
        '/flows/f-1',
        expect.objectContaining({
          state: expect.objectContaining({ pageMode: 'edit', from: 'marketplace' }),
        })
      )
    );
  });

  it('does not navigate to flow editor when execute precheck cancelled', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Flow One')).toBeInTheDocument());
    await user.click(screen.getByText('select-flow-f-1'));
    await user.click(screen.getByText('precheck-close'));

    await waitFor(() => expect(screen.queryByTestId('precheck-modal')).not.toBeInTheDocument());
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('cancels a previous precheck gate when a new one opens', async () => {
    const user = userEvent.setup();
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());
    await user.click(screen.getByText('fork-agent-a-1'));
    expect(screen.getByTestId('precheck-action')).toHaveTextContent('fork');

    await user.click(screen.getByText('select-agent-a-1'));
    await waitFor(() => expect(screen.getByTestId('precheck-action')).toHaveTextContent('execute'));
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});

describe('Marketplace coverage (fork submit branches)', () => {
  it('forks an agent and navigates to its editor', async () => {
    const user = userEvent.setup();
    mocks.forkMarketplaceAgent.mockResolvedValueOnce({ data: { id: 'new-agent' } });
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());
    await user.click(screen.getByText('fork-agent-a-1'));
    await user.click(screen.getByText('precheck-continue'));
    await waitFor(() => expect(screen.getByTestId('fork-modal')).toBeInTheDocument());

    await user.click(screen.getByText('submit-fork'));

    await waitFor(() =>
      expect(mocks.forkMarketplaceAgent).toHaveBeenCalledWith('a-1', {
        name: 'New Name',
        description: 'New Desc',
      })
    );
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/agents/new-agent/edit'));
    expect(mocks.toastSuccess).toHaveBeenCalledWith('toast.forkSuccess');
  });

  it('forks a flow and navigates with edit intent', async () => {
    const user = userEvent.setup();
    mocks.forkMarketplaceFlow.mockResolvedValueOnce({ data: { id: 'new-flow' } });
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Flow One')).toBeInTheDocument());
    await user.click(screen.getByText('fork-flow-f-1'));
    await waitFor(() => expect(screen.getByTestId('fork-modal')).toBeInTheDocument());

    await user.click(screen.getByText('submit-fork'));

    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith('/flows/new-flow', {
        state: { flowOpenIntent: 'edit', from: 'marketplace' },
      })
    );
  });

  it('reads id directly from response when there is no data wrapper', async () => {
    const user = userEvent.setup();
    mocks.forkMarketplaceFlow.mockResolvedValueOnce({ id: 'flat-flow' });
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Flow One')).toBeInTheDocument());
    await user.click(screen.getByText('fork-flow-f-1'));
    await waitFor(() => expect(screen.getByTestId('fork-modal')).toBeInTheDocument());
    await user.click(screen.getByText('submit-fork'));

    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith('/flows/flat-flow', expect.anything())
    );
  });

  it('shows fork error when response has no id (forkMissingId)', async () => {
    const user = userEvent.setup();
    mocks.forkMarketplaceFlow.mockResolvedValueOnce({ data: {} });
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Flow One')).toBeInTheDocument());
    await user.click(screen.getByText('fork-flow-f-1'));
    await waitFor(() => expect(screen.getByTestId('fork-modal')).toBeInTheDocument());
    await user.click(screen.getByText('submit-fork'));

    await waitFor(() =>
      expect(screen.getByTestId('fork-modal-error')).toHaveTextContent('errors.forkMissingId')
    );
  });

  it.each([
    [400, 'errors.fork400'],
    [401, 'errors.fork401'],
    [403, 'errors.fork403'],
    [404, 'errors.fork404'],
    [409, 'errors.fork409'],
  ])('maps fork error status %s to a message', async (status, expectedKey) => {
    const user = userEvent.setup();
    mocks.forkMarketplaceFlow.mockRejectedValueOnce({ response: { status } });
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Flow One')).toBeInTheDocument());
    await user.click(screen.getByText('fork-flow-f-1'));
    await waitFor(() => expect(screen.getByTestId('fork-modal')).toBeInTheDocument());
    await user.click(screen.getByText('submit-fork'));

    await waitFor(() =>
      expect(screen.getByTestId('fork-modal-error')).toHaveTextContent(expectedKey)
    );
  });

  it('falls back to forkFallback for unmapped fork error', async () => {
    const user = userEvent.setup();
    mocks.forkMarketplaceFlow.mockRejectedValueOnce({});
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Flow One')).toBeInTheDocument());
    await user.click(screen.getByText('fork-flow-f-1'));
    await waitFor(() => expect(screen.getByTestId('fork-modal')).toBeInTheDocument());
    await user.click(screen.getByText('submit-fork'));

    await waitFor(() =>
      expect(screen.getByTestId('fork-modal-error')).toHaveTextContent('errors.forkFallback')
    );
  });

  it('closes the fork modal via onOpenChange', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('Flow One')).toBeInTheDocument());
    await user.click(screen.getByText('fork-flow-f-1'));
    await waitFor(() => expect(screen.getByTestId('fork-modal')).toBeInTheDocument());

    await user.click(screen.getByText('close-fork'));
    await waitFor(() => expect(screen.queryByTestId('fork-modal')).not.toBeInTheDocument());
  });
});

describe('Marketplace coverage (search, chips and empty states)', () => {
  it('clears the search input via the X button', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace?search=hello');

    const input = await screen.findByRole('searchbox');
    expect(input).toHaveValue('hello');

    await user.click(screen.getByRole('button', { name: 'search.clear' }));
    expect(input).toHaveValue('');
  });

  it('renders active chips and clears all filters', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace?search=resume&only=agent');

    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());

    const clearAll = screen.getByText('filters.clearAll');
    await user.click(clearAll);

    await waitFor(() =>
      expect(mocks.getMarketplaceAssets).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: '', only: undefined })
      )
    );
  });

  it('removes the mode chip via its remove button', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace?only=agent');

    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());
    const removeButtons = screen.getAllByRole('button', { name: 'filters.remove' });
    await user.click(removeButtons[0]);

    await waitFor(() =>
      expect(mocks.getMarketplaceAssets).toHaveBeenLastCalledWith(
        expect.objectContaining({ only: undefined })
      )
    );
  });

  it('shows empty state with query text when search yields no results', async () => {
    mocks.getMarketplaceAssets.mockResolvedValueOnce(listResponse({ agents: [], flows: [] }));
    renderMarketplace('/marketplace?search=missing');

    await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument());
    expect(screen.getByText('empty.noResults')).toBeInTheDocument();
  });

  it('shows empty state with noAssets when no search and no results', async () => {
    mocks.getMarketplaceAssets.mockResolvedValueOnce(listResponse({ agents: [], flows: [] }));
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument());
    expect(screen.getByText('empty.noAssets')).toBeInTheDocument();
  });

  it('changes mode through the toolbar and resets offset', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace');

    await waitFor(() => expect(mocks.getMarketplaceAssets).toHaveBeenCalled());
    await user.click(screen.getByText('set-flows'));

    await waitFor(() =>
      expect(mocks.getMarketplaceAssets).toHaveBeenLastCalledWith(
        expect.objectContaining({ only: 'flows', offset: 0 })
      )
    );
  });

  it('renders the agent sidebar panel when an agent is selected', async () => {
    mocks.sidebarState.selectedAgent = { id: 'a-1', name: 'Agent One' };
    renderMarketplace('/marketplace');

    await waitFor(() =>
      expect(screen.getByTestId('chat-sidebar')).toHaveTextContent('Sidebar:Agent One')
    );
  });
});

describe('Marketplace coverage (limit clamping and query params)', () => {
  it('clamps an out-of-range limit to the maximum', async () => {
    renderMarketplace('/marketplace?limit=9999');
    await waitFor(() =>
      expect(mocks.getMarketplaceAssets).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 100 })
      )
    );
  });

  it('falls back to default limit when limit is invalid', async () => {
    renderMarketplace('/marketplace?limit=abc');
    await waitFor(() =>
      expect(mocks.getMarketplaceAssets).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 20 })
      )
    );
  });

  it('normalizes an unknown only value to all (passes only undefined)', async () => {
    renderMarketplace('/marketplace?only=bogus');
    await waitFor(() =>
      expect(mocks.getMarketplaceAssets).toHaveBeenCalledWith(
        expect.objectContaining({ only: undefined })
      )
    );
  });
});

describe('Marketplace coverage (search debounce, scroll load-more, id guards)', () => {
  it('debounces search input and triggers a new query with the trimmed value', async () => {
    renderMarketplace('/marketplace');
    await waitFor(() => expect(mocks.getMarketplaceAssets).toHaveBeenCalled());

    const input = screen.getByRole('searchbox');
    // onChange handler (615) + debounce effect (200-202) + updateQuery search set (184)
    fireEvent.change(input, { target: { value: '  resume  ' } });

    await waitFor(
      () =>
        expect(mocks.getMarketplaceAssets).toHaveBeenLastCalledWith(
          expect.objectContaining({ search: 'resume', offset: 0 })
        ),
      { timeout: 2000 }
    );
  });

  it('removes the search chip which clears the search and re-queries', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace?search=resume');

    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());

    // The search chip remove button (368-369) clears the search.
    const removeButtons = screen.getAllByRole('button', { name: 'filters.remove' });
    await user.click(removeButtons[removeButtons.length - 1]);

    await waitFor(() =>
      expect(mocks.getMarketplaceAssets).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: '' })
      )
    );
  });

  it('loads more items on scroll near the bottom and merges by id', async () => {
    const AGENT_TWO = { id: 'a-2', name: 'Agent Two', description: 'd2', type: 'agent' };
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets
      .mockResolvedValueOnce(
        listResponse({
          agents: [AGENT],
          flows: [],
          metadata: {
            totals: { agents: 2, flows: 0, combined: 2 },
            returned: { agents: 1, flows: 0, combined: 1 },
          },
        })
      )
      .mockResolvedValueOnce(
        listResponse({
          agents: [AGENT, AGENT_TWO], // AGENT is duplicate -> merge-by-id dedup
          flows: [],
          metadata: {
            totals: { agents: 2, flows: 0, combined: 2 },
            returned: { agents: 2, flows: 0, combined: 2 },
          },
        })
      );

    renderMarketplace('/marketplace?limit=1&offset=0');

    await waitFor(() => expect(screen.getByText('Agent One')).toBeInTheDocument());

    const container = screen.getByTestId('marketplace-scroll-container');
    Object.defineProperty(container, 'scrollHeight', { configurable: true, value: 1200 });
    Object.defineProperty(container, 'clientHeight', { configurable: true, value: 200 });
    Object.defineProperty(container, 'scrollTop', {
      configurable: true,
      writable: true,
      value: 1000,
    });

    fireEvent.scroll(container);

    await waitFor(() =>
      expect(mocks.getMarketplaceAssets).toHaveBeenLastCalledWith(
        expect.objectContaining({ offset: 1 })
      )
    );

    await waitFor(() => expect(screen.getByText('Agent Two')).toBeInTheDocument());
    // dedup: still only one Agent One card
    expect(screen.getAllByTestId('agent-card-a-1')).toHaveLength(1);
  });

  it('ignores fork for an asset without an id (precheck gate returns false)', async () => {
    // openPrecheckGate returns Promise.resolve(false) when asset has no id (391).
    // We exercise this by forking an agent that has no id.
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets.mockResolvedValue(
      listResponse({ agents: [{ name: 'No Id Agent' }], flows: [] })
    );
    const user = userEvent.setup();
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('No Id Agent')).toBeInTheDocument());
    // card stub uses agent.id (undefined) in the button text
    await user.click(screen.getByText((c, el) => el?.tagName === 'BUTTON' && c === 'fork-agent-'));

    // No precheck modal and no fork modal because the gate resolves false.
    await waitFor(() => expect(screen.queryByTestId('precheck-modal')).not.toBeInTheDocument());
    expect(screen.queryByTestId('fork-modal')).not.toBeInTheDocument();
  });

  it('ignores select for an agent without an id', async () => {
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets.mockResolvedValue(
      listResponse({ agents: [{ name: 'No Id Agent' }], flows: [] })
    );
    const user = userEvent.setup();
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('No Id Agent')).toBeInTheDocument());
    await user.click(
      screen.getByText((c, el) => el?.tagName === 'BUTTON' && c === 'select-agent-')
    );

    await waitFor(() => expect(screen.queryByTestId('precheck-modal')).not.toBeInTheDocument());
    expect(mocks.sidebarState.selectAgent).not.toHaveBeenCalled();
  });

  it('ignores select for a flow without an id', async () => {
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets.mockResolvedValue(
      listResponse({ agents: [], flows: [{ name: 'No Id Flow' }] })
    );
    const user = userEvent.setup();
    renderMarketplace('/marketplace');

    await waitFor(() => expect(screen.getByText('No Id Flow')).toBeInTheDocument());
    await user.click(screen.getByText((c, el) => el?.tagName === 'BUTTON' && c === 'select-flow-'));

    await waitFor(() => expect(screen.queryByTestId('precheck-modal')).not.toBeInTheDocument());
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
});

describe('Marketplace coverage (skills API mode)', () => {
  it('uses useMarketplaceSkills hook and not getMarketplaceAssets when in skills mode', async () => {
    mocks.useMarketplaceSkills.mockReturnValue({
      skills: [{ id: 's-1', name: 'My Skill', description: 'A skill.' }],
      loading: false,
      error: null,
    });

    renderMarketplace('/marketplace?only=skills');

    await waitFor(() => expect(screen.getByText('My Skill')).toBeInTheDocument());
    expect(mocks.getMarketplaceAssets).not.toHaveBeenCalled();
    expect(mocks.useMarketplaceSkills).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: true })
    );
  });

  it('shows an error alert when the skills API fails', async () => {
    mocks.useMarketplaceSkills.mockReturnValue({
      skills: [],
      loading: false,
      error: { response: { status: 404 } },
    });

    renderMarketplace('/marketplace?only=skills');

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
  });
});
