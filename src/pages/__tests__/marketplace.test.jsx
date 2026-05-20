import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import Marketplace from '../Marketplace';

const translations = {
  toolbar: {
    flows: 'Flows',
  },
  search: {
    aria: 'Search marketplace',
  },
  card: {
    fork: 'Fork',
  },
  forkModal: {
    forkNow: 'Fork Now',
  },
  toast: {
    forkSuccess: 'Fork created successfully.',
  },
};

function t(key, options = {}) {
  const nested = key.split('.').reduce((acc, part) => acc?.[part], translations);
  const value = typeof nested === 'string' ? nested : key;

  return value.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, token) => String(options[token] ?? ''));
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
  toast: vi.fn(),
  toastSuccess: vi.fn(),
  toastInfo: vi.fn(),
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
}));

vi.mock('@/components/app-layout/useAgentSidebar', () => ({
  useAgentSidebar: () => mocks.sidebarState,
}));

vi.mock('@/components/agent/AgentChatSidebar', () => ({
  default: ({ agent, onClose }) => (
    <div>
      <div data-testid="marketplace-chat-sidebar">Sidebar:{agent?.name}</div>
      <button onClick={onClose}>CloseSidebar</button>
    </div>
  ),
}));

vi.mock('@/layouts/resize-layout', () => {
  const ResizableLayout = ({ children }) => <div>{children}</div>;
  const LeftPanel = ({ children }) => <div>{children}</div>;
  const RightPanel = ({ children }) => <div>{children}</div>;

  ResizableLayout.LeftPanel = LeftPanel;
  ResizableLayout.RightPanel = RightPanel;

  return { ResizableLayout };
});

vi.mock('@/components/stick-to-bottom', () => ({
  default: ({ children }) => <div>{children}</div>,
}));

vi.mock('sonner', () => {
  const toastFn = (...args) => mocks.toast(...args);
  toastFn.success = (...args) => mocks.toastSuccess(...args);
  toastFn.info = (...args) => mocks.toastInfo(...args);
  return { toast: toastFn };
});

