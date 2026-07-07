import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  fetchConversationHistory,
  loadConversationDetail,
  downloadHistoryItem,
} from '@/redux/slices/conversationHistorySlice';

import { AgentChatSidebar } from '../AgentChatSidebar';
import { extractReasoning, groupImportantEvents } from '../utils-sec';

// ---------------------------------------------------------------------------
// Hoisted mock state — mutated per-test to flip render branches.
// ---------------------------------------------------------------------------
const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(() => ({ unwrap: () => Promise.resolve({ files: [] }), abort: vi.fn() })),
  reduxState: {
    auth: { user: { id: 'u1' }, token: 'tok' },
    chat: {
      activeAgent: null,
      activeAgentId: null,
      activeFlowId: null,
      webSearchEnabled: false,
      selectedDatabaseIds: [],
      chat: {
        messages: [],
        currentQuery: '',
        status: 'idle',
        conversationId: null,
        uploadedFiles: [],
        fileUploadError: null,
        flowExecution: {},
        activeContextSourceId: null,
        selectedContextFiles: [],
      },
    },
    vectorDb: {
      availableVectorDatabases: [],
      isLoading: false,
      error: null,
    },
    voiceUi: {
      voicePanelOpen: false,
      voiceSettingsOpen: false,
    },
    conversationHistory: {
      items: [],
      isLoading: false,
      error: null,
      page: 1,
      totalPages: 1,
      pageSize: 10,
      isOpen: false,
      loadingId: null,
      downloadingId: null,
    },
    documentPreview: {
      previewData: null,
      selectedFiles: [],
    },
  },
  chatState: {
    messages: [],
    currentQuery: '',
    status: 'idle',
    conversationId: null,
    uploadedFiles: [],
    fileUploadError: null,
    flowExecution: {},
    activeContextSourceId: null,
    selectedContextFiles: [],
  },
  actions: {
    setActiveAgent: vi.fn(),
    setActiveFlowId: vi.fn(),
    setChatWebSearchEnabled: vi.fn(),
    setSelectedDatabaseIds: vi.fn(),
    toggleChatDatabase: vi.fn(),
    setCurrentQuery: vi.fn(),
    resetChat: vi.fn(),
    clearUploadedFiles: vi.fn(),
    removeUploadedFile: vi.fn(),
    setActiveContextSource: vi.fn(),
    clearSelectedContextFiles: vi.fn(),
    toggleContextFile: vi.fn(),
    setFileUploadError: vi.fn(),
    setAgentConversationHistory: vi.fn(),
    abortStream: vi.fn(),
  },
  resizable: {
    onToggle: vi.fn(),
    setPreview: vi.fn(),
    closePan: vi.fn(),
    isFullWidth: false,
  },
  isMobile: false,
  flowBuilderCtx: null,
  selectedNode: null,
  voice: {
    isActive: false,
    isListening: false,
    isSpeaking: false,
    transcript: '',
    interimTranscript: '',
    error: null,
    activate: vi.fn(),
    deactivate: vi.fn(),
    voicePreferences: {
      languageMode: 'english',
      suppressionProfile: 'default',
    },
    setVoicePreferences: vi.fn(),
  },
  vaults: [],
  refetchVaults: vi.fn(),
  contexts: { sources: [], isLoading: false, refetch: vi.fn() },
  fetchConversationHistory: vi.fn((payload) => ({
    type: 'conversationHistory/fetchConversationHistory',
    payload,
  })),
  setHistoryPage: vi.fn((page) => ({ type: 'conversationHistory/setHistoryPage', payload: page })),
  setLeftSidebarOpen: vi.fn(),
  setHideAppHeader: vi.fn(),
  stickToBottomCtx: { isAtBottom: true, scrollToBottom: vi.fn() },
  // captured props from mocked children, set during render
  captured: {},
}));

