import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Dashboard from '../Dashboard';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  navigate: vi.fn(),
  routeConversationId: undefined,
  selectorState: {
    dashboardChat: {
      conversations: {},
      conversationOrder: [],
      activeConversationId: null,
    },
  },
  t: vi.fn((key) => key),
  authUser: null,
  vaults: [],
  refetchVaults: vi.fn(),
  voice: {
    isVoiceActive: false,
    activateVoice: vi.fn(),
    deactivateVoice: vi.fn(),
    isListening: false,
    isSpeaking: false,
    transcript: '',
    interimTranscript: '',
    error: null,
  },
  getDiscoveryModels: vi.fn(),
  getDiscoveryTools: vi.fn(),
  getVectorDatabases: vi.fn(),
  getVectorDatabaseCollections: vi.fn(),
  createConversationId: vi.fn(),
  normalizeModelSections: vi.fn(),
  normalizeDatabaseOptions: vi.fn(),
  normalizeToolCategories: vi.fn(),
  hydrateFromStorage: vi.fn((payload) => ({ type: 'hydrate', payload })),
  sendDashboardMessage: vi.fn((payload) => ({ type: 'send', payload })),
  setActiveConversation: vi.fn((id) => ({ type: 'setActive', payload: id })),
  toastInfo: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  landingProps: null,
  chatProps: null,
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.selectorState),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  useParams: () => ({ conversationId: mocks.routeConversationId }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: mocks.t }),
}));

