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
  precheck: {
    titleFork: 'Precheck before fork',
    titleExecute: 'Precheck before execute',
    running: 'Running compatibility checks...',
    variables: {
      add: 'Add',
      addAria: 'Add value for {{variableKey}}',
      placeholder: 'Enter variable value',
    },
    footer: {
      continue: 'Continue',
      rerun: 'Rerun precheck',
      close: 'Close',
    },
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
  precheckMarketplaceAgent: vi.fn(),
  precheckMarketplaceFlow: vi.fn(),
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
  precheckMarketplaceAgent: (...args) => mocks.precheckMarketplaceAgent(...args),
  precheckMarketplaceFlow: (...args) => mocks.precheckMarketplaceFlow(...args),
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
    mocks.precheckMarketplaceAgent.mockReset();
    mocks.precheckMarketplaceFlow.mockReset();
    mocks.toastSuccess.mockReset();
    mocks.toastInfo.mockReset();
    mocks.toast.mockReset();

    mocks.precheckMarketplaceAgent.mockResolvedValue({
      data: {
        overall_status: 'passed',
        can_fork: true,
        can_execute: true,
        checks: [],
        summary: { passed: 1, failed: 0, blocked: 0 },
        agent: { id: 'a-1', name: 'Agent One' },
      },
    });

    mocks.precheckMarketplaceFlow.mockResolvedValue({
      data: {
        overall_status: 'passed',
        can_fork: true,
        can_execute: true,
        checks: [],
        summary: { passed: 1, failed: 0, blocked: 0 },
        flow: { id: 'f-1', name: 'Flow One' },
      },
    });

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
      expect(mocks.precheckMarketplaceAgent).toHaveBeenCalledWith('a-1', {
        action: 'fork',
      });
    });

    await user.click(screen.getByRole('button', { name: t('precheck.footer.continue') }));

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

  it('runs execute precheck before opening flow editor from marketplace flow card', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace?only=flows');

    await waitFor(() => {
      expect(screen.getByText('Flow One')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Flow One/i }));

    await waitFor(() => {
      expect(mocks.precheckMarketplaceFlow).toHaveBeenCalledWith('f-1', {
        action: 'execute',
      });
    });

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/flows/f-1', {
        state: {
          flowData: {
            id: 'f-1',
            name: 'Flow One',
            description: 'Flow description',
            latest_version: '2',
            latestVersion: undefined,
            version: undefined,
          },
          pageMode: 'edit',
          from: 'marketplace',
        },
      });
    });
  });

  it('keeps flow execution blocked when flow precheck returns blocked', async () => {
    const user = userEvent.setup();
    mocks.precheckMarketplaceFlow.mockResolvedValueOnce({
      data: {
        overall_status: 'blocked',
        can_fork: false,
        can_execute: false,
        checks: [
          {
            id: 'blocked-flow-1',
            code: 'tool_capability_missing',
            status: 'blocked',
            title: 'Tool capability missing',
            message: 'Required tool is unavailable.',
          },
        ],
        summary: { passed: 0, failed: 0, blocked: 1 },
      },
    });

    renderMarketplace('/marketplace?only=flows');

    await waitFor(() => {
      expect(screen.getByText('Flow One')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Flow One/i }));

    await waitFor(() => {
      expect(mocks.precheckMarketplaceFlow).toHaveBeenCalledWith('f-1', {
        action: 'execute',
      });
    });

    const continueButton = await screen.findByRole('button', {
      name: t('precheck.footer.continue'),
    });
    expect(continueButton).toBeDisabled();
    expect(mocks.navigate).not.toHaveBeenCalledWith('/flows/f-1', expect.anything());
  });

  it('keeps fork blocked when precheck returns blocked', async () => {
    const user = userEvent.setup();
    mocks.precheckMarketplaceAgent.mockResolvedValueOnce({
      data: {
        overall_status: 'blocked',
        can_fork: false,
        can_execute: false,
        checks: [
          {
            id: 'blocked-1',
            code: 'model_access_denied',
            status: 'blocked',
            title: 'Model access denied',
            message: 'Access to model is blocked.',
          },
        ],
        summary: { passed: 0, failed: 0, blocked: 1 },
      },
    });

    renderMarketplace('/marketplace?only=agent');

    await waitFor(() => {
      expect(screen.getByText('Agent One')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: t('card.fork') })[0]);

    const continueButton = await screen.findByRole('button', {
      name: t('precheck.footer.continue'),
    });
    expect(continueButton).toBeDisabled();
    expect(screen.queryByRole('button', { name: t('forkModal.forkNow') })).not.toBeInTheDocument();
  });

  it('reveals variable input only after clicking Add in fork precheck modal', async () => {
    const user = userEvent.setup();
    mocks.precheckMarketplaceAgent.mockResolvedValueOnce({
      data: {
        overall_status: 'failed',
        can_fork: true,
        can_execute: false,
        checks: [
          {
            id: 'failed-variable-1',
            code: 'missing_variable',
            status: 'failed',
            title: 'Missing variable',
            message: 'API key is required.',
            metadata: {
              variable_key: 'OPENAI_API_KEY',
              description: 'Provide API key',
              sensitive: true,
            },
          },
        ],
        summary: { passed: 0, failed: 1, blocked: 0 },
      },
    });

    renderMarketplace('/marketplace?only=agent');

    await waitFor(() => {
      expect(screen.getByText('Agent One')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: t('card.fork') })[0]);

    await waitFor(() => {
      expect(mocks.precheckMarketplaceAgent).toHaveBeenCalledWith('a-1', {
        action: 'fork',
      });
    });

    expect(
      screen.queryByRole('button', { name: t('precheck.variables.save') })
    ).not.toBeInTheDocument();

    expect(
      screen.queryByPlaceholderText(t('precheck.variables.placeholder'))
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', {
        name: t('precheck.variables.addAria', { variableKey: 'OPENAI_API_KEY' }),
      })
    );

    expect(screen.getByPlaceholderText(t('precheck.variables.placeholder'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('precheck.variables.save') })).toBeInTheDocument();
  });

  it('runs execute precheck before opening marketplace agent sidebar', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace?only=agent');

    await waitFor(() => {
      expect(screen.getByText('Agent One')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: /Agent One/i })[0]);

    await waitFor(() => {
      expect(mocks.precheckMarketplaceAgent).toHaveBeenCalledWith('a-1', {
        action: 'execute',
      });
    });

    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: t('precheck.footer.continue') })
      ).not.toBeInTheDocument();
    });

    await waitFor(() => {
      expect(mocks.sidebarState.selectAgent).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'a-1', name: 'Agent One' })
      );
    });
  });

  it('opens agent chat sidebar when marketplace agent card is selected', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace?only=agent');

    await waitFor(() => {
      expect(screen.getByText('Agent One')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: /Agent One/i })[0]);

    await waitFor(() => {
      expect(mocks.sidebarState.selectAgent).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'a-1', name: 'Agent One' })
      );
    });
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