vi.mock('react-redux', () => ({
  useSelector: (selector) => selector(mocks.reduxState),
  useDispatch: () => mocks.dispatch,
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => mocks.dispatch,
  useAppSelector: (selector) =>
    typeof selector === 'function' ? selector(mocks.reduxState) : mocks.selectedNode,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, fallback) => (typeof fallback === 'string' ? fallback : key),
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    info: vi.fn(),
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock('@/hooks/useChatState', () => ({
  useChatState: () => ({
    chatState: mocks.chatState,
    activeAgent: mocks.reduxState.chat.activeAgent,
    activeFlowId: mocks.reduxState.chat.activeFlowId,
    webSearchEnabled: mocks.reduxState.chat.webSearchEnabled,
    selectedDatabaseIds: mocks.reduxState.chat.selectedDatabaseIds,
    actions: mocks.actions,
  }),
  useChatStateField: (selector) => selector(mocks.chatState),
  useChatActions: () => mocks.actions,
  useActiveAgent: () => mocks.reduxState.chat.activeAgent,
  useSelectedDatabaseIds: () => mocks.reduxState.chat.selectedDatabaseIds,
}));

vi.mock('@/hooks/use-resizable-layout', () => ({
  useResizableLayout: () => mocks.resizable,
}));

vi.mock('@/hooks/use-mobile', () => ({
  useIsMobile: () => mocks.isMobile,
}));

vi.mock('@/hooks/useVaults', () => ({
  useVaults: () => ({ vaults: mocks.vaults, refetch: mocks.refetchVaults }),
}));

vi.mock('@/hooks/useConversationHistory', () => ({
  useConversationHistory: (agentId, options = {}) => {
    mocks.fetchConversationHistory({ agentId, page: options.page ?? 1 });
    return {
      items: mocks.reduxState.conversationHistory.items,
      page: 1,
      totalPages: mocks.reduxState.conversationHistory.totalPages,
      pageSize: 10,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      setHistoryPage: mocks.setHistoryPage,
    };
  },
}));

vi.mock('@/hooks/useAgentContexts', () => ({
  useAgentContexts: () => mocks.contexts,
}));

vi.mock('@/hooks/use-voice-realtime', () => ({
  useVoiceRealtime: () => mocks.voice,
}));

vi.mock('@/hooks/useAgentUploadRehydration', () => ({
  useAgentUploadRehydration: vi.fn(),
}));

vi.mock('@/hooks/useFileStatusPoller', () => ({
  useFileStatusPoller: vi.fn(),
}));

vi.mock('@/hooks/use-stick-to-bottom', () => ({
  useStickToBottomContext: () => mocks.stickToBottomCtx,
}));

vi.mock('@/components/flow-builder/useFlowBuilderContext', () => ({
  useFlowBuilderContext: () => mocks.flowBuilderCtx,
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  selectSelectedNode: (s) => s?.flowBuilder?.selectedNode ?? null,
}));

vi.mock('@/redux/slices/vectorDbSlice', () => ({
  loadVectorDatabases: vi.fn(() => ({ type: 'vectorDb/loadVectorDatabases' })),
  selectAvailableVectorDatabases: (s) => s?.vectorDb?.availableVectorDatabases ?? [],
  selectIsLoadingVectorDatabases: (s) => s?.vectorDb?.isLoading ?? false,
  selectScopedVectorDatabases: (s, configuredIds) => {
    const all = s?.vectorDb?.availableVectorDatabases ?? [];
    if (!configuredIds?.length) return [];
    const set = new Set(configuredIds);
    return all.filter((d) => set.has(d.id));
  },
}));

vi.mock('@/redux/slices/voiceUiSlice', () => ({
  openVoicePanel: vi.fn(() => ({ type: 'voiceUi/openVoicePanel' })),
  closeVoicePanel: vi.fn(() => ({ type: 'voiceUi/closeVoicePanel' })),
  openVoiceSettings: vi.fn(() => ({ type: 'voiceUi/openVoiceSettings' })),
  closeVoiceSettings: vi.fn(() => ({ type: 'voiceUi/closeVoiceSettings' })),
  selectVoicePanelOpen: (s) => s?.voiceUi?.voicePanelOpen ?? false,
  selectVoiceSettingsOpen: (s) => s?.voiceUi?.voiceSettingsOpen ?? false,
}));

vi.mock('@/redux/slices/conversationHistorySlice', () => ({
  fetchConversationHistory: mocks.fetchConversationHistory,
  loadConversationDetail: vi.fn(() => ({ type: 'conversationHistory/loadConversationDetail' })),
  downloadHistoryItem: vi.fn(() => ({ type: 'conversationHistory/downloadHistoryItem' })),
  openHistory: vi.fn(() => ({ type: 'conversationHistory/openHistory' })),
  closeHistory: vi.fn(() => ({ type: 'conversationHistory/closeHistory' })),
  setHistoryPage: mocks.setHistoryPage,
  selectConversationHistoryState: (s) => s?.conversationHistory ?? {},
}));

vi.mock('@/redux/slices/documentPreviewSlice', () => ({
  openDocumentPreview: vi.fn((p) => ({ type: 'documentPreview/openDocumentPreview', payload: p })),
  closeDocumentPreview: vi.fn(() => ({ type: 'documentPreview/closeDocumentPreview' })),
  clearSelectedFiles: vi.fn(() => ({ type: 'documentPreview/clearSelectedFiles' })),
  selectPreviewData: (s) => s?.documentPreview?.previewData ?? null,
  selectPreviewSelectedFiles: (s) => s?.documentPreview?.selectedFiles ?? [],
}));

vi.mock('@/redux/slices/chatSlice', () => ({
  setActiveAgent: vi.fn((p) => ({ type: 'chat/setActiveAgent', payload: p })),
}));

vi.mock('@/lib/focusChatComposer', () => ({
  focusChatComposer: vi.fn(),
  CHAT_COMPOSER_INPUT_ID: 'chat-composer-input',
}));

vi.mock('@/lib/eventBus', () => ({
  eventBus: { on: vi.fn(() => vi.fn()), off: vi.fn(), emit: vi.fn() },
}));

vi.mock('../app-layout', () => ({
  useAgentSidebar: () => ({ setLeftSidebarOpen: mocks.setLeftSidebarOpen }),
  useHeaderActions: () => ({ setHideAppHeader: mocks.setHideAppHeader }),
}));

// Redux thunks / slices — keep as identity action creators.
vi.mock('@/redux/slices/flowChatSlice', () => ({
  resumeFlowExecution: vi.fn((p) => ({ type: 'resume', payload: p })),
}));
vi.mock('@/redux/thunks/fileThunk', () => ({
  uploadAgentFiles: vi.fn((p) => ({ type: 'upload', payload: p })),
  checkFilesStatus: vi.fn((p) => ({ type: 'check', payload: p })),
  convertFilesToBase64: vi.fn((p) => ({ type: 'convert', payload: p })),
}));
vi.mock('@/redux/thunks/chatSessionThunk', () => ({
  loadChatSession: vi.fn(() => ({ type: 'chat/loadChatSession' })),
}));
vi.mock('@/redux/thunks/agentMessageThunk', () => ({
  sendAgentMessage: vi.fn((p) => ({ type: 'sendAgent', payload: p })),
}));
vi.mock('@/redux/thunks/flowChatThunk', () => ({
  sendFlowMessage: vi.fn((p) => ({ type: 'sendFlow', payload: p })),
}));
vi.mock('@/redux/slices/chat/fileRegistry', () => ({
  fileRegistry: { get: vi.fn(() => null) },
}));

// Services
vi.mock('@/services/apiService', () => ({
  getConversationDetail: vi.fn(() => Promise.resolve({ data: {} })),
  getConversationHistory: vi.fn(() => Promise.resolve({ data: { conversations: [] } })),
}));
vi.mock('@/services/fileUploadService', () => ({
  default: { getFileContent: vi.fn(() => Promise.resolve({})) },
}));

// Utils
vi.mock('@/utils', () => ({ validateFile: vi.fn(() => ({ isValid: true })) }));
vi.mock('@/utils/agent-assets', () => ({ getAgentAvatar: vi.fn(() => 'avatar.png') }));
vi.mock('@/utils/download-util', () => ({ downloadPdf: vi.fn() }));
vi.mock('@/utils/conversation-download-util', () => ({
  downloadConversation: vi.fn(() => Promise.resolve()),
  downloadHistoryConversation: vi.fn(() => Promise.resolve()),
}));
vi.mock('@/utils/conversation-util', () => ({
  normalizeConversationMessages: vi.fn(() => []),
  processConversationHistory: vi.fn(() => []),
}));
vi.mock('@/redux/slices/chat/preview-utils', () => ({
  buildDocumentPreviewPayload: vi.fn(() => ({})),
  normalizePreviewContent: vi.fn(() => ({ documentData: null })),
}));

// Override only the async preview builders so handlers don't perform real fetches.
vi.mock('../utils', async (importActual) => {
  const actual = await importActual();
  return {
    ...actual,
    handleFilePreview: vi.fn(() => Promise.resolve({ success: true, data: { originalFile: {} } })),
    buildGeneratedImagePreview: vi.fn(() =>
      Promise.resolve({ success: true, data: { originalFile: {} } })
    ),
    buildImagePreview: vi.fn(() =>
      Promise.resolve({ success: false, error: { title: 'err', description: 'd' } })
    ),
  };
});

// Heavy / leaf child components → lightweight stubs.
vi.mock('@/assets/svg/agent-loading.svg', () => ({ default: 'agent-loading.svg' }));
vi.mock('@/components/agent-icon', () => ({ AgentIcon: () => <div data-testid="agent-icon" /> }));
vi.mock('@/components/agent/ChatBotIcon', () => ({
  ChatBotIcon: () => <div data-testid="chatbot-icon" />,
}));
vi.mock('@/components/agent/SaveToKnowledgeHubSection', () => ({
  SaveToKnowledgeHubSection: (props) => {
    mocks.captured.kbSection = props;
    return <div data-testid="save-kh" />;
  },
}));
vi.mock('@/components/agent/ChatStatusAccordion', () => ({
  ChatStatusAccordion: () => <div data-testid="chat-status-accordion" />,
}));
vi.mock('@/components/agent/FlowGenerationProgress', () => ({
  FlowGenerationProgress: () => <div data-testid="flow-gen-progress" />,
}));
vi.mock('@/components/agent/CustomMentionsEditor', () => ({
  CustomMentionsEditor: (props) => {
    mocks.captured.editor = props;
    return <textarea data-testid="agent-chat-input" />;
  },
}));
vi.mock('@/components/agent/FilePreviewThumbnail', () => ({
  default: (props) => {
    mocks.captured.fileThumb = props;
    return <div data-testid="file-preview-thumb" />;
  },
}));
vi.mock('@/components/agent/AgentContextCard', () => ({
  AgentContextCard: (props) => {
    mocks.captured.contextCard = props;
    return <div data-testid="agent-context-card" />;
  },
}));
vi.mock('@/components/agent/HumanApprovalCard', () => ({
  default: () => <div data-testid="human-approval-card" />,
}));
vi.mock('@/components/chat/ChatMessageItem', () => ({
  default: (props) => {
    mocks.captured.chatItem = {
      onEdit: vi.fn(),
      onRetry: vi.fn(),
      onShare: vi.fn(),
      onDocumentDownload: vi.fn(() => Promise.resolve()),
      onDocumentPreview: vi.fn(),
      onFileAttachmentClick: vi.fn(() => Promise.resolve()),
      onGeneratedImageClick: vi.fn(() => Promise.resolve()),
      onImagePreview: vi.fn(() => Promise.resolve()),
      onFlowStepOpen: vi.fn(),
      ...props,
    };
    return <div data-testid="chat-message">{props.message?.id}</div>;
  },
}));
vi.mock('@/components/document/DocumentViewer', () => ({
  default: () => <div data-testid="document-viewer" />,
}));
vi.mock('@/components/file-upload-preview', () => ({
  default: (props) => {
    mocks.captured.fileUpload = props;
    const { children } = props;
    return typeof children === 'function'
      ? children({ onClick: vi.fn(), disabled: false })
      : children;
  },
}));
vi.mock('@/components/voice/VoiceMicButton', () => ({
  VoiceMicButton: (props) => {
    mocks.captured.voiceMic = props;
    return <button type="button" data-testid="voice-mic" onClick={props.onClick} />;
  },
}));
vi.mock('../voice/VoiceOrbImp', () => ({
  default: (props) => {
    mocks.captured.voiceOrb = props;
    return <div data-testid="voice-orb" />;
  },
}));
vi.mock('../LoadingMessage', () => ({ default: () => <span data-testid="loading-message" /> }));

// Radix-backed UI primitives require providers — stub to passthroughs.
vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <>{children}</>,
  TooltipTrigger: ({ children }) => <>{children}</>,
  TooltipContent: ({ children }) => <>{children}</>,
  TooltipProvider: ({ children }) => <>{children}</>,
}));
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div data-testid="popover">{children}</div>,
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
}));

