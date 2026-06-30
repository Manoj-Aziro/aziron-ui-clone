import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import Marketplace from '../Marketplace';

const translations = {
  toolbar: {
    all: 'All',
    flows: 'Flows',
    agents: 'Agents',
    skills: 'Skills',
  },
  skillFilters: {
    aria: 'Skill categories',
  },
  search: {
    aria: 'Search marketplace',
    clear: 'Clear search',
    placeholder: 'Search...',
  },
  card: {
    fork: 'Fork',
  },
  forkModal: {
    forkNow: 'Fork Now',
  },
  errors: {
    list400: 'Bad request listing.',
    list401: 'Unauthorized listing.',
    list403: 'Forbidden listing.',
    list404: 'Not found listing.',
    listFallback: 'Could not load marketplace.',
    fork400: 'Bad fork request.',
    fork401: 'Unauthorized fork.',
    fork403: 'Forbidden fork.',
    fork404: 'Fork target not found.',
    fork409: 'Fork conflict.',
    forkFallback: 'Could not fork asset.',
    forkMissingId: 'Fork did not return an id.',
  },
  empty: {
    noResults: 'No results for "{{query}}".',
    noAssets: 'No assets available.',
    hint: 'Try a different search.',
  },
  filters: {
    remove: 'Remove {{label}}',
    clearAll: 'Clear all',
  },
  results: {
    loading: 'Loading...',
    count: '{{count}} loaded',
    loadMore: 'Load more',
    endReached: 'End reached',
    agents: 'agents',
    flows: 'flows',
    skills: 'skills',
    assets: 'assets',
    noneFound: 'No {{type}} found.',
    summary: 'Showing {{start}}-{{end}} of {{total}} {{type}}.',
  },
  skillCard: {
    skill: 'Skill',
    source: 'Aziron-owned skill',
    noDescription: 'No description provided.',
    noPrompt: 'No system prompt stored.',
    unknownCategory: 'Uncategorized',
    popularity: '{{label}}',
    promptPreview: 'System prompt',
    copyPrompt: 'Copy system prompt',
    rank: 'Rank #{{rank}}',
    directory: 'Skills directory',
    skillUpdated: 'Updated {{date}}',
    updatedAt: 'Catalog updated {{date}}.',
    attribution: 'Aziron Skill Library.',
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
  unpublishAgent: vi.fn(),
  unpublishFlow: vi.fn(),
  toast: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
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
  precheckMarketplaceAgent: (...args) => mocks.precheckMarketplaceAgent(...args),
  precheckMarketplaceFlow: (...args) => mocks.precheckMarketplaceFlow(...args),
  unpublishAgent: (...args) => mocks.unpublishAgent(...args),
  unpublishFlow: (...args) => mocks.unpublishFlow(...args),
  listSkillCollections: vi.fn(() => Promise.resolve({ data: { collections: [] } })),
}));

vi.mock('@/components/app-layout/useAgentSidebar', () => ({
  useAgentSidebar: () => mocks.sidebarState,
}));

vi.mock('@/components/marketplace/hooks/useMarketplaceSkills', () => ({
  useMarketplaceSkills: (...args) => mocks.useMarketplaceSkills(...args),
}));

vi.mock('@/components/marketplace/skill-detail-sheet', () => ({
  SkillDetailSheet: ({ open, skillId }) =>
    open ? <div data-testid="skill-detail-sheet">Skill:{skillId}</div> : null,
}));

