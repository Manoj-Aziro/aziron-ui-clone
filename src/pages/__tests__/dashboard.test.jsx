import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Dashboard, {
  buildDashboardMessagePayload,
  buildRetryMessagePayload,
  hydrateDashboardAgent,
} from '../Dashboard';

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
  getAgents: vi.fn(),
  getAgent: vi.fn(),
  listSkills: vi.fn(),
  getSkill: vi.fn(),
  createConversationId: vi.fn(),
  normalizeModelSections: vi.fn(),
  normalizeDatabaseOptions: vi.fn(),
  normalizeToolCategories: vi.fn(),
  addMessage: vi.fn((payload) => ({ type: 'dashboardChat/addMessage', payload })),
  ensureConversationExists: vi.fn((payload) => ({
    type: 'dashboardChat/ensureConversationExists',
    payload,
  })),
  hydrateFromStorage: vi.fn((payload) => ({ type: 'hydrate', payload })),
  sendDashboardMessage: vi.fn((payload) => ({ type: 'send', payload })),
  setActiveConversation: vi.fn((id) => ({ type: 'setActive', payload: id })),
  setConversationStatus: vi.fn((payload) => ({
    type: 'dashboardChat/setConversationStatus',
    payload,
  })),
  setConversationVoiceSummary: vi.fn((payload) => ({
    type: 'dashboardChat/setConversationVoiceSummary',
    payload,
  })),
  toastInfo: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  apiPost: vi.fn(),
  generateFilePreview: vi.fn(),
  convertToBase64: vi.fn(),
  fileRegistryRegister: vi.fn(),
  fileRegistryRemove: vi.fn(),
  downloadConversation: vi.fn(() => Promise.resolve()),
  landingProps: null,
  chatProps: null,
  voiceConfig: null,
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
  addMessage: (...args) => mocks.addMessage(...args),
  ensureConversationExists: (...args) => mocks.ensureConversationExists(...args),
  hydrateFromStorage: (...args) => mocks.hydrateFromStorage(...args),
  sendDashboardMessage: (...args) => mocks.sendDashboardMessage(...args),
  setActiveConversation: (...args) => mocks.setActiveConversation(...args),
  setConversationStatus: (...args) => mocks.setConversationStatus(...args),
  setConversationVoiceSummary: (...args) => mocks.setConversationVoiceSummary(...args),
}));

vi.mock('@/services/apiService', () => ({
  getDiscoveryModels: (...args) => mocks.getDiscoveryModels(...args),
  getDiscoveryTools: (...args) => mocks.getDiscoveryTools(...args),
  getVectorDatabases: (...args) => mocks.getVectorDatabases(...args),
  getVectorDatabaseCollections: (...args) => mocks.getVectorDatabaseCollections(...args),
  getAgents: (...args) => mocks.getAgents(...args),
  getAgent: (...args) => mocks.getAgent(...args),
  listSkills: (...args) => mocks.listSkills(...args),
  getSkill: (...args) => mocks.getSkill(...args),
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
  useVoiceDashboard: (config) => {
    mocks.voiceConfig = config;
    return mocks.voice;
  },
}));

vi.mock('@/utils/conversation-download-util', () => ({
  downloadConversation: (...args) => mocks.downloadConversation(...args),
}));

vi.mock('@/lib/apiClient', () => ({
  default: {
    post: (...args) => mocks.apiPost(...args),
  },
}));

vi.mock('@/lib/filePreviewGenerator', () => ({
  generateFilePreview: (...args) => mocks.generateFilePreview(...args),
}));

vi.mock('@/utils', () => ({
  convertToBase64: (...args) => mocks.convertToBase64(...args),
}));