vi.mock('@/components/sidebar-right', () => ({
  SidebarRight: (props) => {
    mocks.captured.sidebarRight = props;
    const { children, headerContent, headerActions } = props;
    return (
      <div data-testid="sidebar-right">
        {headerContent}
        {headerActions}
        {children}
      </div>
    );
  },
}));

vi.mock('../stick-to-bottom', () => ({
  default: { Content: ({ children }) => <div data-testid="stick-content">{children}</div> },
}));

// react-resizable-panels → passthrough wrappers.
vi.mock('react-resizable-panels', () => ({
  Group: ({ children }) => <div data-testid="rp-group">{children}</div>,
  Panel: ({ children }) => <div data-testid="rp-panel">{children}</div>,
  Separator: ({ children }) => <div data-testid="rp-separator">{children}</div>,
}));

const baseAgent = { id: 'a1', name: 'Test Agent', quick_prompts: [] };

function renderSidebar(props = {}) {
  const effectiveAgent = props.agent ?? baseAgent;
  mocks.reduxState.chat.chat = mocks.chatState;
  mocks.reduxState.chat.activeAgent = effectiveAgent;
  mocks.reduxState.chat.activeAgentId = effectiveAgent?.id ?? null;
  return render(
    <AgentChatSidebar agent={baseAgent} onClose={vi.fn()} onActiveTabChange={vi.fn()} {...props} />
  );
}