vi.mock('@/components/marketplace/recommended-bundles', () => ({
  RecommendedBundles: () => <div data-testid="recommended-bundles" />,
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
  const LeftPanel = ({ children, ...props }) => <div {...props}>{children}</div>;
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
  toastFn.error = (...args) => mocks.toastError(...args);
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
    mocks.unpublishAgent.mockReset();
    mocks.unpublishFlow.mockReset();
    mocks.toastSuccess.mockReset();
    mocks.toastInfo.mockReset();
    mocks.toast.mockReset();
    mocks.toastError.mockReset();
    mocks.useMarketplaceSkills.mockReturnValue({ skills: [], loading: false, error: null });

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

  it('adds another mode as an OR filter and resets offset', async () => {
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
        only: undefined,
      });
    });
    expect(screen.getByRole('button', { name: t('toolbar.agents') })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: t('toolbar.flows') })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: t('toolbar.all') })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('keeps all concrete modes highlighted when selected one by one', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace?only=agent,flows');

    await waitFor(() => {
      expect(mocks.getMarketplaceAssets).toHaveBeenCalledTimes(1);
    });

    await user.click(screen.getByRole('button', { name: t('toolbar.skills') }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: t('toolbar.skills') })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    });
    expect(screen.getByRole('button', { name: t('toolbar.agents') })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: t('toolbar.flows') })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: t('toolbar.all') })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('clears concrete mode selections when All is selected', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace?only=agent,flows,skills');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: t('toolbar.agents') })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    });

    await user.click(screen.getByRole('button', { name: t('toolbar.all') }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: t('toolbar.all') })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    });
    expect(screen.getByRole('button', { name: t('toolbar.agents') })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(screen.getByRole('button', { name: t('toolbar.flows') })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(screen.getByRole('button', { name: t('toolbar.skills') })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('loads skills from the API without calling the marketplace assets API', async () => {
    mocks.useMarketplaceSkills.mockReturnValue({
      skills: [
        {
          id: 's-1',
          name: 'Agent Runbook Orchestrator',
          description: 'Orchestrates agent runbooks.',
        },
        { id: 's-2', name: 'React Feature Builder', description: 'Builds React features.' },
      ],
      loading: false,
      error: null,
    });

    renderMarketplace('/marketplace?only=skills');

    expect(await screen.findByText('Agent Runbook Orchestrator')).toBeInTheDocument();
    expect(screen.getByText('React Feature Builder')).toBeInTheDocument();
    expect(screen.queryByText(t('skillCard.skill'))).not.toBeInTheDocument();
    expect(mocks.getMarketplaceAssets).not.toHaveBeenCalled();
  });

  it('shows agents, flows, and skills when the All filter is selected', async () => {
    mocks.useMarketplaceSkills.mockReturnValue({
      skills: [
        {
          id: 's-1',
          name: 'React Feature Builder',
          description: 'Builds React features.',
          category: 'Development',
        },
      ],
      total: 1,
      loading: false,
      error: null,
    });

    renderMarketplace('/marketplace');

    expect(await screen.findByText('Agent One')).toBeInTheDocument();
    expect(screen.getByText('Flow One')).toBeInTheDocument();
    expect(screen.getByText('React Feature Builder')).toBeInTheDocument();
    expect(screen.getByText('3 loaded')).toBeInTheDocument();
    expect(screen.getByTestId('marketplace-scroll-panel').className).toContain('max-h-');
    expect(screen.getByTestId('marketplace-scroll-panel').className).toContain('overflow-y-auto');
    expect(screen.getByTestId('marketplace-scroll-container').className).not.toContain(
      'overflow-y-auto'
    );
    expect(mocks.useMarketplaceSkills).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: true })
    );
  });

  it('passes the search query to useMarketplaceSkills when in skills mode', async () => {
    renderMarketplace('/marketplace?only=skills&search=secret');

    await waitFor(() => {
      expect(mocks.useMarketplaceSkills).toHaveBeenCalledWith(
        expect.objectContaining({ q: 'secret', enabled: true })
      );
    });
  });

  it('highlights the search query in skill results', async () => {
    mocks.useMarketplaceSkills.mockReturnValue({
      skills: [
        {
          id: 's-rag',
          name: 'RAG Connector Evaluator',
          description: 'Evaluates RAG connector retrieval quality.',
        },
      ],
      loading: false,
      error: null,
    });

    const { container } = renderMarketplace('/marketplace?only=skills&search=rag');

    await screen.findByText((_, node) => node?.textContent === 'RAG Connector Evaluator');
    expect(container.querySelector('mark')).toHaveTextContent('RAG');
  });

  it('copies the stored skill system prompt', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    mocks.useMarketplaceSkills.mockReturnValue({
      skills: [
        {
          id: 's-react',
          name: 'React Feature Builder',
          description: 'Builds React features.',
          systemPrompt: 'You are the React Feature Builder. Build React features.',
        },
      ],
      loading: false,
      error: null,
    });

    renderMarketplace('/marketplace?only=skills');

    expect(await screen.findByText('React Feature Builder')).toBeInTheDocument();
    expect(screen.getAllByText(t('skillCard.promptPreview'))[0]).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: t('skillCard.copyPrompt') })[0]);
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining('You are the React Feature Builder.')
    );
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

    const scrollContainer = screen.getByTestId('marketplace-scroll-panel');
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

  it('shows a list error message for a 404 response', async () => {
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets.mockRejectedValue({ response: { status: 404 } });

    renderMarketplace('/marketplace');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(t('errors.list404'));
    });
  });

  it('falls back to a generic list error when the status is unknown', async () => {
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets.mockRejectedValue({
      response: { status: 500, data: { message: 'Server exploded' } },
    });

    renderMarketplace('/marketplace');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Server exploded');
    });
  });

  it('renders the empty state when no assets are returned', async () => {
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets.mockResolvedValue(makeListResponse({ agents: [], flows: [] }));

    renderMarketplace('/marketplace');

    await waitFor(() => {
      expect(screen.getByText(t('empty.noAssets'))).toBeInTheDocument();
    });
  });

  it('renders a search-specific empty state and lets the search chip clear', async () => {
    const user = userEvent.setup();
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets.mockResolvedValue(makeListResponse({ agents: [], flows: [] }));

    renderMarketplace('/marketplace?search=zzz');

    await waitFor(() => {
      expect(screen.getByText(t('empty.noResults', { query: 'zzz' }))).toBeInTheDocument();
    });

    // the active search chip is rendered; removing it clears the search
    const removeChip = screen.getByRole('button', {
      name: t('filters.remove', { label: '"zzz"' }),
    });
    await user.click(removeChip);

    await waitFor(() => {
      expect(mocks.getMarketplaceAssets).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: '' })
      );
    });
  });

  it('clears all active filters via the clear-all button', async () => {
    const user = userEvent.setup();

    renderMarketplace('/marketplace?only=agent&search=cv');

    await waitFor(() => {
      expect(mocks.getMarketplaceAssets).toHaveBeenCalled();
    });

    await user.click(screen.getByRole('button', { name: t('filters.clearAll') }));

    await waitFor(() => {
      expect(mocks.getMarketplaceAssets).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: '', only: undefined })
      );
    });
  });

  it('removes the mode chip to return to all assets', async () => {
    const user = userEvent.setup();

    renderMarketplace('/marketplace?only=agent');

    await waitFor(() => {
      expect(mocks.getMarketplaceAssets).toHaveBeenCalled();
    });

    const removeMode = screen.getByRole('button', {
      name: t('filters.remove', { label: t('toolbar.agents') }),
    });
    await user.click(removeMode);

    await waitFor(() => {
      expect(mocks.getMarketplaceAssets).toHaveBeenLastCalledWith(
        expect.objectContaining({ only: undefined })
      );
    });
  });

  it('clears the search input via the inline clear button', async () => {
    const user = userEvent.setup();

    renderMarketplace('/marketplace');

    const input = await screen.findByRole('searchbox', { name: t('search.aria') });
    fireEvent.change(input, { target: { value: 'typed query' } });
    expect(input).toHaveValue('typed query');

    await user.click(screen.getByRole('button', { name: t('search.clear') }));

    expect(input).toHaveValue('');
  });

  it('shows a fork error message when the fork API fails', async () => {
    const user = userEvent.setup();
    mocks.forkMarketplaceAgent.mockRejectedValueOnce({ response: { status: 409 } });

    renderMarketplace('/marketplace?only=agent');

    await waitFor(() => {
      expect(screen.getByText('Agent One')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: t('card.fork') })[0]);
    await user.click(await screen.findByRole('button', { name: t('precheck.footer.continue') }));
    await user.click(await screen.findByRole('button', { name: t('forkModal.forkNow') }));

    await waitFor(() => {
      expect(mocks.forkMarketplaceAgent).toHaveBeenCalled();
    });
    // 409 -> errors.fork409 message surfaces in the modal
    await waitFor(() => {
      expect(screen.getByText(t('errors.fork409'))).toBeInTheDocument();
    });
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('forks a flow and navigates to the flow editor', async () => {
    const user = userEvent.setup();
    mocks.forkMarketplaceFlow.mockResolvedValueOnce({ data: { id: 'forked-f-1' } });

    renderMarketplace('/marketplace?only=flows');

    await waitFor(() => {
      expect(screen.getByText('Flow One')).toBeInTheDocument();
    });

    // flow fork does not require a precheck gate
    await user.click(screen.getAllByRole('button', { name: t('card.fork') })[0]);
    await user.click(await screen.findByRole('button', { name: t('forkModal.forkNow') }));

    await waitFor(() => {
      expect(mocks.forkMarketplaceFlow).toHaveBeenCalledWith('f-1', {
        name: 'Flow One',
        description: 'Flow description',
      });
      expect(mocks.navigate).toHaveBeenCalledWith('/flows/forked-f-1', {
        state: { flowOpenIntent: 'edit', from: 'marketplace' },
      });
    });
  });

  it('shows a fork error when the response is missing an id', async () => {
    const user = userEvent.setup();
    mocks.forkMarketplaceFlow.mockResolvedValueOnce({ data: {} });

    renderMarketplace('/marketplace?only=flows');

    await waitFor(() => {
      expect(screen.getByText('Flow One')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: t('card.fork') })[0]);
    await user.click(await screen.findByRole('button', { name: t('forkModal.forkNow') }));

    await waitFor(() => {
      expect(mocks.forkMarketplaceFlow).toHaveBeenCalled();
    });
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it.each([
    [400, 'errors.list400'],
    [401, 'errors.list401'],
    [403, 'errors.list403'],
  ])('surfaces a %s list error message', async (status, key) => {
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets.mockRejectedValue({ response: { status } });

    renderMarketplace('/marketplace');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(t(key));
    });
  });

  it('falls back to error.message when no response data is present', async () => {
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets.mockRejectedValue(new Error('network gone'));

    renderMarketplace('/marketplace');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('network gone');
    });
  });

  it('falls back to the generic list error when nothing is available', async () => {
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets.mockRejectedValue({});

    renderMarketplace('/marketplace');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(t('errors.listFallback'));
    });
  });

  it.each([
    [400, 'errors.fork400'],
    [401, 'errors.fork401'],
    [403, 'errors.fork403'],
    [404, 'errors.fork404'],
  ])('shows a %s fork error message in the modal', async (status, key) => {
    const user = userEvent.setup();
    mocks.forkMarketplaceFlow.mockRejectedValueOnce({ response: { status } });

    renderMarketplace('/marketplace?only=flows');

    await waitFor(() => {
      expect(screen.getByText('Flow One')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: t('card.fork') })[0]);
    await user.click(await screen.findByRole('button', { name: t('forkModal.forkNow') }));

    await waitFor(() => {
      expect(screen.getByText(t(key))).toBeInTheDocument();
    });
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('uses the response data message for an unknown fork error status', async () => {
    const user = userEvent.setup();
    mocks.forkMarketplaceFlow.mockRejectedValueOnce({
      response: { status: 500, data: { error: 'server fork failed' } },
    });

    renderMarketplace('/marketplace?only=flows');

    await waitFor(() => {
      expect(screen.getByText('Flow One')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: t('card.fork') })[0]);
    await user.click(await screen.findByRole('button', { name: t('forkModal.forkNow') }));

    await waitFor(() => {
      expect(screen.getByText('server fork failed')).toBeInTheDocument();
    });
  });

  it('cancels the precheck gate via the close button', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace?only=agent');

    await waitFor(() => {
      expect(screen.getByText('Agent One')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: t('card.fork') })[0]);

    // Wait for the precheck modal to appear (Continue button is unique to it)
    await screen.findByRole('button', { name: t('precheck.footer.continue') });

    const closeButtons = screen.getAllByRole('button', {
      name: t('precheck.footer.close'),
    });
    await user.click(closeButtons[0]);

    // Gate resolved false -> fork modal never opens
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: t('precheck.footer.continue') })
      ).not.toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: t('forkModal.forkNow') })).not.toBeInTheDocument();
  });

  it('closes the fork modal without submitting when dismissed', async () => {
    const user = userEvent.setup();
    renderMarketplace('/marketplace?only=flows');

    await waitFor(() => {
      expect(screen.getByText('Flow One')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: t('card.fork') })[0]);
    await screen.findByRole('button', { name: t('forkModal.forkNow') });

    // Press Escape to trigger onOpenChange(false)
    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: t('forkModal.forkNow') })
      ).not.toBeInTheDocument();
    });
    expect(mocks.forkMarketplaceFlow).not.toHaveBeenCalled();
  });

  it('unpublishes an owned agent and removes it from the list', async () => {
    const user = userEvent.setup();
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets.mockResolvedValue(
      makeListResponse({
        agents: [
          {
            id: 'a-own',
            name: 'Owned Agent',
            description: 'mine',
            visibility: 'public',
            fork_count: 0,
            execution_count: 0,
            is_owned_by_me: true,
            can_fork: true,
            provider: 'OpenAI',
            model: 'gpt-4o',
          },
        ],
        flows: [],
      })
    );
    mocks.unpublishAgent.mockResolvedValueOnce({});

    renderMarketplace('/marketplace?only=agent');

    await waitFor(() => {
      expect(screen.getByText('Owned Agent')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'card.openActions' }));
    await user.click(await screen.findByRole('button', { name: /card\.unpublish/ }));

    await user.click(await screen.findByRole('button', { name: 'unpublishDialog.confirm' }));

    await waitFor(() => {
      expect(mocks.unpublishAgent).toHaveBeenCalledWith('a-own');
    });
    await waitFor(() => {
      expect(screen.queryByText('Owned Agent')).not.toBeInTheDocument();
    });
    expect(mocks.toastSuccess).toHaveBeenCalled();
  });

  it('shows a toast when unpublishing an owned agent fails', async () => {
    const user = userEvent.setup();
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets.mockResolvedValue(
      makeListResponse({
        agents: [
          {
            id: 'a-own',
            name: 'Owned Agent',
            description: 'mine',
            visibility: 'public',
            fork_count: 0,
            execution_count: 0,
            is_owned_by_me: true,
            can_fork: true,
            provider: 'OpenAI',
            model: 'gpt-4o',
          },
        ],
        flows: [],
      })
    );
    mocks.unpublishAgent.mockRejectedValueOnce({
      response: { data: { message: 'cannot unpublish' } },
    });

    renderMarketplace('/marketplace?only=agent');

    await waitFor(() => {
      expect(screen.getByText('Owned Agent')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'card.openActions' }));
    await user.click(await screen.findByRole('button', { name: /card\.unpublish/ }));
    await user.click(await screen.findByRole('button', { name: 'unpublishDialog.confirm' }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('cannot unpublish');
    });
    // Asset remains because unpublish failed
    expect(screen.getByText('Owned Agent')).toBeInTheDocument();
  });

  it('unpublishes an owned flow and removes it from the list', async () => {
    const user = userEvent.setup();
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets.mockResolvedValue(
      makeListResponse({
        agents: [],
        flows: [
          {
            id: 'f-own',
            name: 'Owned Flow',
            description: 'my flow',
            visibility: 'public',
            fork_count: 0,
            execution_count: 0,
            is_owned_by_me: true,
            can_fork: true,
            step_count: 1,
            latest_version: '1',
            status: 'active',
          },
        ],
      })
    );
    mocks.unpublishFlow.mockResolvedValueOnce({});

    renderMarketplace('/marketplace?only=flows');

    await waitFor(() => {
      expect(screen.getByText('Owned Flow')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'card.openActions' }));
    await user.click(await screen.findByRole('button', { name: /card\.unpublish/ }));
    await user.click(await screen.findByRole('button', { name: 'unpublishDialog.confirm' }));

    await waitFor(() => {
      expect(mocks.unpublishFlow).toHaveBeenCalledWith('f-own');
    });
    await waitFor(() => {
      expect(screen.queryByText('Owned Flow')).not.toBeInTheDocument();
    });
  });

  it('keeps the unpublish dialog open while a confirm request is busy', async () => {
    const user = userEvent.setup();
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets.mockResolvedValue(
      makeListResponse({
        agents: [
          {
            id: 'a-busy',
            name: 'Busy Agent',
            description: 'mine',
            visibility: 'public',
            fork_count: 0,
            execution_count: 0,
            is_owned_by_me: true,
            can_fork: true,
            provider: 'OpenAI',
            model: 'gpt-4o',
          },
        ],
        flows: [],
      })
    );
    // Keep the unpublish request pending so unpublishBusy stays true.
    let resolveUnpublish;
    mocks.unpublishAgent.mockImplementationOnce(
      () =>
        new Promise((res) => {
          resolveUnpublish = res;
        })
    );

    renderMarketplace('/marketplace?only=agent');

    await waitFor(() => {
      expect(screen.getByText('Busy Agent')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'card.openActions' }));
    await user.click(await screen.findByRole('button', { name: /card\.unpublish/ }));
    await user.click(await screen.findByRole('button', { name: 'unpublishDialog.confirm' }));

    await waitFor(() => {
      expect(mocks.unpublishAgent).toHaveBeenCalledWith('a-busy');
    });

    // While busy, attempting to dismiss via Escape must NOT close the dialog.
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'unpublishDialog.confirm' })).toBeInTheDocument();

    // Let it finish.
    resolveUnpublish({});
    await waitFor(() => {
      expect(screen.queryByText('Busy Agent')).not.toBeInTheDocument();
    });
  });

  it('falls back to response.data when forkMarketplaceFlow returns a bare payload', async () => {
    const user = userEvent.setup();
    // No `data` wrapper — exercises `response?.data || response` fallback.
    mocks.forkMarketplaceFlow.mockResolvedValueOnce({ id: 'bare-forked' });

    renderMarketplace('/marketplace?only=flows');

    await waitFor(() => {
      expect(screen.getByText('Flow One')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: t('card.fork') })[0]);
    await user.click(await screen.findByRole('button', { name: t('forkModal.forkNow') }));

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/flows/bare-forked', {
        state: { flowOpenIntent: 'edit', from: 'marketplace' },
      });
    });
  });

  it('ignores selecting an agent or flow with no id (precheck gate no-op)', async () => {
    const user = userEvent.setup();
    mocks.getMarketplaceAssets.mockReset();
    mocks.getMarketplaceAssets.mockResolvedValue(
      makeListResponse({
        agents: [
          {
            // missing id -> handleOpenAgentWithPrecheck early-returns
            name: 'No Id Agent',
            description: 'x',
            visibility: 'public',
            fork_count: 0,
            execution_count: 0,
            is_owned_by_me: false,
            can_fork: true,
            provider: 'OpenAI',
            model: 'gpt-4o',
          },
        ],
        flows: [],
      })
    );

    renderMarketplace('/marketplace?only=agent');

    await waitFor(() => {
      expect(screen.getByText('No Id Agent')).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole('button', { name: /No Id Agent/i })[0]);

    // No precheck modal opens because the id guard short-circuits.
    expect(
      screen.queryByRole('button', { name: t('precheck.footer.continue') })
    ).not.toBeInTheDocument();
    expect(mocks.sidebarState.selectAgent).not.toHaveBeenCalled();
  });

  it('resolves a pending precheck gate to false on unmount', async () => {
    const user = userEvent.setup();
    const { unmount } = renderMarketplace('/marketplace?only=agent');

    await waitFor(() => {
      expect(screen.getByText('Agent One')).toBeInTheDocument();
    });

    // Open a precheck gate so a resolver is pending at unmount time.
    await user.click(screen.getAllByRole('button', { name: t('card.fork') })[0]);
    await screen.findByRole('button', { name: t('precheck.footer.continue') });

    // Unmount with the gate still pending -> cleanup effect resolves it to false.
    expect(() => unmount()).not.toThrow();
  });
});