vi.mock('@/redux/slices/chat/fileRegistry', () => ({
  fileRegistry: {
    register: (...args) => mocks.fileRegistryRegister(...args),
    remove: (...args) => mocks.fileRegistryRemove(...args),
  },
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
    mocks.getAgents.mockResolvedValue({ data: [] });
    mocks.getSkill.mockReset();
    mocks.getSkill.mockImplementation((skillId) =>
      Promise.resolve({
        data: {
          id: skillId,
          slug: skillId === 'skill-1' ? 'skill-one' : 'skill-two',
          name: skillId === 'skill-1' ? 'Skill One' : 'Skill Two',
          files: [
            {
              file_path: skillId === 'skill-1' ? 'skills/skill-one/SKILL.md' : 'skill-two/SKILL.md',
              content: skillId === 'skill-1' ? 'Hydrated skill body' : 'Hydrated second skill body',
            },
          ],
        },
      })
    );
    mocks.listSkills.mockResolvedValue({
      data: {
        items: [
          {
            id: 'skill-1',
            slug: 'skill-one',
            name: 'Skill One',
            description: 'First skill',
            files: [
              {
                file_path: 'skills/skill-one/SKILL.md',
                content: 'Skill body',
              },
            ],
          },
          {
            id: 'skill-2',
            slug: 'skill-two',
            name: 'Skill Two',
            description: 'Second skill',
            files: [
              {
                file_path: 'skill-two/SKILL.md',
                content: 'Second skill body',
              },
            ],
          },
        ],
        metadata: { total_items: 2, limit: 100, offset: 0, has_more: false },
      },
    });
    mocks.getVectorDatabaseCollections.mockResolvedValue({
      data: { collections: [] },
    });

    mocks.createConversationId.mockReturnValue('generated-conv');
    mocks.normalizeModelSections.mockReturnValue([{ provider: 'openai', models: ['gpt'] }]);
    mocks.normalizeDatabaseOptions.mockReturnValue([]);
    mocks.normalizeToolCategories.mockReturnValue([]);

    mocks.hydrateFromStorage.mockClear();
    mocks.addMessage.mockClear();
    mocks.ensureConversationExists.mockClear();
    mocks.sendDashboardMessage.mockClear();
    mocks.setActiveConversation.mockClear();
    mocks.setConversationStatus.mockClear();
    mocks.setConversationVoiceSummary.mockClear();
    mocks.apiPost.mockResolvedValue({ data: { text: 'Extracted text from the file.' } });
    mocks.generateFilePreview.mockResolvedValue('preview text');
    mocks.convertToBase64.mockClear();
    mocks.convertToBase64.mockResolvedValue('data:text/plain;base64,ZmlsZSBib2R5');
    mocks.fileRegistryRegister.mockReturnValue('file-ref-1');
    mocks.fileRegistryRemove.mockClear();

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
    expect(mocks.addMessage.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.navigate.mock.invocationCallOrder.find((_, index) => {
        const [path, options] = mocks.navigate.mock.calls[index] ?? [];
        return path === '/dashboard/generated-conv' && options?.replace === false;
      })
    );
    expect(mocks.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: 'generated-conv',
        message: expect.objectContaining({
          role: 'user',
          content: 'hello world',
        }),
      })
    );
    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: 'generated-conv',
        message: 'hello world',
        provider: 'openai',
        skipUserMessage: true,
        webSearchEnabled: false,
      })
    );
  });

  it('passes selected skill files for dashboard message context', async () => {
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);

    await waitFor(() => {
      expect(mocks.landingProps).toBeTruthy();
    });

    expect(mocks.listSkills).toHaveBeenCalledWith({ limit: 100, offset: 0 });
    await waitFor(() => {
      expect(mocks.landingProps.skillOptions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: 'skill-1',
            name: 'Skill One',
            files: [
              expect.objectContaining({
                path: 'skills/skill-one/SKILL.md',
                content: 'Skill body',
              }),
            ],
          }),
        ])
      );
    });

    act(() => {
      mocks.landingProps.onSkillsSelect([
        mocks.landingProps.skillOptions[0],
        mocks.landingProps.skillOptions[1],
      ]);
    });

    await mocks.landingProps.onSubmit('use selected skill');

    expect(mocks.getSkill).toHaveBeenCalledWith('skill-1');
    expect(mocks.getSkill).toHaveBeenCalledWith('skill-2');
    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        skills: [
          {
            file_path: 'skills/skill-one/SKILL.md',
            content: 'Hydrated skill body',
          },
          {
            file_path: 'skill-two/SKILL.md',
            content: 'Hydrated second skill body',
          },
        ],
        skillNames: ['Skill One', 'Skill Two'],
        skillMetadata: [
          { id: 'skill-1', name: 'Skill One', slug: 'skill-one' },
          { id: 'skill-2', name: 'Skill Two', slug: 'skill-two' },
        ],
      })
    );
  });

  it('attaches SKILL.aziron.md instead of other SKILL.md variants when present', async () => {
    mocks.getSkill.mockResolvedValue({
      data: {
        id: 'skill-1',
        slug: 'skill-one',
        name: 'Skill One',
        files: [
          { file_path: 'skills/skill-one/SKILL.md', content: 'Generic skill body' },
          { file_path: 'skills/skill-one/SKILL.codex.md', content: 'Codex skill body' },
          { file_path: 'skills/skill-one/SKILL.aziron.md', content: 'Aziron skill body' },
          { file_path: 'skills/skill-one/scripts/run.js', content: 'run();' },
        ],
      },
    });
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);

    await waitFor(() => {
      expect(mocks.landingProps?.skillOptions).toHaveLength(2);
    });

    act(() => {
      mocks.landingProps.onSkillsSelect([mocks.landingProps.skillOptions[0]]);
    });

    await mocks.landingProps.onSubmit('use selected skill');

    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        skills: [
          {
            file_path: 'skills/skill-one/SKILL.aziron.md',
            content: 'Aziron skill body',
          },
          {
            file_path: 'skills/skill-one/scripts/run.js',
            content: 'run();',
          },
        ],
      })
    );
  });

  it('renders the sent dashboard message before selected skill hydration finishes', async () => {
    let resolveSkill;
    const slowSkillRequest = new Promise((resolve) => {
      resolveSkill = resolve;
    });
    mocks.getSkill.mockReturnValue(slowSkillRequest);
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);

    await waitFor(() => {
      expect(mocks.landingProps?.skillOptions).toHaveLength(2);
    });

    act(() => {
      mocks.landingProps.onSkillsSelect([mocks.landingProps.skillOptions[0]]);
    });

    const submitPromise = mocks.landingProps.onSubmit('use selected skill');

    await waitFor(() => {
      expect(mocks.addMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: 'generated-conv',
          message: expect.objectContaining({
            role: 'user',
            content: '/Skill One use selected skill',
            metadata: {
              attachedAgentName: '',
              skillNames: ['Skill One'],
              originalContent: 'use selected skill',
            },
          }),
        })
      );
    });
    expect(mocks.sendDashboardMessage).not.toHaveBeenCalled();

    resolveSkill({
      data: {
        id: 'skill-1',
        slug: 'skill-one',
        name: 'Skill One',
        files: [{ file_path: 'skills/skill-one/SKILL.md', content: 'Hydrated skill body' }],
      },
    });

    await submitPromise;

    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        skipUserMessage: true,
        skills: [{ file_path: 'skills/skill-one/SKILL.md', content: 'Hydrated skill body' }],
      })
    );
  });

  it('clears an attached agent when skills are selected', async () => {
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);

    await waitFor(() => {
      expect(mocks.landingProps).toBeTruthy();
    });
    await waitFor(() => {
      expect(mocks.landingProps.skillOptions).toHaveLength(2);
    });

    act(() => {
      mocks.landingProps.onAgentSelect({ id: 'agent-1', name: 'Agent One' });
    });
    act(() => {
      mocks.landingProps.onSkillsSelect([mocks.landingProps.skillOptions[0]]);
    });

    await mocks.landingProps.onSubmit('use skill only');

    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        attachedAgent: null,
        skills: [
          {
            file_path: 'skills/skill-one/SKILL.md',
            content: 'Hydrated skill body',
          },
        ],
        skillNames: ['Skill One'],
        skillMetadata: [{ id: 'skill-1', name: 'Skill One', slug: 'skill-one' }],
      })
    );
  });

  it('clears attached skills when an agent is selected', async () => {
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);

    await waitFor(() => {
      expect(mocks.landingProps).toBeTruthy();
    });
    await waitFor(() => {
      expect(mocks.landingProps.skillOptions).toHaveLength(2);
    });

    act(() => {
      mocks.landingProps.onSkillsSelect([mocks.landingProps.skillOptions[0]]);
    });
    act(() => {
      mocks.landingProps.onAgentSelect({ id: 'agent-1', name: 'Agent One' });
    });

    await mocks.landingProps.onSubmit('use agent only');

    expect(mocks.getSkill).not.toHaveBeenCalled();
    expect(mocks.addMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: 'generated-conv',
        message: expect.objectContaining({
          role: 'user',
          content: '/Agent One use agent only',
          metadata: {
            attachedAgentName: 'Agent One',
            skillNames: [],
            originalContent: 'use agent only',
          },
        }),
      })
    );
    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        attachedAgent: { id: 'agent-1', name: 'Agent One' },
        skillNames: [],
      })
    );
    expect(mocks.sendDashboardMessage.mock.calls[0][0]).not.toHaveProperty('skills');
  });

  it('does not drop a newly attached agent when an earlier in-flight request resolves', async () => {
    const currentProps = () => mocks.chatProps ?? mocks.landingProps;

    // Keep the first send pending to mimic an in-flight response.
    let resolveFirst;
    const firstSend = new Promise((resolve) => {
      resolveFirst = resolve;
    });
    let sendCount = 0;
    mocks.dispatch.mockImplementation((action) => {
      if (action?.type === 'send') {
        sendCount += 1;
        return sendCount === 1 ? firstSend : Promise.resolve(action);
      }
      return Promise.resolve(action);
    });

    render(<Dashboard />);
    await waitFor(() => expect(mocks.landingProps).toBeTruthy());

    // Attach an agent and send — the request stays pending.
    act(() => {
      mocks.landingProps.onAgentSelect({ id: 'agent-a', name: 'Agent A' });
    });
    await waitFor(() => expect(currentProps().attachedAgent?.id).toBe('agent-a'));

    let firstSubmit;
    act(() => {
      firstSubmit = currentProps().onSubmit('first message');
    });

    // The attachment is cleared synchronously at send-start (not after the response).
    await waitFor(() => expect(currentProps().attachedAgent).toBeNull());

    // While the first request is still in flight, the user attaches another agent
    // (e.g. via the edit action).
    act(() => {
      currentProps().onAgentSelect({ id: 'agent-x', name: 'Agent X' });
    });
    await waitFor(() => expect(currentProps().attachedAgent?.id).toBe('agent-x'));

    // The first request resolves — it must NOT wipe the freshly attached agent.
    resolveFirst?.({ type: 'send' });
    await act(async () => {
      await firstSubmit;
    });

    expect(currentProps().attachedAgent?.id).toBe('agent-x');
  });

  it('sends dashboard file context while keeping the visible user message clean', async () => {
    let resolveSend;
    const sendPromise = new Promise((resolve) => {
      resolveSend = resolve;
    });
    mocks.dispatch.mockImplementation((action) => {
      if (action?.type === 'send') {
        return sendPromise;
      }
      return Promise.resolve(action);
    });
    const file = new File(['file body'], 'notes.txt', { type: 'text/plain' });

    render(<Dashboard />);

    await waitFor(() => {
      expect(mocks.landingProps).toBeTruthy();
    });

    await act(async () => {
      await mocks.landingProps.onFileSelect(file);
    });

    expect(mocks.fileRegistryRegister).toHaveBeenCalledWith(file);
    await waitFor(() => {
      expect(mocks.landingProps.uploadedFiles[0]).toMatchObject({
        name: 'notes.txt',
        status: 'completed',
        fileRefId: 'file-ref-1',
        extractedText: 'Extracted text from the file.',
      });
    });

    let submitPromise;
    act(() => {
      submitPromise = mocks.landingProps.onSubmit('Summarize this');
    });

    expect(mocks.apiPost).toHaveBeenCalledWith(
      '/api/v1/files/extract',
      expect.any(FormData),
      expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } })
    );
    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: 'generated-conv',
        displayMessage: 'Summarize this',
        fileAttachments: [
          expect.objectContaining({
            name: 'notes.txt',
            fileRefId: 'file-ref-1',
            uploadStatus: 'completed',
            extractedText: 'Extracted text from the file.',
          }),
        ],
      })
    );
    expect(mocks.sendDashboardMessage.mock.calls.at(-1)[0].message).toContain(
      'Extracted text from the file.'
    );
    await waitFor(() => {
      expect(mocks.landingProps.uploadedFiles).toEqual([]);
    });
    expect(mocks.fileRegistryRemove).not.toHaveBeenCalled();

    await act(async () => {
      resolveSend({ type: 'send/fulfilled' });
      await sendPromise;
      await submitPromise;
    });
  });

  it('persists preview data with dashboard file attachments for refreshed thumbnails', async () => {
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));
    mocks.convertToBase64.mockResolvedValue('data:text/csv;base64,bmFtZSx2YWx1ZQpBIjEsMTA=');
    const file = new File(['name,value\nA1,10'], 'report.csv', { type: 'text/csv' });

    render(<Dashboard />);

    await waitFor(() => {
      expect(mocks.landingProps).toBeTruthy();
    });

    await act(async () => {
      await mocks.landingProps.onFileSelect(file);
    });

    expect(mocks.convertToBase64).toHaveBeenCalledWith(file);
    await waitFor(() => {
      expect(mocks.landingProps.uploadedFiles[0]).toMatchObject({
        name: 'report.csv',
        type: 'text/csv',
        data: 'data:text/csv;base64,bmFtZSx2YWx1ZQpBIjEsMTA=',
        preview: 'preview text',
        status: 'completed',
      });
    });

    await act(async () => {
      await mocks.landingProps.onSubmit('Read this');
    });

    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        fileAttachments: [
          expect.objectContaining({
            name: 'report.csv',
            type: 'text/csv',
            data: 'data:text/csv;base64,bmFtZSx2YWx1ZQpBIjEsMTA=',
            preview: 'preview text',
          }),
        ],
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

  it('retries skill-backed messages with clean user text and rehydrated skill files', async () => {
    mocks.routeConversationId = 'c1';
    mocks.selectorState = {
      dashboardChat: {
        conversations: {
          c1: {
            status: 'idle',
            messages: [
              {
                id: 'm1',
                role: 'user',
                content: '/Skill One use skill only',
                metadata: {
                  skillNames: ['Skill One'],
                  originalContent: 'use skill only',
                },
              },
              {
                id: 'm2',
                role: 'assistant',
                content: 'Answer',
                metadata: {
                  provider: 'openai',
                  model: 'gpt',
                  skills: [{ id: 'skill-1', name: 'Skill One', slug: 'skill-one' }],
                },
              },
            ],
          },
        },
        conversationOrder: ['c1'],
        activeConversationId: 'c1',
      },
    };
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

    await mocks.chatProps.onRetryMessage({
      id: 'm2',
      metadata: {
        provider: 'openai',
        model: 'gpt',
        skills: [{ id: 'skill-1', name: 'Skill One', slug: 'skill-one' }],
      },
    });

    expect(mocks.getSkill).toHaveBeenCalledWith('skill-1');
    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: 'c1',
        message: 'use skill only',
        skills: [{ file_path: 'skills/skill-one/SKILL.md', content: 'Hydrated skill body' }],
        skillNames: ['Skill One'],
        skillMetadata: [{ id: 'skill-1', name: 'Skill One', slug: 'skill-one' }],
      })
    );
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
    await waitFor(() => expect(mocks.landingProps.databaseOptions).toHaveLength(1));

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
    await waitFor(() => expect(mocks.landingProps.databaseOptions).toHaveLength(2));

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

  it('derives full name from first/last, name and username fallbacks', async () => {
    // first/last name combination
    mocks.authUser = { first_name: 'Jane', last_name: 'Roe' };
    const { unmount } = render(<Dashboard />);
    await waitFor(() => expect(mocks.landingProps).toBeTruthy());
    expect(mocks.landingProps.fullName).toBe('Jane Roe');
    unmount();

    // name fallback
    mocks.landingProps = null;
    mocks.authUser = { name: 'Display Name' };
    const second = render(<Dashboard />);
    await waitFor(() => expect(mocks.landingProps).toBeTruthy());
    expect(mocks.landingProps.fullName).toBe('Display Name');
    second.unmount();

    // username fallback
    mocks.landingProps = null;
    mocks.authUser = { username: 'jdoe' };
    render(<Dashboard />);
    await waitFor(() => expect(mocks.landingProps).toBeTruthy());
    expect(mocks.landingProps.fullName).toBe('jdoe');
  });

  it('prefers explicit full_name when present', async () => {
    mocks.authUser = { full_name: '  Full Name  ', username: 'ignored' };

    render(<Dashboard />);

    await waitFor(() => expect(mocks.landingProps).toBeTruthy());
    expect(mocks.landingProps.fullName).toBe('Full Name');
  });

  it('adds optimistic vaults and triggers a refetch on vault creation', async () => {
    render(<Dashboard />);

    await waitFor(() => expect(mocks.landingProps).toBeTruthy());

    await act(async () => {
      mocks.landingProps.onVaultCreated({ key: 'NEW_VAULT' });
    });

    expect(mocks.refetchVaults).toHaveBeenCalled();
    await waitFor(() => {
      expect(mocks.landingProps.vaultVariables).toEqual(
        expect.arrayContaining([{ key: 'NEW_VAULT' }])
      );
    });

    // Creating the same key again is a no-op (dedup branch)
    mocks.refetchVaults.mockClear();
    await act(async () => {
      mocks.landingProps.onVaultCreated({ key: 'NEW_VAULT' });
    });
    expect(mocks.refetchVaults).toHaveBeenCalled();
  });

  it('updates the input value via onInputChange and keydown send', async () => {
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);

    await waitFor(() => expect(mocks.landingProps).toBeTruthy());

    act(() => {
      mocks.landingProps.onInputChange({ target: { value: 'typed text' } });
    });
    await waitFor(() => expect(mocks.landingProps.inputValue).toBe('typed text'));

    // Enter without shift submits
    await act(async () => {
      mocks.landingProps.onKeyDown({ key: 'Enter', shiftKey: false, preventDefault: vi.fn() });
    });
    expect(mocks.sendDashboardMessage).toHaveBeenCalled();
  });

  it('does not submit when Enter is pressed with shift held', async () => {
    render(<Dashboard />);

    await waitFor(() => expect(mocks.landingProps).toBeTruthy());

    act(() => {
      mocks.landingProps.onInputChange({ target: { value: 'partial' } });
    });

    act(() => {
      mocks.landingProps.onKeyDown({ key: 'Enter', shiftKey: true, preventDefault: vi.fn() });
    });

    expect(mocks.sendDashboardMessage).not.toHaveBeenCalled();
  });

  it('ignores empty messages on submit', async () => {
    render(<Dashboard />);

    await waitFor(() => expect(mocks.landingProps).toBeTruthy());

    await act(async () => {
      await mocks.landingProps.onSubmit('   ');
    });

    expect(mocks.sendDashboardMessage).not.toHaveBeenCalled();
  });

  it('stops an in-flight message via onStopMessage', async () => {
    const abort = vi.fn();
    let resolveSend;
    mocks.dispatch.mockImplementation(() => {
      const p = new Promise((res) => {
        resolveSend = res;
      });
      p.abort = abort;
      return p;
    });

    render(<Dashboard />);

    await waitFor(() => expect(mocks.landingProps).toBeTruthy());

    act(() => {
      mocks.landingProps.onSubmit('a message');
    });

    await waitFor(() => expect(mocks.sendDashboardMessage).toHaveBeenCalled());

    act(() => {
      mocks.landingProps.onStopMessage();
    });

    expect(abort).toHaveBeenCalled();
    resolveSend?.({});
  });

  it('handles discovery data load failures gracefully', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.getDiscoveryModels.mockRejectedValue(new Error('models down'));
    mocks.getVectorDatabases.mockRejectedValue(new Error('db down'));
    mocks.getDiscoveryTools.mockRejectedValue(new Error('tools down'));
    mocks.getAgents.mockRejectedValue(new Error('agents down'));
    mocks.listSkills.mockRejectedValue(new Error('skills down'));

    render(<Dashboard />);

    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalledWith('Failed to load discovery models:', expect.any(Error));
    });
    expect(mocks.landingProps.modelSections).toEqual([]);
    errorSpy.mockRestore();
  });

  it('edits, downloads and shares from the chat view', async () => {
    mocks.routeConversationId = 'c1';
    mocks.selectorState = {
      dashboardChat: {
        conversations: {
          c1: {
            status: 'idle',
            messages: [{ id: 'm1', role: 'user', content: 'hello' }],
          },
        },
        conversationOrder: ['c1'],
        activeConversationId: 'c1',
      },
    };
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);

    await waitFor(() => expect(mocks.chatProps).toBeTruthy());

    // editMessage with no id is ignored
    act(() => {
      mocks.chatProps.onEditMessage({});
    });
    // editMessage pastes content into input
    act(() => {
      mocks.chatProps.onEditMessage({ id: 'm1', content: 'edit me' });
    });
    await waitFor(() => expect(mocks.chatProps.inputValue).toBe('edit me'));

    // download conversation
    await act(async () => {
      await mocks.chatProps.onDownloadConversation();
    });
    expect(mocks.downloadConversation).toHaveBeenCalled();
  });

  const activateConversation = () => {
    mocks.routeConversationId = 'c1';
    mocks.selectorState = {
      dashboardChat: {
        conversations: {
          c1: { status: 'idle', messages: [{ id: 'm1', role: 'user', content: 'hello' }] },
        },
        conversationOrder: ['c1'],
        activeConversationId: 'c1',
      },
    };
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));
  };

  it('restores the attached agent and re-seeds composer chips when editing a message', async () => {
    mocks.getAgents.mockResolvedValue({ data: [{ id: 'agent-1', name: 'Agent One' }] });
    mocks.getAgent.mockResolvedValue({ data: { data: { id: 'agent-1', name: 'Agent One' } } });
    activateConversation();

    render(<Dashboard />);
    await waitFor(() => expect(mocks.chatProps).toBeTruthy());
    await waitFor(() => expect(mocks.chatProps.agentOptions?.length).toBe(1));

    act(() => {
      mocks.chatProps.onEditMessage({
        id: 'm1',
        content: '/Agent One do the thing',
        metadata: { attachedAgentName: 'Agent One', originalContent: 'do the thing' },
      });
    });

    // Clean text is restored (labels stripped), the full agent is re-attached, and a
    // restore token is emitted so the composer re-seeds the agent chip.
    await waitFor(() => expect(mocks.chatProps.inputValue).toBe('do the thing'));
    await waitFor(() => expect(mocks.chatProps.attachedAgent?.id).toBe('agent-1'));
    expect(mocks.chatProps.mentionRestore?.agent?.id).toBe('agent-1');
    expect(mocks.chatProps.mentionRestore?.token).toBeTruthy();
    expect(mocks.chatProps.mentionRestore?.skills).toEqual([]);
  });

  it('restores attached skills when editing a message that used skills', async () => {
    activateConversation();

    render(<Dashboard />);
    await waitFor(() => expect(mocks.chatProps).toBeTruthy());
    await waitFor(() => expect(mocks.chatProps.skillOptions?.length).toBeGreaterThan(0));

    act(() => {
      mocks.chatProps.onEditMessage({
        id: 'm2',
        content: '/Skill One summarise',
        metadata: { skillNames: ['Skill One'], originalContent: 'summarise' },
      });
    });

    await waitFor(() => expect(mocks.chatProps.inputValue).toBe('summarise'));
    expect(mocks.chatProps.attachedAgent).toBeNull();
    expect(mocks.chatProps.mentionRestore?.skills?.[0]?.name).toBe('Skill One');
    expect(mocks.chatProps.mentionRestore?.agent).toBeNull();
  });

  it('includes resolved tool categories and allowed tools in the send payload', async () => {
    mocks.normalizeToolCategories.mockReturnValue([
      { category: 'search', tools: [{ value: 'web-search', label: 'Web Search' }] },
    ]);
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);

    await waitFor(() => expect(mocks.landingProps).toBeTruthy());

    act(() => {
      mocks.landingProps.onSelectTool('web-search');
    });
    act(() => {
      mocks.landingProps.onToggleWebSearch(true);
    });

    await mocks.landingProps.onSubmit('do a search');

    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        toolCategories: ['search'],
        allowedTools: ['web-search'],
        webSearchEnabled: true,
      })
    );
  });

  it('clears collections when selecting an empty database id', async () => {
    mocks.normalizeDatabaseOptions.mockReturnValue([
      { id: 'db-1', name: 'DB One', collections: [{ id: 'col-a' }] },
    ]);
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);

    await waitFor(() => expect(mocks.landingProps).toBeTruthy());
    await waitFor(() => expect(mocks.landingProps.databaseOptions).toHaveLength(1));

    // First select a real db so collections are seeded
    await act(async () => {
      await mocks.landingProps.onSelectDatabase('db-1');
    });
    // Then clear it (empty id early-returns after clearing)
    await act(async () => {
      await mocks.landingProps.onSelectDatabase('');
    });

    await mocks.landingProps.onSubmit('msg');

    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({ databaseId: '', vectordbCollections: [] })
    );
  });

  it('keeps embedded collections when the detail fetch returns none', async () => {
    mocks.normalizeDatabaseOptions.mockReturnValue([
      { id: 'db-1', name: 'DB One', collections: ['col-embedded'] },
    ]);
    mocks.getVectorDatabaseCollections.mockResolvedValue({ data: { collections: [] } });
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);

    await waitFor(() => expect(mocks.landingProps).toBeTruthy());
    await waitFor(() => expect(mocks.landingProps.databaseOptions).toHaveLength(1));

    await act(async () => {
      await mocks.landingProps.onSelectDatabase('db-1');
    });
    await waitFor(() => expect(mocks.landingProps.selectedDatabase).toBe('db-1'));

    await mocks.landingProps.onSubmit('msg');

    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({ vectordbCollections: ['col-embedded'] })
    );
  });

  it('keeps embedded collections when the detail fetch throws', async () => {
    mocks.normalizeDatabaseOptions.mockReturnValue([
      { id: 'db-1', name: 'DB One', collections: ['col-embedded'] },
    ]);
    mocks.getVectorDatabaseCollections.mockRejectedValue(new Error('detail down'));
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);

    await waitFor(() => expect(mocks.landingProps).toBeTruthy());
    await waitFor(() => expect(mocks.landingProps.databaseOptions).toHaveLength(1));

    await act(async () => {
      await mocks.landingProps.onSelectDatabase('db-1');
    });
    await waitFor(() => expect(mocks.landingProps.selectedDatabase).toBe('db-1'));

    await mocks.landingProps.onSubmit('msg');

    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({ vectordbCollections: ['col-embedded'] })
    );
  });

  it('clears collections when both embedded and detail fetch are empty', async () => {
    mocks.normalizeDatabaseOptions.mockReturnValue([
      { id: 'db-1', name: 'DB One', collections: [] },
    ]);
    mocks.getVectorDatabaseCollections.mockResolvedValue({ data: { collections: [] } });
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);

    await waitFor(() => expect(mocks.landingProps).toBeTruthy());
    await waitFor(() => expect(mocks.landingProps.databaseOptions).toHaveLength(1));

    await act(async () => {
      await mocks.landingProps.onSelectDatabase('db-1');
    });

    await mocks.landingProps.onSubmit('msg');

    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({ databaseId: 'db-1', vectordbCollections: [] })
    );
  });

  it('persists state to localStorage after sending and flushes on pagehide', async () => {
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));
    const setItemSpy = vi.spyOn(window.localStorage, 'setItem');

    mocks.routeConversationId = 'c1';
    mocks.selectorState = {
      dashboardChat: {
        conversations: {
          c1: { status: 'idle', messages: [{ id: 'm1', role: 'user', content: 'hi' }] },
        },
        conversationOrder: ['c1'],
        activeConversationId: 'c1',
      },
    };

    render(<Dashboard />);

    await waitFor(() => expect(mocks.chatProps).toBeTruthy());

    // Force the debounced persist + idle callback to run synchronously
    await act(async () => {
      window.dispatchEvent(new Event('pagehide'));
    });

    expect(setItemSpy).toHaveBeenCalledWith('dashboard-chat-store', expect.any(String));
    setItemSpy.mockRestore();
  });

  it('stops a voice turn even when no active request exists', async () => {
    render(<Dashboard />);
    await waitFor(() => expect(mocks.landingProps).toBeTruthy());

    // onStopMessage with no in-flight request is a no-op that resets sending
    act(() => {
      mocks.landingProps.onStopMessage();
    });
    expect(mocks.landingProps.isSubmitting).toBe(false);
  });

  it('submits a voice transcript through the voice hook callback', async () => {
    mocks.dispatch.mockImplementation((action) => Promise.resolve(action));

    render(<Dashboard />);
    await waitFor(() => expect(mocks.landingProps).toBeTruthy());

    // Invoke the transcript callback wired into useVoiceDashboard (voiceMode path)
    await act(async () => {
      await mocks.voiceConfig.onUserTranscript('voiced message');
    });

    expect(mocks.sendDashboardMessage).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'voiced message', voiceMode: true })
    );
  });

  it('aborts the current voice turn via the voice hook callback', async () => {
    const abort = vi.fn();
    let resolveSend;
    mocks.dispatch.mockImplementation(() => {
      const p = new Promise((res) => {
        resolveSend = res;
      });
      p.abort = abort;
      return p;
    });

    render(<Dashboard />);
    await waitFor(() => expect(mocks.landingProps).toBeTruthy());

    // Start a voice turn so an active request exists
    act(() => {
      mocks.voiceConfig.onUserTranscript('start turn');
    });
    await waitFor(() => expect(mocks.sendDashboardMessage).toHaveBeenCalled());

    act(() => {
      mocks.voiceConfig.onAbortCurrentTurn();
    });

    expect(abort).toHaveBeenCalled();
    resolveSend?.({});
  });

  it('does nothing when retrying a message without a previous user message', async () => {
    mocks.routeConversationId = 'c1';
    mocks.selectorState = {
      dashboardChat: {
        conversations: {
          c1: {
            status: 'idle',
            messages: [{ id: 'm1', role: 'assistant', content: 'first' }],
          },
        },
        conversationOrder: ['c1'],
        activeConversationId: 'c1',
      },
    };

    render(<Dashboard />);

    await waitFor(() => expect(mocks.chatProps).toBeTruthy());

    mocks.sendDashboardMessage.mockClear();
    act(() => {
      mocks.chatProps.onRetryMessage({ id: 'm1' });
    });

    expect(mocks.sendDashboardMessage).not.toHaveBeenCalled();
  });

  it('does nothing when retrying and the preceding message is not from the user', async () => {
    mocks.routeConversationId = 'c1';
    mocks.selectorState = {
      dashboardChat: {
        conversations: {
          c1: {
            status: 'idle',
            messages: [
              { id: 'm0', role: 'assistant', content: 'system note' },
              { id: 'm1', role: 'assistant', content: 'answer' },
            ],
          },
        },
        conversationOrder: ['c1'],
        activeConversationId: 'c1',
      },
    };

    render(<Dashboard />);

    await waitFor(() => expect(mocks.chatProps).toBeTruthy());

    mocks.sendDashboardMessage.mockClear();
    // messageIndex > 0 but the previous message role is 'assistant', not 'user'
    act(() => {
      mocks.chatProps.onRetryMessage({ id: 'm1' });
    });

    expect(mocks.sendDashboardMessage).not.toHaveBeenCalled();
  });

  it('skips download when the active conversation has no messages', async () => {
    mocks.routeConversationId = 'c1';
    mocks.selectorState = {
      dashboardChat: {
        conversations: {
          c1: { status: 'idle', messages: [{ id: 'm1', role: 'user', content: 'x' }] },
        },
        conversationOrder: ['c1'],
        // active conversation points to an empty/missing conversation
        activeConversationId: 'empty',
      },
    };

    render(<Dashboard />);

    await waitFor(() => expect(mocks.chatProps).toBeTruthy());

    await act(async () => {
      await mocks.chatProps.onDownloadConversation();
    });

    expect(mocks.downloadConversation).not.toHaveBeenCalled();
  });

  it('does not start a second download while one is already in progress', async () => {
    mocks.routeConversationId = 'c1';
    mocks.selectorState = {
      dashboardChat: {
        conversations: {
          c1: { status: 'idle', messages: [{ id: 'm1', role: 'user', content: 'x' }] },
        },
        conversationOrder: ['c1'],
        activeConversationId: 'c1',
      },
    };
    let resolveDownload;
    mocks.downloadConversation.mockImplementationOnce(
      () =>
        new Promise((res) => {
          resolveDownload = res;
        })
    );

    render(<Dashboard />);

    await waitFor(() => expect(mocks.chatProps).toBeTruthy());

    // Kick off the first download (stays pending -> isDownloadingConversation true)
    act(() => {
      mocks.chatProps.onDownloadConversation();
    });
    await waitFor(() => expect(mocks.downloadConversation).toHaveBeenCalledTimes(1));

    // Second call short-circuits because a download is in flight
    await act(async () => {
      await mocks.chatProps.onDownloadConversation();
    });
    expect(mocks.downloadConversation).toHaveBeenCalledTimes(1);

    resolveDownload?.();
  });

  it('cleans up optimistic vaults once the real vault list includes them', async () => {
    const { rerender } = render(<Dashboard />);

    await waitFor(() => expect(mocks.landingProps).toBeTruthy());

    // Add an optimistic vault
    await act(async () => {
      mocks.landingProps.onVaultCreated({ key: 'OPT_KEY' });
    });
    await waitFor(() =>
      expect(mocks.landingProps.vaultVariables).toEqual(
        expect.arrayContaining([{ key: 'OPT_KEY' }])
      )
    );

    // The real vault list now contains the same key -> cleanup effect removes
    // it from the optimistic list (stillOptimistic.length !== optimisticVaults.length).
    mocks.vaults = [{ key: 'OPT_KEY' }];
    rerender(<Dashboard />);

    await waitFor(() => {
      const keys = mocks.landingProps.vaultVariables.map((v) => v.key);
      // Only one entry remains (deduped), sourced from the real list
      expect(keys.filter((k) => k === 'OPT_KEY')).toHaveLength(1);
    });
  });

  it('keeps the auto-router sentinel when provider models are available', async () => {
    mocks.normalizeModelSections.mockReturnValue([
      { provider: 'anthropic', models: [] },
      { provider: 'openai', models: ['claude-3', 'gpt-x'] },
    ]);

    render(<Dashboard />);

    await waitFor(() => expect(mocks.landingProps).toBeTruthy());
    // The dashboard now keeps the auto-router sentinel rather than selecting a provider model.
    await waitFor(() => expect(mocks.landingProps.selectedModel).toBe('auto'));
  });

  it('clears the model selection when discovery returns no sections', async () => {
    mocks.normalizeModelSections.mockReturnValue([]);

    render(<Dashboard />);

    await waitFor(() => expect(mocks.landingProps).toBeTruthy());
    expect(mocks.landingProps.selectedModel).toBe('');
    expect(mocks.landingProps.modelSections).toEqual([]);
  });
});