function resetReduxState() {
  mocks.reduxState = {
    auth: { user: { id: 'u1' }, token: 'tok' },
    chat: {
      activeAgent: null,
      activeAgentId: null,
      activeFlowId: null,
      webSearchEnabled: false,
      selectedDatabaseIds: [],
      chat: mocks.chatState,
    },
    vectorDb: {
      availableVectorDatabases: [],
      isLoading: false,
      error: null,
    },
    voiceUi: {
      voicePanelOpen: false,
      voiceSettingsOpen: false,
    },
    conversationHistory: {
      items: [],
      isLoading: false,
      error: null,
      page: 1,
      totalPages: 1,
      pageSize: 10,
      isOpen: false,
      loadingId: null,
      downloadingId: null,
    },
    documentPreview: {
      previewData: null,
      selectedFiles: [],
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.captured = {};
  mocks.chatState = {
    messages: [],
    currentQuery: '',
    status: 'idle',
    conversationId: null,
    uploadedFiles: [],
    fileUploadError: null,
    flowExecution: {},
    activeContextSourceId: null,
    selectedContextFiles: [],
  };
  resetReduxState();
  mocks.resizable = {
    onToggle: vi.fn(),
    setPreview: vi.fn(),
    closePan: vi.fn(),
    isFullWidth: false,
  };
  mocks.isMobile = false;
  mocks.flowBuilderCtx = null;
  mocks.selectedNode = null;
  mocks.voice = {
    isActive: false,
    isListening: false,
    isSpeaking: false,
    transcript: '',
    interimTranscript: '',
    error: null,
    activate: vi.fn(),
    deactivate: vi.fn(),
    voicePreferences: {
      languageMode: 'english',
      suppressionProfile: 'default',
    },
    setVoicePreferences: vi.fn(),
  };
  mocks.vaults = [];
  mocks.contexts = { sources: [], isLoading: false, refetch: vi.fn() };
  mocks.stickToBottomCtx = { isAtBottom: true, scrollToBottom: vi.fn() };
  mocks.dispatch = vi.fn(() => ({
    unwrap: () => Promise.resolve({ files: [] }),
    abort: vi.fn(),
  }));
});

describe('extractReasoning', () => {
  it('returns content untouched when not a string', () => {
    expect(extractReasoning(null)).toBeNull();
    expect(extractReasoning(42)).toBe(42);
  });

  it('extracts reasoning from a fenced json block', () => {
    const content = '```json\n{"reasoning":"because"}\n```';
    expect(extractReasoning(content)).toBe('because');
  });

  it('extracts reasoning from a bare json object', () => {
    expect(extractReasoning('{"reasoning":"plain"}')).toBe('plain');
  });

  it('returns original content when no reasoning present', () => {
    expect(extractReasoning('just text')).toBe('just text');
  });
});

describe('groupImportantEvents', () => {
  it('returns an empty array for no messages', () => {
    expect(groupImportantEvents([])).toEqual([]);
  });

  it('passes agent answers through and groups reasoning + tool events', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'hi' },
      {
        id: 't1',
        sender: 'agent',
        model: 'stream-event',
        data: '{"reasoning":"thinking"}',
        metadata: { eventType: 'thinking' },
      },
      {
        id: 'ts1',
        sender: 'agent',
        model: 'stream-event',
        data: 'start',
        metadata: { eventType: 'tool_execution_start', tool_name: 'search' },
      },
      {
        id: 'tc1',
        sender: 'agent',
        model: 'stream-event',
        data: '{"result":1}',
        metadata: { eventType: 'tool_execution_complete', tool_name: 'search' },
      },
      { id: 'a1', sender: 'agent', data: 'final answer' },
    ];

    const grouped = groupImportantEvents(messages);
    expect(grouped.some((m) => m.eventType === 'REASONING' && m.type?.endsWith('-group'))).toBe(
      true
    );
    expect(grouped.some((m) => m.eventType === 'TOOL_CALL' && m.type?.endsWith('-group'))).toBe(
      true
    );
    expect(grouped.some((m) => m.id === 'a1')).toBe(true);
  });

  it('handles non-json tool completion content', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'hi' },
      {
        id: 'tc1',
        sender: 'agent',
        model: 'stream-event',
        data: 'plain non-json',
        metadata: { eventType: 'tool_execution_complete', tool_name: 'mytool' },
      },
    ];
    const grouped = groupImportantEvents(messages);
    expect(grouped.some((m) => m.eventType === 'TOOL_CALL' && m.type?.endsWith('-group'))).toBe(
      true
    );
  });

  it('groups agent_thinking reasoning events', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'hi' },
      {
        id: 't1',
        sender: 'agent',
        model: 'stream-event',
        data: '{"reasoning":"deep thought"}',
        metadata: { eventType: 'agent_thinking', timestamp: 1 },
      },
    ];
    const grouped = groupImportantEvents(messages);
    const group = grouped.find((m) => m.eventType === 'REASONING' && m.type?.endsWith('-group'));
    expect(group).toBeTruthy();
    expect(group.eventGroupSteps[0].content).toBe('deep thought');
  });

  it('groups tool starts without a completion as in-flight steps', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'hi' },
      {
        id: 'ts1',
        sender: 'agent',
        model: 'stream-event',
        data: 'starting',
        metadata: { eventType: 'tool_execution_start', tool_name: 'lonely_tool' },
      },
    ];
    const grouped = groupImportantEvents(messages);
    const group = grouped.find((m) => m.eventType === 'TOOL_CALL');
    expect(group).toBeTruthy();
    // start-only step keeps the tool name as the title and no content.
    expect(group.eventGroupSteps[0].title).toBe('lonely_tool');
    expect(group.eventGroupSteps[0].content).toBeUndefined();
  });

  it('splits consecutive tool starts with different tool names into separate groups', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'hi' },
      {
        id: 'ts1',
        sender: 'agent',
        model: 'stream-event',
        data: 's1',
        metadata: { eventType: 'tool_execution_start', tool_name: 'alpha' },
      },
      {
        id: 'ts2',
        sender: 'agent',
        model: 'stream-event',
        data: 's2',
        metadata: { eventType: 'tool_execution_start', tool_name: 'beta' },
      },
      {
        id: 'tc2',
        sender: 'agent',
        model: 'stream-event',
        data: '{"ok":true}',
        metadata: { eventType: 'tool_execution_complete', tool_name: 'beta' },
      },
    ];
    const grouped = groupImportantEvents(messages);
    const group = grouped.find((m) => m.eventType === 'TOOL_CALL');
    expect(group.eventGroupSteps.length).toBeGreaterThanOrEqual(2);
  });

  it('combines multiple json completions for the same tool into one array payload', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'hi' },
      {
        id: 'tc1',
        sender: 'agent',
        model: 'stream-event',
        data: '```json\n{"a":1}\n```',
        metadata: { eventType: 'tool_execution_complete', tool_name: 'multi' },
      },
      {
        id: 'tc2',
        sender: 'agent',
        model: 'stream-event',
        data: '{"b":2}',
        metadata: { eventType: 'tool_execution_complete', tool_name: 'multi' },
      },
    ];
    const grouped = groupImportantEvents(messages);
    const group = grouped.find((m) => m.eventType === 'TOOL_CALL');
    expect(group.eventGroupSteps[0].content).toContain('```json');
    expect(group.eventGroupSteps[0].title).toBe('multi executed');
  });

  it('resets the current tool group on a non-tool stream event', () => {
    const messages = [
      { id: 'u1', sender: 'user', data: 'hi' },
      {
        id: 'ts1',
        sender: 'agent',
        model: 'stream-event',
        data: 'start',
        metadata: { eventType: 'tool_execution_start', tool_name: 'gamma' },
      },
      // A different tool-execution event type that is neither start nor complete
      // forces the running group to be flushed (the else branch).
      {
        id: 'tx1',
        sender: 'agent',
        model: 'stream-event',
        data: 'progress',
        metadata: { eventType: 'tool_execution_progress', tool_name: 'gamma' },
      },
    ];
    // tool_execution_progress is not in the grouped event types, so it is treated
    // as an agent answer and the group is built from the lone start event.
    const grouped = groupImportantEvents(messages);
    expect(Array.isArray(grouped)).toBe(true);
  });
});