vi.mock('sonner', () => ({
  toast: {
    info: (...args) => mocks.toastInfo(...args),
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

vi.mock('@/components/dashboard/landing-view', () => ({
  default: (props) => {
    mocks.landingProps = props;
    return <div data-testid="landing-view">Landing View</div>;
  },
}));

vi.mock('@/components/dashboard/chat-view', () => ({
  default: (props) => {
    mocks.chatProps = props;
    return <div data-testid="chat-view">Chat View</div>;
  },
}));

vi.mock('@/redux/slices/dashboardChatSlice', () => ({
  DASHBOARD_CHAT_STORAGE_KEY: 'dashboard-chat-store',
  hydrateFromStorage: (...args) => mocks.hydrateFromStorage(...args),
  sendDashboardMessage: (...args) => mocks.sendDashboardMessage(...args),
  setActiveConversation: (...args) => mocks.setActiveConversation(...args),
}));

vi.mock('@/services/apiService', () => ({
  getDiscoveryModels: (...args) => mocks.getDiscoveryModels(...args),
  getDiscoveryTools: (...args) => mocks.getDiscoveryTools(...args),
  getVectorDatabases: (...args) => mocks.getVectorDatabases(...args),
  getVectorDatabaseCollections: (...args) => mocks.getVectorDatabaseCollections(...args),
}));

vi.mock('@/utils/dashboard-data', () => ({
  createConversationId: (...args) => mocks.createConversationId(...args),
  normalizeModelSections: (...args) => mocks.normalizeModelSections(...args),
  normalizeDatabaseOptions: (...args) => mocks.normalizeDatabaseOptions(...args),
  normalizeToolCategories: (...args) => mocks.normalizeToolCategories(...args),
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthUser: () => mocks.authUser,
}));

vi.mock('@/hooks/useVaults', () => ({
  useVaults: () => ({ vaults: mocks.vaults, refetch: mocks.refetchVaults }),
}));

vi.mock('@/hooks/use-voice-dashboard', () => ({
  useVoiceDashboard: () => mocks.voice,
}));

describe('Dashboard page', () => {
  beforeEach(() => {
    mocks.dispatch.mockReset();
    mocks.navigate.mockReset();
    mocks.routeConversationId = undefined;
    mocks.selectorState = {
      dashboardChat: {
        conversations: {},
        conversationOrder: [],
        activeConversationId: null,
      },
    };
    mocks.authUser = null;
    mocks.vaults = [];
    mocks.voice = {
      isVoiceActive: false,
      activateVoice: vi.fn(),
      deactivateVoice: vi.fn(),
      isListening: false,
      isSpeaking: false,
      transcript: '',
      interimTranscript: '',
      error: null,
    };
    mocks.landingProps = null;
    mocks.chatProps = null;

    mocks.getDiscoveryModels.mockResolvedValue({
      data: { data: [{ provider: 'openai', models: ['gpt'] }] },
    });
    mocks.getVectorDatabases.mockResolvedValue({ data: { data: [] } });
    mocks.getDiscoveryTools.mockResolvedValue({ data: { data: [] } });
    mocks.getVectorDatabaseCollections.mockResolvedValue({
      data: { collections: [] },
    });

    mocks.createConversationId.mockReturnValue('generated-conv');
    mocks.normalizeModelSections.mockReturnValue([{ provider: 'openai', models: ['gpt'] }]);
    mocks.normalizeDatabaseOptions.mockReturnValue([]);
    mocks.normalizeToolCategories.mockReturnValue([]);

    mocks.hydrateFromStorage.mockClear();
    mocks.sendDashboardMessage.mockClear();
    mocks.setActiveConversation.mockClear();

    window.localStorage.clear();
  });

  it('hydrates from localStorage and renders landing view without conversation', async () => {
    window.localStorage.setItem(
      'dashboard-chat-store',
      JSON.stringify({
        conversations: { a: {} },
        conversationOrder: ['a'],
        activeConversationId: 'a',
      })
    );

    render(<Dashboard />);

    await waitFor(() => {
      expect(mocks.hydrateFromStorage).toHaveBeenCalledWith({
        conversations: { a: {} },
        conversationOrder: ['a'],
        activeConversationId: 'a',
      });
    });

    expect(screen.getByTestId('landing-view')).toBeInTheDocument();
  });

  it('navigates to /dashboard when route conversation does not exist', async () => {
    mocks.routeConversationId = 'missing';

    render(<Dashboard />);

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/dashboard', { replace: true });
    });
  });

  it('sends a new message from landing view and navigates to generated conversation', async () => {
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);

    await waitFor(() => {
      expect(mocks.landingProps).toBeTruthy();
    });

    expect(mocks.landingProps.webSearchEnabled).toBe(false);
    await mocks.landingProps.onSubmit(' hello world ');

    expect(mocks.navigate).toHaveBeenCalledWith('/dashboard/generated-conv', { replace: false });
    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: 'generated-conv',
        message: 'hello world',
        provider: 'openai',
        webSearchEnabled: false,
      })
    );
  });

  it('renders chat view when conversation exists and supports retry/share actions', async () => {
    mocks.routeConversationId = 'c1';
    mocks.selectorState = {
      dashboardChat: {
        conversations: {
          c1: {
            status: 'idle',
            messages: [
              { id: 'm1', role: 'user', content: 'Question' },
              {
                id: 'm2',
                role: 'assistant',
                content: 'Answer',
                metadata: {
                  provider: 'openai',
                  model: 'gpt',
                  databaseId: 'db1',
                  toolCategories: ['catA'],
                  allowedTools: ['toolA'],
                },
              },
            ],
          },
        },
        conversationOrder: ['c1'],
        activeConversationId: 'c1',
      },
    };
    mocks.vaults = [{ key: 'VAULT_KEY' }];
    mocks.dispatch.mockImplementation((action) => {
      if (action?.type === 'send') {
        return { finally: (fn) => fn() };
      }
      return action;
    });

    render(<Dashboard />);

    await waitFor(() => {
      expect(screen.getByTestId('chat-view')).toBeInTheDocument();
    });

    mocks.chatProps.onRetryMessage({ id: 'm2', metadata: { provider: 'openai', model: 'gpt' } });
    mocks.chatProps.onShareMessage();

    await waitFor(() => {
      expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: 'c1',
          message: 'Question',
          provider: 'openai',
        })
      );
      expect(mocks.toastInfo).toHaveBeenCalledWith('retryingMessage');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('shareFunctionalityComingSoon');
    });
  });

  it('selects a database, fetches its collections, and includes them in the send payload', async () => {
    mocks.normalizeDatabaseOptions.mockReturnValue([
      { id: 'db-1', name: 'Primary DB', collections: [{ id: 'col-embedded' }] },
    ]);
    mocks.getVectorDatabaseCollections.mockResolvedValue({
      data: { collections: [{ id: 'col-1' }, { id: 'col-2' }] },
    });
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);

    await waitFor(() => {
      expect(mocks.landingProps).toBeTruthy();
    });

    // Select a database — triggers embedded seed + async fetch
    await mocks.landingProps.onSelectDatabase('db-1');

    await waitFor(() => {
      expect(mocks.getVectorDatabaseCollections).toHaveBeenCalledWith('db-1');
    });

    // Submit a message after database selection
    await mocks.landingProps.onSubmit('check pods');

    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        databaseId: 'db-1',
        vectordbCollections: ['col-1', 'col-2'],
      })
    );
  });

  it('discards stale collection responses when database is switched rapidly', async () => {
    mocks.normalizeDatabaseOptions.mockReturnValue([
      { id: 'db-1', name: 'DB One', collections: [] },
      { id: 'db-2', name: 'DB Two', collections: [] },
    ]);

    let resolveDb1;
    // db-1 fetch hangs until we manually resolve it
    mocks.getVectorDatabaseCollections.mockImplementationOnce(
      () =>
        new Promise((res) => {
          resolveDb1 = res;
        })
    );
    // db-2 fetch resolves immediately
    mocks.getVectorDatabaseCollections.mockResolvedValueOnce({
      data: { collections: [{ id: 'col-db2' }] },
    });
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);

    await waitFor(() => {
      expect(mocks.landingProps).toBeTruthy();
    });

    // Select db-1 (hangs), then immediately switch to db-2
    mocks.landingProps.onSelectDatabase('db-1');
    await mocks.landingProps.onSelectDatabase('db-2');

    await waitFor(() => {
      expect(mocks.getVectorDatabaseCollections).toHaveBeenCalledWith('db-2');
    });

    // Now let the stale db-1 response arrive
    resolveDb1({ data: { collections: [{ id: 'col-db1' }] } });

    await mocks.landingProps.onSubmit('check pods');

    // The payload must reflect db-2's collections, not the stale db-1 result
    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        databaseId: 'db-2',
        vectordbCollections: ['col-db2'],
      })
    );
  });

  it('surfaces voice errors via toast', async () => {
    mocks.voice = {
      ...mocks.voice,
      error: 'Voice failed',
    };

    render(<Dashboard />);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Voice failed');
    });
  });
});