describe('Dashboard agent-attached helpers', () => {
  beforeEach(() => {
    mocks.getAgent.mockReset();
  });

  const basePayloadArgs = {
    targetConversationId: 'conv-1',
    apiMessage: 'hello',
    provider: 'openai',
    selectedModel: 'gpt-4',
    selectedDatabase: 'db-1',
    selectedDatabaseCollections: ['col-1'],
    resolvedToolCategories: ['filesystem'],
    resolvedAllowedTools: ['read_file'],
    webSearchEnabled: true,
    allVaults: [],
    voiceMode: false,
    attachedAgent: null,
    attachedSkills: [],
    fileAttachments: [],
    trimmed: 'hello',
  };

  it('buildDashboardMessagePayload includes model/database when no agent is attached', () => {
    const payload = buildDashboardMessagePayload(basePayloadArgs);
    expect(payload.model).toBe('gpt-4');
    expect(payload.databaseId).toBe('db-1');
    expect(payload.vectordbCollections).toEqual(['col-1']);
  });

  it('buildDashboardMessagePayload omits model/database/collections when an agent is attached', () => {
    const payload = buildDashboardMessagePayload({
      ...basePayloadArgs,
      attachedAgent: { id: 'a1', name: 'Agent One' },
    });
    expect(payload).not.toHaveProperty('model');
    expect(payload).not.toHaveProperty('databaseId');
    expect(payload).not.toHaveProperty('vectordbCollections');
    // The agent itself is still forwarded.
    expect(payload.attachedAgent).toEqual({ id: 'a1', name: 'Agent One' });
  });

  it('buildDashboardMessagePayload keeps model/database in voice mode even with an agent', () => {
    const payload = buildDashboardMessagePayload({
      ...basePayloadArgs,
      voiceMode: true,
      attachedAgent: { id: 'a1', name: 'Agent One' },
    });
    // Voice mode nulls attachedAgent, so the model/database branch still applies.
    expect(payload.model).toBe('gpt-4');
    expect(payload.databaseId).toBe('db-1');
    expect(payload.attachedAgent).toBeNull();
  });

  it('buildRetryMessagePayload omits model/database when the retried message had an agent', async () => {
    const payload = await buildRetryMessagePayload({
      previousMessage: { content: 'retry me', fileAttachments: [] },
      message: {
        metadata: {
          attachedAgentId: 'a1',
          attachedAgentName: 'Agent One',
          provider: 'openai',
          model: 'gpt-4',
          databaseId: 'db-1',
        },
      },
      routeConversationId: 'conv-1',
      allVaults: [],
    });
    expect(payload).not.toHaveProperty('model');
    expect(payload).not.toHaveProperty('databaseId');
    expect(payload.attachedAgent).toEqual({ id: 'a1', name: 'Agent One' });
  });

  it('buildRetryMessagePayload keeps model/database without an agent', async () => {
    const payload = await buildRetryMessagePayload({
      previousMessage: { content: 'retry me', fileAttachments: [] },
      message: { metadata: { provider: 'openai', model: 'gpt-4', databaseId: 'db-1' } },
      routeConversationId: 'conv-1',
      allVaults: [],
    });
    expect(payload.model).toBe('gpt-4');
    expect(payload.databaseId).toBe('db-1');
    expect(payload.attachedAgent).toBeNull();
  });

  it('hydrateDashboardAgent merges fetched detail (databases) onto the agent', async () => {
    mocks.getAgent.mockResolvedValueOnce({
      data: { id: 'a1', vectordb_collections: ['c1', 'c2'], model: 'gpt-4' },
    });
    const result = await hydrateDashboardAgent({ id: 'a1', name: 'Agent One' });
    expect(result.vectordb_collections).toEqual(['c1', 'c2']);
    expect(result.id).toBe('a1');
    expect(result.name).toBe('Agent One');
  });

  it('hydrateDashboardAgent returns the agent unchanged when it has no id', async () => {
    const agent = { name: 'No id' };
    const result = await hydrateDashboardAgent(agent);
    expect(result).toBe(agent);
    expect(mocks.getAgent).not.toHaveBeenCalled();
  });

  it('hydrateDashboardAgent falls back to the original agent when the fetch fails', async () => {
    mocks.getAgent.mockRejectedValueOnce(new Error('network'));
    const agent = { id: 'a1', name: 'Agent One' };
    const result = await hydrateDashboardAgent(agent);
    expect(result).toBe(agent);
  });
});