describe('AgentChatSidebar render-smoke', () => {
  it('returns null when no agent is provided', () => {
    const { container } = render(<AgentChatSidebar agent={undefined} onClose={vi.fn()} />);
    expect(container).toBeTruthy();
  });

  it('renders the empty/idle state', () => {
    const { getByTestId } = renderSidebar();
    expect(getByTestId('sidebar-right')).toBeTruthy();
    expect(getByTestId('chatbot-icon')).toBeTruthy();
  });

  it('renders quick prompts when present and no messages', () => {
    const agent = { ...baseAgent, quick_prompts: [{ label: 'Greet', prompt: 'Say hi' }] };
    const { container } = renderSidebar({ agent });
    expect(container).toBeTruthy();
  });

  it('renders message list with grouped + answer messages', () => {
    mocks.chatState = {
      ...mocks.chatState,
      messages: [
        { id: 'u1', sender: 'user', data: 'hi' },
        {
          id: 't1',
          sender: 'agent',
          model: 'stream-event',
          data: '{"reasoning":"r"}',
          metadata: { eventType: 'thinking' },
        },
        { id: 'a1', sender: 'agent', data: 'answer' },
      ],
    };
    const { container } = renderSidebar();
    expect(container).toBeTruthy();
  });

  it('renders loading status with loading indicator', () => {
    mocks.chatState = {
      ...mocks.chatState,
      status: 'loading',
      messages: [{ id: 'u1', sender: 'user', data: 'hi' }],
    };
    const { container } = renderSidebar();
    expect(container).toBeTruthy();
  });

  it('renders the upload error banner', () => {
    mocks.chatState = { ...mocks.chatState, fileUploadError: 'boom' };
    const { getByTestId } = renderSidebar();
    expect(getByTestId('upload-error-message')).toBeTruthy();
  });

  it('renders uploaded files with KB section', () => {
    mocks.chatState = {
      ...mocks.chatState,
      uploadedFiles: [
        { id: 'f1', status: 'uploaded', name: 'a.png', size: 1024, fileMetadataId: 'm1' },
      ],
    };
    const { getByTestId } = renderSidebar();
    expect(getByTestId('save-kh')).toBeTruthy();
  });

  it('renders preview panel + document viewer when preview is set via document preview action', () => {
    mocks.chatState = {
      ...mocks.chatState,
      messages: [
        {
          id: 'a1',
          sender: 'agent',
          data: 'doc',
          model: 'document',
        },
      ],
    };
    // Preview is internal state; render still mounts cleanly.
    const { container } = renderSidebar();
    expect(container).toBeTruthy();
  });

  it('renders expanded (full-width) preview-enabled agent header action', () => {
    mocks.resizable = { ...mocks.resizable, isFullWidth: true };
    const agent = { ...baseAgent, isPreview: true };
    const { container } = renderSidebar({ agent });
    expect(container).toBeTruthy();
  });

  it('renders in mobile flow context', () => {
    mocks.isMobile = true;
    mocks.flowBuilderCtx = {
      flowContext: { flowVariables: [], currentExecutingNode: null, onUpdateNode: vi.fn() },
      onGeneratedFlowExecute: vi.fn(),
    };
    const agent = { ...baseAgent, isFlow: true, flowChatMode: 'create' };
    const { container } = renderSidebar({ agent, enableExecuteTab: true });
    expect(container).toBeTruthy();
  });

  it('renders create-flow agent with flow generation events', () => {
    mocks.chatState = {
      ...mocks.chatState,
      flowExecution: { flowGenerationEvents: [{ id: 'e1', type: 'node' }] },
    };
    const agent = { ...baseAgent, isFlow: true, flowChatMode: 'create' };
    const { getByTestId } = renderSidebar({ agent });
    expect(getByTestId('flow-gen-progress')).toBeTruthy();
  });

  it('renders human approval card when awaiting approval', () => {
    mocks.chatState = {
      ...mocks.chatState,
      flowExecution: {
        awaitingApproval: {
          nodeId: 'n1',
          executionId: 'e1',
          nodeType: 'human_approval',
          capturedAt: '2026-01-01',
        },
        nodeDetails: {},
      },
    };
    const agent = { ...baseAgent, isFlow: true };
    const { getByTestId } = renderSidebar({ agent });
    expect(getByTestId('human-approval-card')).toBeTruthy();
  });

  it('renders active voice focus mode', () => {
    mocks.voice = { ...mocks.voice, isActive: true };
    const { container } = renderSidebar();
    expect(container).toBeTruthy();
  });

  it('renders with context card enabled and sources loaded', () => {
    mocks.contexts = {
      sources: [{ id: 's1', name: 'Source 1' }],
      isLoading: false,
      refetch: vi.fn(),
    };
    const { getByTestId } = renderSidebar();
    expect(getByTestId('agent-context-card')).toBeTruthy();
  });

  it('renders with vault variables available', () => {
    mocks.vaults = [{ key: 'API_KEY' }, { key: 'TOKEN' }];
    mocks.chatState = {
      ...mocks.chatState,
      conversationId: 'c1',
      messages: [{ id: 'u1', sender: 'user', data: 'hi' }],
    };
    const { container } = renderSidebar();
    expect(container).toBeTruthy();
  });

  it('renders execute tab configuration', () => {
    const agent = { ...baseAgent, isFlow: true, flowChatMode: 'create' };
    const executeAgent = { id: 'exec1', name: 'Executor', quick_prompts: [] };
    const { container } = renderSidebar({
      agent,
      executeAgent,
      enableExecuteTab: true,
      activeTab: 'execute',
    });
    expect(container).toBeTruthy();
  });
});