function makeListResponse({ agents = [], flows = [], offset = 0, limit = 20, totals } = {}) {
  const totalAgents = totals?.agents ?? agents.length;
  const totalFlows = totals?.flows ?? flows.length;

  return {
    data: {
      agents,
      flows,
      metadata: {
        offset,
        limit,
        totals: {
          agents: totalAgents,
          flows: totalFlows,
          combined: totalAgents + totalFlows,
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

function renderMarketplace(initialEntry = '/marketplace') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/marketplace" element={<Marketplace />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('Marketplace page', () => {
  beforeEach(() => {
    vi.useRealTimers();
    mocks.navigate.mockReset();
    mocks.sidebarState = {
      selectedAgent: null,
      selectAgent: vi.fn(),
      clearAgentSelection: vi.fn(),
    };
    mocks.getMarketplaceAssets.mockReset();
    mocks.forkMarketplaceAgent.mockReset();
    mocks.forkMarketplaceFlow.mockReset();
    mocks.toastSuccess.mockReset();
    mocks.toastInfo.mockReset();
    mocks.toast.mockReset();

    mocks.getMarketplaceAssets.mockResolvedValue(
      makeListResponse({
        agents: [
          {
            id: 'a-1',
            name: 'Agent One',
            description: 'Agent description',
            visibility: 'public',
            fork_count: 3,
            execution_count: 25,
            is_owned_by_me: false,
            can_fork: true,
            provider: 'OpenAI',
            model: 'gpt-4o',
          },
        ],
        flows: [
          {
            id: 'f-1',
            name: 'Flow One',
            description: 'Flow description',
            visibility: 'public',
            fork_count: 5,
            execution_count: 10,
            is_owned_by_me: false,
            can_fork: true,
            step_count: 4,
            latest_version: '2',
            status: 'active',
          },
        ],
      })
    );
  });

  it('loads listing from query params', async () => {
    renderMarketplace('/marketplace?only=agent&search=cv&limit=20&offset=40');

    await waitFor(() => {
      expect(mocks.getMarketplaceAssets).toHaveBeenCalledWith({
        search: 'cv',
        limit: 20,
        offset: 40,
        only: 'agent',
      });
    });
  });

  it('switches mode and resets offset', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace?only=agent&limit=20&offset=40');

    await waitFor(() => {
      expect(mocks.getMarketplaceAssets).toHaveBeenCalledTimes(1);
    });

    await user.click(screen.getByRole('button', { name: t('toolbar.flows') }));

    await waitFor(() => {
      expect(mocks.getMarketplaceAssets).toHaveBeenLastCalledWith({
        search: '',
        limit: 20,
        offset: 0,
        only: 'flows',
      });
    });
  });

  it('debounces search and resets offset to zero', async () => {
    vi.useRealTimers();
    renderMarketplace('/marketplace?limit=20&offset=60');

    await waitFor(() => {
      expect(mocks.getMarketplaceAssets).toHaveBeenCalledTimes(1);
    });

    fireEvent.change(screen.getByRole('searchbox', { name: t('search.aria') }), {
      target: { value: 'resume' },
    });

    await waitFor(
      () => {
        expect(mocks.getMarketplaceAssets).toHaveBeenLastCalledWith({
          search: 'resume',
          limit: 20,
          offset: 0,
          only: undefined,
        });
      },
      { timeout: 2000 }
    );
  });

  it('submits fork request and navigates to the new agent', async () => {
    const user = userEvent.setup();
    mocks.forkMarketplaceAgent.mockResolvedValueOnce({ data: { id: 'forked-a-1' } });
    renderMarketplace('/marketplace?only=agent');

    await waitFor(() => {
      expect(screen.getByText('Agent One')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: t('card.fork') })[0]);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: t('forkModal.forkNow') })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: t('forkModal.forkNow') }));

    await waitFor(() => {
      expect(mocks.forkMarketplaceAgent).toHaveBeenCalledWith('a-1', {
        name: 'Agent One',
        description: 'Agent description',
      });
    });

    expect(mocks.toastSuccess).toHaveBeenCalledWith(t('toast.forkSuccess'));
    expect(mocks.navigate).toHaveBeenCalledWith('/agents/forked-a-1/edit');
  });

  it('opens agent chat sidebar when marketplace agent card is selected', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace?only=agent');

    await waitFor(() => {
      expect(screen.getByText('Agent One')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: /Agent One/i })[0]);

    expect(mocks.sidebarState.selectAgent).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'a-1', name: 'Agent One' })
    );
  });

  it('renders chat sidebar when a marketplace agent is selected', async () => {
    mocks.sidebarState.selectedAgent = { id: 'a-1', name: 'Agent One' };
    renderMarketplace('/marketplace?only=agent');

    await waitFor(() => {
      expect(screen.getByTestId('marketplace-chat-sidebar')).toHaveTextContent('Sidebar:Agent One');
    });
  });

  it('focuses search input on slash key press', async () => {
    renderMarketplace('/marketplace');

    await waitFor(() => {
      expect(screen.getByRole('searchbox', { name: t('search.aria') })).toBeInTheDocument();
    });

    fireEvent.keyDown(document, { key: '/' });

    expect(screen.getByRole('searchbox', { name: t('search.aria') })).toHaveFocus();
  });

  it('loads more items on scroll near bottom', async () => {
    mocks.getMarketplaceAssets
      .mockResolvedValueOnce(
        makeListResponse({
          offset: 0,
          limit: 2,
          totals: { agents: 2, flows: 1 },
          agents: [
            {
              id: 'a-1',
              name: 'Agent One',
              description: 'Agent description',
              visibility: 'public',
              fork_count: 3,
              execution_count: 25,
              is_owned_by_me: false,
              can_fork: true,
              provider: 'OpenAI',
              model: 'gpt-4o',
            },
            {
              id: 'a-2',
              name: 'Agent Two',
              description: 'Agent two description',
              visibility: 'public',
              fork_count: 1,
              execution_count: 12,
              is_owned_by_me: false,
              can_fork: true,
              provider: 'OpenAI',
              model: 'gpt-4o-mini',
            },
          ],
          flows: [],
        })
      )
      .mockResolvedValueOnce(
        makeListResponse({
          offset: 2,
          limit: 2,
          totals: { agents: 2, flows: 1 },
          agents: [],
          flows: [
            {
              id: 'f-3',
              name: 'Flow Three',
              description: 'Flow three description',
              visibility: 'public',
              fork_count: 2,
              execution_count: 8,
              is_owned_by_me: false,
              can_fork: true,
              step_count: 6,
              latest_version: '3',
              status: 'active',
            },
          ],
        })
      );

    renderMarketplace('/marketplace?limit=2&offset=0');

    await waitFor(() => {
      expect(mocks.getMarketplaceAssets).toHaveBeenCalledWith({
        search: '',
        limit: 2,
        offset: 0,
        only: undefined,
      });
    });

    await waitFor(() => {
      expect(screen.getByText('Agent Two')).toBeInTheDocument();
    });

    const scrollContainer = screen.getByTestId('marketplace-scroll-container');
    Object.defineProperty(scrollContainer, 'scrollHeight', {
      configurable: true,
      value: 1200,
    });
    Object.defineProperty(scrollContainer, 'clientHeight', {
      configurable: true,
      value: 200,
    });
    Object.defineProperty(scrollContainer, 'scrollTop', {
      configurable: true,
      writable: true,
      value: 1000,
    });

    fireEvent.scroll(scrollContainer);

    await waitFor(() => {
      expect(mocks.getMarketplaceAssets).toHaveBeenLastCalledWith({
        search: '',
        limit: 2,
        offset: 2,
        only: undefined,
      });
    });

    await waitFor(() => {
      expect(screen.getByText('Flow Three')).toBeInTheDocument();
    });
  });
});