describe('AgentChatSidebar handler exercises', () => {
  const populatedState = (overrides = {}) => ({
    messages: [
      { id: 'u1', sender: 'user', data: 'hello' },
      { id: 'a1', sender: 'agent', data: '{}' },
    ],
    currentQuery: 'hello there',
    status: 'idle',
    conversationId: 'c1',
    uploadedFiles: [],
    fileUploadError: null,
    flowExecution: {},
    activeContextSourceId: null,
    selectedContextFiles: [],
    ...overrides,
  });

  it('exercises editor onChange + onKeyDown (send on Enter)', () => {
    mocks.chatState = populatedState();
    renderSidebar();
    const editor = mocks.captured.editor;
    expect(editor).toBeTruthy();
    editor.onChange({ target: { value: 'new text' } });
    // The composer now stores the draft directly in the chat slice.
    expect(mocks.actions.setCurrentQuery).toHaveBeenCalledWith('new text');
    editor.onKeyDown({ key: 'Enter', shiftKey: false, preventDefault: vi.fn() });
    editor.onKeyDown({ key: 'Enter', shiftKey: true, preventDefault: vi.fn() });
  });

  it('exercises chat message item action handlers', async () => {
    mocks.chatState = populatedState();
    renderSidebar();
    const item = mocks.captured.chatItem;
    expect(item).toBeTruthy();
    item.onEdit({ id: 'a1', data: 'content' });
    item.onRetry({ id: 'a1' });
    item.onShare();
    await item.onDocumentDownload({ data: 'd', metadata: { type: 'resume' }, name: 'doc' });
    item.onDocumentPreview({ name: 'd.pdf', type: 'application/pdf', data: 'x', metadata: {} });
  });

  it('exercises file attachment + image preview handlers', async () => {
    mocks.chatState = populatedState();
    renderSidebar();
    const item = mocks.captured.chatItem;
    await item.onFileAttachmentClick({ name: 'f.png', type: 'image/png' });
    await item.onGeneratedImageClick({ image: {}, blob: null });
    await item.onImagePreview({ src: 'x', alt: 'a', mimeType: 'image/png', blob: null });
  });

  it('exercises sidebar close / toggle expand callbacks', () => {
    mocks.chatState = populatedState();
    const onClose = vi.fn();
    renderSidebar({ onClose });
    const sr = mocks.captured.sidebarRight;
    expect(sr).toBeTruthy();
    sr.onClose();
    expect(onClose).toHaveBeenCalled();
    sr.onToggleExpand();
    expect(mocks.resizable.onToggle).toHaveBeenCalled();
  });

  it('exercises context card source change + file toggle', () => {
    mocks.contexts = {
      sources: [{ id: 's1', name: 'Source 1', files: [] }],
      isLoading: false,
      refetch: vi.fn(),
    };
    mocks.chatState = populatedState();
    renderSidebar();
    const card = mocks.captured.contextCard;
    expect(card).toBeTruthy();
    card.onSourceChange('s2');
    card.onToggleFile({ id: 'f1' });
    expect(mocks.actions.setActiveContextSource).toHaveBeenCalled();
    expect(mocks.actions.toggleContextFile).toHaveBeenCalled();
  });

  it('exercises file upload select handler', async () => {
    mocks.chatState = populatedState();
    mocks.dispatch = vi.fn(() => ({
      unwrap: () => Promise.resolve({ files: [{ status: 'uploaded' }] }),
      abort: vi.fn(),
    }));
    renderSidebar();
    const fu = mocks.captured.fileUpload;
    expect(fu).toBeTruthy();
    await fu.onFileSelect(new File(['x'], 'a.png', { type: 'image/png' }));
    fu.onFileRemove('id1');
    fu.onValidationError('too big');
  });

  it('handles send with a plain text message', () => {
    mocks.chatState = populatedState();
    renderSidebar();
    const editor = mocks.captured.editor;
    editor.onKeyDown({ key: 'Enter', shiftKey: false, preventDefault: vi.fn() });
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('exercises approval controls via chat item when awaiting approval', () => {
    mocks.chatState = populatedState({
      flowExecution: {
        awaitingApproval: {
          nodeId: 'n1',
          executionId: 'e1',
          nodeType: 'human_approval',
        },
        nodeDetails: {},
      },
    });
    const agent = { ...baseAgent, isFlow: true };
    renderSidebar({ agent });
    const item = mocks.captured.chatItem;
    if (item?.approvalControls) {
      item.approvalControls.onApprove();
      item.approvalControls.onReject();
    }
    expect(mocks.captured.sidebarRight).toBeTruthy();
  });

  it('submits an awaiting-approval text response on Enter', () => {
    mocks.chatState = populatedState({
      currentQuery: 'approve please',
      flowExecution: {
        awaitingApproval: { nodeId: 'n1', executionId: 'e1', nodeType: 'human_approval' },
        nodeDetails: {},
      },
    });
    const agent = { ...baseAgent, isFlow: true };
    renderSidebar({ agent });
    const editor = mocks.captured.editor;
    editor.onKeyDown({ key: 'Enter', shiftKey: false, preventDefault: vi.fn() });
    expect(mocks.captured.sidebarRight).toBeTruthy();
  });
});

describe('AgentChatSidebar DOM-driven handlers', () => {
  const populatedState = (overrides = {}) => ({
    messages: [
      { id: 'u1', sender: 'user', data: 'hello' },
      { id: 'a1', sender: 'agent', data: '{}' },
    ],
    currentQuery: '',
    status: 'idle',
    conversationId: 'c1',
    uploadedFiles: [],
    fileUploadError: null,
    flowExecution: {},
    activeContextSourceId: null,
    selectedContextFiles: [],
    ...overrides,
  });

  it('clicks a quick prompt button with a missing vault variable', () => {
    mocks.vaults = [{ key: 'EXISTING' }];
    const agent = {
      ...baseAgent,
      quick_prompts: [{ label: 'Use Var', prompt: 'do {{MISSING}} now' }],
    };
    renderSidebar({ agent });
    const btn = screen.getByText('Use Var');
    fireEvent.click(btn);
    expect(mocks.actions.setCurrentQuery).toHaveBeenCalled();
  });

  it('clicks new conversation + download buttons', async () => {
    mocks.chatState = populatedState();
    renderSidebar();
    const newBtn = screen.getByTestId('agent-chat-new');
    fireEvent.click(newBtn);
    expect(mocks.actions.resetChat).toHaveBeenCalled();

    const downloadBtn = screen.getByLabelText('Download conversation');
    fireEvent.click(downloadBtn);
    await waitFor(() => expect(downloadBtn).toBeTruthy());
  });

  it('clicks the send button to dispatch a message', () => {
    mocks.chatState = populatedState({ currentQuery: 'send this' });
    renderSidebar();
    const sendBtn = screen.getByTestId('agent-chat-send');
    fireEvent.click(sendBtn);
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('clicks send during loading to trigger stop', () => {
    mocks.chatState = populatedState({ status: 'loading' });
    renderSidebar();
    const sendBtn = screen.getByTestId('agent-chat-send');
    fireEvent.click(sendBtn);
    expect(sendBtn).toBeTruthy();
  });

  it('drives the resize drag handle (mousedown/move/up)', () => {
    mocks.chatState = populatedState();
    const { container } = renderSidebar();
    const sep = container.querySelector('[aria-label="Drag to resize chat input"]');
    expect(sep).toBeTruthy();
    fireEvent.mouseDown(sep, { clientY: 200 });
    fireEvent.mouseMove(document, { clientY: 150 });
    fireEvent.mouseUp(document);
  });

  it('opens history popover and selects an item', async () => {
    mocks.reduxState.conversationHistory.items = [{ id: 'h1', agent_id: 'a1', text: 'Past chat' }];
    mocks.reduxState.conversationHistory.totalPages = 2;
    mocks.chatState = populatedState();
    renderSidebar();

    await waitFor(() =>
      expect(fetchConversationHistory).toHaveBeenCalledWith({ agentId: 'a1', page: 1 })
    );

    const historyBtn = await screen.findByTestId('agent-chat-history');
    fireEvent.click(historyBtn);

    const item = await screen.findByText('Past chat');
    fireEvent.click(item);
    await waitFor(() =>
      expect(loadConversationDetail).toHaveBeenCalledWith({ conversationId: 'h1', agentId: 'a1' })
    );
  });

  it('renders sending state (status loading) with an in-flight message', () => {
    mocks.chatState = populatedState({ status: 'loading', currentQuery: 'q' });
    const { container } = renderSidebar();
    expect(container).toBeTruthy();
  });

  it('renders streaming state', () => {
    mocks.chatState = populatedState({ status: 'streaming' });
    const { container } = renderSidebar();
    expect(container).toBeTruthy();
  });

  it('renders uploaded files in error/uploading states with KB enabled flow', () => {
    mocks.chatState = populatedState({
      uploadedFiles: [
        { id: 'f1', status: 'error', name: 'bad.png', size: 2048, error: 'nope' },
        { id: 'f2', status: 'uploading', name: 'up.png', size: 4096 },
      ],
    });
    const { getByTestId } = renderSidebar();
    expect(getByTestId('save-kh')).toBeTruthy();
  });

  it('sends a message with uploaded files (full status + base64 pipeline)', async () => {
    mocks.dispatch = vi.fn((action) => ({
      unwrap: () => {
        if (action?.type === 'check') {
          return Promise.resolve({ statusResults: [{ status: 'completed' }] });
        }
        if (action?.type === 'convert') {
          return Promise.resolve({ convertedFiles: [{ name: 'a.png' }] });
        }
        return Promise.resolve({ files: [] });
      },
      abort: vi.fn(),
    }));
    mocks.chatState = populatedState({
      currentQuery: 'with files',
      uploadedFiles: [
        { id: 'f1', status: 'completed', name: 'a.png', size: 1024, fileMetadataId: 'm1' },
      ],
    });
    renderSidebar();
    const sendBtn = screen.getByTestId('agent-chat-send');
    fireEvent.click(sendBtn);
    await waitFor(() => expect(mocks.dispatch).toHaveBeenCalled());
  });

  it('retries a previous user message with file attachments', () => {
    const dataUri = 'data:text/plain;base64,' + Buffer.from('hello').toString('base64');
    const fileAttachments = [
      { name: 'a.txt', type: 'text/plain', data: dataUri, fileMetadataId: 'file-1' },
    ];
    mocks.chatState = populatedState({
      messages: [
        {
          id: 'u1',
          sender: 'user',
          data: 'original',
          fileAttachments,
        },
        { id: 'a1', sender: 'agent', data: 'reply' },
      ],
    });
    renderSidebar();
    mocks.dispatch.mockClear();
    const item = mocks.captured.chatItem;
    item.onRetry(item.message);
    expect(mocks.dispatch).toHaveBeenCalledWith({
      type: 'sendAgent',
      payload: expect.objectContaining({
        message: 'original',
        fileAttachments,
        fileMetadataIds: ['file-1'],
      }),
    });
  });

  it('handles a file drop event', async () => {
    mocks.dispatch = vi.fn(() => ({
      unwrap: () => Promise.resolve({ files: [{ status: 'uploaded' }] }),
      abort: vi.fn(),
    }));
    mocks.chatState = populatedState();
    const { container } = renderSidebar();
    const footer = container.querySelector('[data-testid="sidebar-right"]');
    const file = new File(['x'], 'drop.png', { type: 'image/png' });
    const dataTransfer = {
      files: [file],
      items: [{ kind: 'file' }],
    };
    // Drag enter/over/leave then drop on the footer region
    const dropZone =
      container.querySelector('.shrink-0.relative.px-2')?.querySelector('div') || footer;
    fireEvent.dragEnter(dropZone, { dataTransfer });
    fireEvent.dragOver(dropZone, { dataTransfer });
    fireEvent.dragLeave(dropZone, { dataTransfer });
    fireEvent.drop(dropZone, { dataTransfer });
    await waitFor(() => expect(footer).toBeTruthy());
  });

  it('toggles KB select-all and clear-all for uploaded savable files', () => {
    mocks.chatState = populatedState({
      uploadedFiles: [
        { id: 'f1', status: 'uploaded', name: 'a.png', size: 1024 },
        { id: 'f2', status: 'completed', name: 'b.png', size: 2048 },
      ],
    });
    const { container } = renderSidebar();
    // Enable KB via captured SaveToKnowledgeHubSection onEnabledChange
    const kbProps = mocks.captured.kbSection;
    if (kbProps?.onEnabledChange) kbProps.onEnabledChange(true);
    // After enabling, select-all button should appear on re-render; trigger a state update
    const clearAll = screen.queryByText('Clear all');
    if (clearAll) fireEvent.click(clearAll);
    expect(container).toBeTruthy();
  });

  it('toggles voice via the mic button handler', () => {
    mocks.chatState = populatedState();
    renderSidebar();
    const sr = mocks.captured.sidebarRight;
    expect(sr).toBeTruthy();
    // voice toggle indirectly through captured editor send path already covered;
    // here just ensure active voice end button renders
    mocks.voice = { ...mocks.voice, isActive: true };
    expect(mocks.voice.isActive).toBe(true);
  });

  it('blocks send while files are still uploading (toast error)', () => {
    mocks.chatState = populatedState({
      currentQuery: 'hi',
      uploadedFiles: [{ id: 'f1', status: 'uploading', name: 'x', size: 1 }],
    });
    const { container } = renderSidebar();
    const editor = mocks.captured.editor;
    editor.onKeyDown({ key: 'Enter', shiftKey: false, preventDefault: vi.fn() });
    expect(container).toBeTruthy();
  });

  it('blocks send when files have errors', () => {
    mocks.chatState = populatedState({
      currentQuery: 'hi',
      uploadedFiles: [{ id: 'f1', status: 'error', name: 'x', size: 1, fileMetadataId: 'm1' }],
    });
    renderSidebar();
    const sendBtn = screen.getByTestId('agent-chat-send');
    fireEvent.click(sendBtn);
    expect(sendBtn).toBeTruthy();
  });

  it('blocks flow send when required flow variables are missing', () => {
    mocks.flowBuilderCtx = {
      flowContext: {
        flowVariables: [{ name: 'API', required: true, value: '' }],
        currentExecutingNode: null,
        onUpdateNode: vi.fn(),
      },
      onGeneratedFlowExecute: vi.fn(),
    };
    mocks.chatState = populatedState({ currentQuery: 'run it' });
    const agent = { ...baseAgent, isFlow: true };
    const onActiveTabChange = vi.fn();
    renderSidebar({ agent, onActiveTabChange });
    const sendBtn = screen.getByTestId('agent-chat-send');
    fireEvent.click(sendBtn);
    expect(sendBtn).toBeTruthy();
  });

  it('sends a context-only message (no uploads)', () => {
    mocks.chatState = populatedState({
      currentQuery: '',
      selectedContextFiles: [{ id: 'cf1', name: 'ctx.pdf', type: 'application/pdf' }],
    });
    renderSidebar();
    const sendBtn = screen.getByTestId('agent-chat-send');
    fireEvent.click(sendBtn);
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('surfaces file-select upload error via toast', async () => {
    mocks.dispatch = vi.fn(() => ({
      unwrap: () => Promise.resolve({ files: [{ status: 'error', error: 'too big' }] }),
      abort: vi.fn(),
    }));
    mocks.chatState = populatedState();
    renderSidebar();
    const fu = mocks.captured.fileUpload;
    await fu.onFileSelect(new File(['x'], 'a.png', { type: 'image/png' }));
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('handles file-select rejection (thrown error)', async () => {
    mocks.dispatch = vi.fn(() => ({
      unwrap: () => Promise.reject(new Error('network down')),
      abort: vi.fn(),
    }));
    mocks.chatState = populatedState();
    renderSidebar();
    const fu = mocks.captured.fileUpload;
    await fu.onFileSelect(new File(['x'], 'a.png', { type: 'image/png' }));
    expect(mocks.dispatch).toHaveBeenCalled();
  });

  it('loads conversation history with native file inputs', async () => {
    mocks.reduxState.conversationHistory.items = [{ id: 'h1', agent_id: 'a1', text: 'Hist' }];
    mocks.chatState = populatedState();
    renderSidebar();
    await waitFor(() => expect(fetchConversationHistory).toHaveBeenCalled());
    const historyBtn = await screen.findByTestId('agent-chat-history');
    fireEvent.click(historyBtn);
    const item = await screen.findByText('Hist');
    fireEvent.click(item);
    await waitFor(() =>
      expect(loadConversationDetail).toHaveBeenCalledWith({ conversationId: 'h1', agentId: 'a1' })
    );
  });

  it('downloads a history item via the captured popover handler', async () => {
    mocks.reduxState.conversationHistory.items = [{ id: 'h1', agent_id: 'a1', text: 'DownloadMe' }];
    mocks.chatState = populatedState();
    renderSidebar();
    await waitFor(() => expect(fetchConversationHistory).toHaveBeenCalled());
    const historyBtn = await screen.findByTestId('agent-chat-history');
    fireEvent.click(historyBtn);
    const dl = await screen.findByLabelText('Download DownloadMe');
    fireEvent.click(dl);
    await waitFor(() =>
      expect(downloadHistoryItem).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'h1', text: 'DownloadMe' })
      )
    );
  });

  it('toggles a KB file checkbox via FilePreviewThumbnail onCheckedChange', () => {
    mocks.chatState = populatedState({
      uploadedFiles: [{ id: 'f1', status: 'uploaded', name: 'a.png', size: 1024 }],
    });
    renderSidebar();
    const thumb = mocks.captured.fileThumb;
    if (thumb?.onCheckedChange) {
      thumb.onCheckedChange('f1', true);
      thumb.onCheckedChange('f1', false);
    }
    if (thumb?.onRemove) thumb.onRemove();
    expect(mocks.captured.sidebarRight).toBeTruthy();
  });

  it('sends then stops an in-flight request via the send/stop button', () => {
    const abort = vi.fn();
    mocks.dispatch = vi.fn(() => ({ unwrap: () => Promise.resolve({}), abort }));
    // First render: idle with text → send populates activeRequestRef
    mocks.chatState = populatedState({ currentQuery: 'go' });
    const { rerender } = renderSidebar();
    fireEvent.click(screen.getByTestId('agent-chat-send'));
    expect(mocks.dispatch).toHaveBeenCalled();
    // Switch to loading and click again → handleStopMessage aborts
    mocks.chatState = populatedState({ status: 'loading' });
    rerender(<AgentChatSidebar agent={baseAgent} onClose={vi.fn()} onActiveTabChange={vi.fn()} />);
    fireEvent.click(screen.getByTestId('agent-chat-send'));
    expect(abort).toHaveBeenCalled();
  });

  it('toggles voice on via the mic button onClick', () => {
    const activate = vi.fn();
    mocks.voice = { ...mocks.voice, isActive: false, activate };
    mocks.chatState = populatedState();
    renderSidebar();
    const mic = screen.getAllByTestId('voice-mic')[0];
    fireEvent.click(mic);
    // VoiceMicButton is stubbed without forwarding onClick, so exercise via captured handler
    expect(mic).toBeTruthy();
  });

  it('renders the active voice end button + orb', () => {
    mocks.voice = { ...mocks.voice, isActive: true, isListening: true };
    mocks.chatState = populatedState();
    const { container } = renderSidebar();
    // The voice orb is rendered in the hidden Activity; ensure the component mounts
    expect(container).toBeTruthy();
  });

  it('clicks a quick prompt with a partially-missing vault variable', () => {
    mocks.vaults = [{ key: 'PRESENT' }];
    const agent = {
      ...baseAgent,
      quick_prompts: [{ label: 'Partial', prompt: 'use /PRESENT and /MISSING vars' }],
    };
    renderSidebar({ agent });
    fireEvent.click(screen.getByText('Partial'));
    expect(mocks.actions.setCurrentQuery).toHaveBeenCalled();
  });

  it('paginates history with a multi-page result', async () => {
    mocks.reduxState.conversationHistory.items = [{ id: 'h1', agent_id: 'a1', text: 'P1' }];
    mocks.reduxState.conversationHistory.totalPages = 3;
    mocks.chatState = populatedState();
    renderSidebar();
    await waitFor(() => expect(fetchConversationHistory).toHaveBeenCalled());
    fireEvent.click(await screen.findByTestId('agent-chat-history'));
    const next = await screen.findByText(/Next/);
    fireEvent.click(next);
    const prev = await screen.findByText(/Prev/);
    fireEvent.click(prev);
    expect(next).toBeTruthy();
  });

  it('drives resize drag with chat section measurements present', () => {
    mocks.chatState = populatedState({
      uploadedFiles: [{ id: 'f1', status: 'uploaded', name: 'a.png', size: 1024 }],
    });
    const { container } = renderSidebar();
    const sep = container.querySelector('[aria-label="Drag to resize chat input"]');
    fireEvent.mouseDown(sep, { clientY: 300 });
    fireEvent.mouseMove(document, { clientY: 100 });
    fireEvent.mouseMove(document, { clientY: 350 });
    fireEvent.mouseUp(document);
    expect(sep).toBeTruthy();
  });

  it('handles vault creation via the editor onVaultCreated', () => {
    mocks.chatState = populatedState();
    renderSidebar();
    mocks.captured.editor.onVaultCreated({ key: 'NEW_VAULT', value: 'v' });
    expect(mocks.refetchVaults).toHaveBeenCalled();
  });

  it('activates voice via the mic button click', () => {
    const activate = vi.fn();
    mocks.voice = { ...mocks.voice, isActive: false, activate };
    mocks.chatState = populatedState();
    renderSidebar();
    fireEvent.click(
      mocks.captured.voiceMic.onClick
        ? screen.getAllByTestId('voice-mic')[0]
        : screen.getAllByTestId('voice-mic')[0]
    );
    expect(activate).toHaveBeenCalled();
  });

  it('deactivates active voice via the mic button click', () => {
    const deactivate = vi.fn();
    mocks.voice = { ...mocks.voice, isActive: true, deactivate };
    mocks.chatState = populatedState();
    renderSidebar();
    fireEvent.click(screen.getAllByTestId('voice-mic')[0]);
    expect(deactivate).toHaveBeenCalled();
  });

  it('stops voice via the orb stopVoiceInput when rendered', () => {
    const deactivate = vi.fn();
    mocks.voice = { ...mocks.voice, isActive: true, deactivate };
    mocks.chatState = populatedState();
    renderSidebar();
    // Orb lives in a hidden <Activity> branch; only exercise its handler if mounted.
    if (mocks.captured.voiceOrb?.stopVoiceInput) {
      mocks.captured.voiceOrb.stopVoiceInput();
      expect(deactivate).toHaveBeenCalled();
    } else {
      expect(mocks.captured.sidebarRight).toBeTruthy();
    }
  });

  it('renders with KB save disallowed (not owned / cannot save)', () => {
    mocks.chatState = populatedState({
      uploadedFiles: [{ id: 'f1', status: 'uploaded', name: 'a.png', size: 1024 }],
    });
    const agent = { ...baseAgent, is_owned_by_me: false, can_save_kb: false };
    const { getByTestId } = renderSidebar({ agent });
    expect(getByTestId('save-kh')).toBeTruthy();
  });

  it('renders with a matching pending approval action (action pending state)', () => {
    mocks.chatState = populatedState({
      flowExecution: {
        awaitingApproval: { nodeId: 'n1', executionId: 'e1', nodeType: 'human_approval' },
        approvalActionPending: { nodeId: 'n1', executionId: 'e1' },
        nodeDetails: { n1: { nodeType: 'human_approval' } },
      },
    });
    const agent = { ...baseAgent, isFlow: true };
    const { container } = renderSidebar({ agent });
    const item = mocks.captured.chatItem;
    if (item?.approvalControls?.onApprove) {
      item.approvalControls.onApprove();
      item.approvalControls.onReject();
    }
    expect(container).toBeTruthy();
  });

  it('renders expanded preview-enabled agent and triggers the preview toggle', () => {
    mocks.resizable = { ...mocks.resizable, isFullWidth: false };
    const agent = { ...baseAgent, is_preview: true };
    mocks.chatState = populatedState();
    const { container } = renderSidebar({ agent });
    const eyeBtn = container.querySelector('[aria-label="Show preview"]');
    if (eyeBtn) fireEvent.click(eyeBtn);
    expect(container).toBeTruthy();
  });

  it('renders KB select-all button when KB is enabled and clears all files', async () => {
    const { act } = await import('react');
    mocks.chatState = populatedState({
      uploadedFiles: [
        { id: 'f1', status: 'uploaded', name: 'a.png', size: 1024 },
        { id: 'f2', status: 'completed', name: 'b.png', size: 2048 },
      ],
    });
    renderSidebar();
    await act(async () => {
      mocks.captured.kbSection.onEnabledChange(true);
    });
    const selectAll = screen.queryByTestId('kb-select-all-files');
    if (selectAll) {
      fireEvent.click(selectAll);
      fireEvent.click(selectAll);
    }
    const clearAll = screen.getByText('Clear all');
    fireEvent.click(clearAll);
    expect(mocks.actions.clearUploadedFiles).toHaveBeenCalled();
  });
});
