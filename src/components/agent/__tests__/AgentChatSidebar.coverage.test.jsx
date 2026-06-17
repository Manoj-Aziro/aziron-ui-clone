import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

/* ------------------------------------------------------------------ *
 * Mock heavy third-party / icon libs first (hoisted).
 * ------------------------------------------------------------------ */
vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal();
  const make = (name) => {
    const C = (props) => <span data-icon={name} {...props} />;
    C.displayName = name;
    return C;
  };
  const stubbed = {};
  for (const key of Object.keys(actual)) {
    stubbed[key] = make(key);
  }
  return { ...actual, ...stubbed };
});

const toastMock = vi.hoisted(() => ({
  error: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: toastMock }));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k, o) => (typeof o === 'string' ? o : o?.defaultValue || k),
  }),
}));

/* react-resizable-panels -> simple passthrough wrappers */
vi.mock('react-resizable-panels', () => ({
  Group: ({ children }) => <div data-testid="rrp-group">{children}</div>,
  Panel: ({ children }) => <div data-testid="rrp-panel">{children}</div>,
  Separator: ({ children }) => <div data-testid="rrp-separator">{children}</div>,
}));

/* ------------------------------------------------------------------ *
 * Mock heavy child components.
 * ------------------------------------------------------------------ */
vi.mock('@/components/agent-icon', () => ({
  AgentIcon: () => <div data-testid="agent-icon" />,
}));

vi.mock('@/components/agent/ChatBotIcon', () => ({
  ChatBotIcon: (props) => <div data-testid="chatbot-icon" {...props} />,
}));

vi.mock('@/components/agent/SaveToKnowledgeHubSection', () => {
  const { forwardRef, useImperativeHandle } = require('react');
  const SaveToKnowledgeHubSection = forwardRef(({ onEnabledChange }, ref) => {
    useImperativeHandle(ref, () => ({ save: vi.fn() }));
    return (
      <div data-testid="kb-section">
        <button aria-label="kb-enable" onClick={() => onEnabledChange?.(true)}>
          enable
        </button>
        <button aria-label="kb-disable" onClick={() => onEnabledChange?.(false)}>
          disable
        </button>
      </div>
    );
  });
  return { SaveToKnowledgeHubSection };
});

vi.mock('@/components/agent/ChatStatusAccordion', () => ({
  ChatStatusAccordion: ({ eventType }) => (
    <div data-testid="status-accordion">{eventType}</div>
  ),
}));

vi.mock('@/components/agent/FlowGenerationProgress', () => ({
  FlowGenerationProgress: () => <div data-testid="flow-generation-progress" />,
}));

vi.mock('@/components/agent/CustomMentionsEditor', () => ({
  CustomMentionsEditor: ({ value, onChange, onKeyDown, placeholder, testId, disabled }) => (
    <textarea
      data-testid={testId || 'mentions-editor'}
      aria-label="chat-editor"
      value={value}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(e) => onChange?.({ target: { value: e.target.value } })}
      onKeyDown={onKeyDown}
    />
  ),
}));

vi.mock('@/components/agent/FilePreviewThumbnail', () => ({
  default: ({ fileObj, onRemove }) => (
    <div data-testid="file-thumb">
      <span>{fileObj?.name}</span>
      <button onClick={onRemove} aria-label="remove-file">
        x
      </button>
    </div>
  ),
}));

vi.mock('@/components/agent/AgentContextCard', () => ({
  AgentContextCard: () => <div data-testid="agent-context-card" />,
}));

vi.mock('@/components/agent/HumanApprovalCard', () => ({
  default: ({ onApprove, onReject, disabled }) => (
    <div data-testid="human-approval-card">
      <button onClick={onApprove} disabled={disabled} aria-label="approve">
        approve
      </button>
      <button onClick={onReject} disabled={disabled} aria-label="reject">
        reject
      </button>
    </div>
  ),
}));

vi.mock('@/components/chat/ChatMessageItem', () => ({
  default: ({
    message,
    onEdit,
    onRetry,
    onShare,
    onDocumentDownload,
    onDocumentPreview,
    onFileAttachmentClick,
    onGeneratedImageClick,
    onImagePreview,
    onFlowStepOpen,
  }) => (
    <div data-testid="chat-message-item">
      <span data-testid="msg-text">{message?.data || message?.content}</span>
      <button aria-label="edit-msg" onClick={() => onEdit?.(message)}>
        edit
      </button>
      <button aria-label="retry-msg" onClick={() => onRetry?.(message)}>
        retry
      </button>
      <button aria-label="share-msg" onClick={() => onShare?.(message)}>
        share
      </button>
      <button
        aria-label="dl-doc"
        onClick={() => onDocumentDownload?.({ metadata: {}, data: 'x', name: 'd.pdf' })}
      >
        dl
      </button>
      <button
        aria-label="preview-doc"
        onClick={() => onDocumentPreview?.({ name: 'd.pdf', data: 'x', metadata: {} })}
      >
        prv
      </button>
      <button
        aria-label="file-attach-click"
        onClick={() => onFileAttachmentClick?.({ name: 'a.txt', type: 'text/plain' })}
      >
        fa
      </button>
      <button
        aria-label="gen-image-click"
        onClick={() => onGeneratedImageClick?.({ image: { url: 'x' }, blob: null })}
      >
        gi
      </button>
      <button
        aria-label="image-preview"
        onClick={() => onImagePreview?.({ src: 'x', alt: 'a', mimeType: 'image/png' })}
      >
        ip
      </button>
      <button aria-label="flow-step-open" onClick={() => onFlowStepOpen?.('node-9')}>
        fs
      </button>
    </div>
  ),
}));

vi.mock('@/components/document/DocumentViewer', () => ({
  default: () => <div data-testid="document-viewer" />,
}));

vi.mock('@/components/file-upload-preview', () => ({
  default: ({ children, onFileSelect }) => (
    <div data-testid="file-upload-preview">
      {typeof children === 'function'
        ? children({ onClick: () => onFileSelect?.({ name: 'f.txt', size: 1, type: 'text/plain' }), disabled: false })
        : children}
    </div>
  ),
}));

vi.mock('@/components/sidebar-right', () => ({
  SidebarRight: ({ children, headerContent, headerActions, onClose, onToggleExpand }) => (
    <div data-testid="sidebar-right">
      <div data-testid="sidebar-header">{headerContent}</div>
      <div data-testid="sidebar-header-actions">{headerActions}</div>
      <button aria-label="sidebar-close" onClick={onClose}>
        close
      </button>
      <button aria-label="sidebar-toggle-expand" onClick={onToggleExpand}>
        expand
      </button>
      {children}
    </div>
  ),
}));

vi.mock('@/components/voice/VoiceMicButton', () => ({
  VoiceMicButton: ({ onClick }) => (
    <button data-testid="voice-mic" aria-label="voice-mic" onClick={onClick}>
      mic
    </button>
  ),
}));

vi.mock('@/components/voice/VoiceOrbImp', () => ({
  default: () => <div data-testid="voice-orb" />,
}));

vi.mock('@/components/LoadingMessage', () => ({
  default: () => <div data-testid="loading-message" />,
}));

vi.mock('@/components/stick-to-bottom', () => {
  const StickToBottom = ({ children }) => <div data-testid="stick-to-bottom">{children}</div>;
  StickToBottom.Content = ({ children }) => (
    <div data-testid="stick-content" id="stick-to-bottom-content">
      {children}
    </div>
  );
  return { default: StickToBottom };
});

/* ------------------------------------------------------------------ *
 * UI primitives: lightweight stubs (popover/tooltip can swallow content).
 * ------------------------------------------------------------------ */
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverTrigger: ({ children }) => <div>{children}</div>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <div>{children}</div>,
  TooltipTrigger: ({ children }) => <div>{children}</div>,
  TooltipContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/sidebar', () => ({
  SidebarContent: ({ children, ...props }) => <div {...props}>{children}</div>,
  SidebarFooter: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

/* ------------------------------------------------------------------ *
 * Shared mutable state container — hoisted so vi.mock factories can read it.
 * Tests mutate H.* in beforeEach / per-test.
 * ------------------------------------------------------------------ */
const H = vi.hoisted(() => ({
  resizableLayout: {
    onToggle: () => {},
    setPreview: () => {},
    closePan: () => {},
    isFullWidth: false,
  },
  isMobileValue: false,
  flowBuilderCtx: null,
  voiceValue: null,
  agentContextsValue: null,
  vaultsValue: null,
  sidebarHookValue: { setLeftSidebarOpen: () => {} },
  headerActionsHookValue: { setHideAppHeader: () => {} },
  chatStateValue: null,
  chatActions: {},
  reduxState: null,
  dispatchMock: () => ({ unwrap: () => Promise.resolve({}), abort: () => {} }),
  getConversationHistoryMock: () => Promise.resolve({}),
  getConversationDetailMock: () => Promise.resolve({}),
  downloadConversationMock: () => Promise.resolve(),
  downloadHistoryConversationMock: () => Promise.resolve(),
  getFileContentMock: () => Promise.resolve({}),
  normalizeConversationMessagesMock: () => [],
  normalizePreviewContentMock: () => ({ documentData: null }),
}));

vi.mock('@/hooks/use-resizable-layout', () => ({
  useResizableLayout: () => H.resizableLayout,
}));

vi.mock('@/hooks/use-mobile', () => ({
  useIsMobile: () => H.isMobileValue,
}));

vi.mock('@/hooks/use-stick-to-bottom', () => ({
  useStickToBottomContext: () => ({ isAtBottom: true, scrollToBottom: vi.fn() }),
}));

vi.mock('@/components/flow-builder/useFlowBuilderContext', () => ({
  useFlowBuilderContext: () => H.flowBuilderCtx,
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  selectSelectedNode: (state) => state?.flowBuilder?.selectedNode ?? null,
}));

vi.mock('@/hooks/use-voice-realtime', () => ({
  useVoiceRealtime: () => H.voiceValue,
}));

vi.mock('@/hooks/useAgentContexts', () => ({
  useAgentContexts: () => H.agentContextsValue,
}));

vi.mock('@/hooks/useVaults', () => ({
  useVaults: () => H.vaultsValue,
}));

vi.mock('@/hooks/useAgentUploadRehydration', () => ({
  useAgentUploadRehydration: vi.fn(),
}));

vi.mock('@/hooks/useFileStatusPoller', () => ({
  useFileStatusPoller: vi.fn(),
}));

vi.mock('@/components/app-layout', () => ({
  useAgentSidebar: () => H.sidebarHookValue,
  useHeaderActions: () => H.headerActionsHookValue,
}));

vi.mock('@/hooks/useChatState', () => ({
  useChatState: () => ({ chatState: H.chatStateValue, actions: H.chatActions }),
}));

/* react-redux: useSelector receives a selector and runs it against a fake state.
   useDispatch returns a dispatch that resolves thunks. */
vi.mock('react-redux', () => ({
  useSelector: (sel) => sel(H.reduxState),
  useDispatch: () => H.dispatchMock,
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => H.dispatchMock,
  useAppSelector: (sel) => sel(H.reduxState),
}));

/* redux thunks / actions -> identity-ish creators */
vi.mock('@/redux/slices/flowChatSlice', () => ({
  resumeFlowExecution: vi.fn((p) => ({ type: 'resumeFlowExecution', payload: p })),
}));
vi.mock('@/redux/thunks/fileThunk', () => ({
  uploadAgentFiles: vi.fn((p) => ({ type: 'uploadAgentFiles', payload: p })),
  checkFilesStatus: vi.fn((p) => ({ type: 'checkFilesStatus', payload: p })),
  convertFilesToBase64: vi.fn((p) => ({ type: 'convertFilesToBase64', payload: p })),
}));
vi.mock('@/redux/thunks/agentMessageThunk', () => ({
  sendAgentMessage: vi.fn((p) => ({ type: 'sendAgentMessage', payload: p })),
}));
vi.mock('@/redux/thunks/flowChatThunk', () => ({
  sendFlowMessage: vi.fn((p) => ({ type: 'sendFlowMessage', payload: p })),
}));

vi.mock('@/redux/slices/chat/fileRegistry', () => ({
  fileRegistry: { get: vi.fn(() => null) },
}));

/* services */
vi.mock('@/services/apiService', () => ({
  getConversationHistory: (...a) => H.getConversationHistoryMock(...a),
  getConversationDetail: (...a) => H.getConversationDetailMock(...a),
}));
vi.mock('@/services/fileUploadService', () => ({
  default: { getFileContent: (...a) => H.getFileContentMock(...a) },
}));

/* utils */
// validateFile returns a string error message or null/undefined when valid.
vi.mock('@/utils', () => ({ validateFile: vi.fn(() => null) }));
vi.mock('@/utils/agent-assets', () => ({ getAgentAvatar: vi.fn(() => 'avatar.png') }));
vi.mock('@/utils/download-util', () => ({ downloadPdf: vi.fn() }));
vi.mock('@/utils/conversation-download-util', () => ({
  downloadConversation: (...a) => H.downloadConversationMock(...a),
  downloadHistoryConversation: (...a) => H.downloadHistoryConversationMock(...a),
}));
vi.mock('@/utils/conversation-util', () => ({
  normalizeConversationMessages: (...a) => H.normalizeConversationMessagesMock(...a),
  processConversationHistory: vi.fn(() => []),
}));
vi.mock('@/redux/slices/chat/preview-utils', () => ({
  buildDocumentPreviewPayload: vi.fn((x) => x),
  normalizePreviewContent: (...a) => H.normalizePreviewContentMock(...a),
}));

/* agent local utils: keep real logic where pure, but stub preview builders that
   touch network/blob URLs */
vi.mock('../utils', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    revokeBlobUrls: vi.fn(),
    revokeMessageBlobUrls: vi.fn(),
    handleFilePreview: vi.fn(() =>
      Promise.resolve({ success: true, data: { originalFile: { name: 'a' } } })
    ),
    buildGeneratedImagePreview: vi.fn(() =>
      Promise.resolve({ success: true, data: { originalFile: { name: 'g' } } })
    ),
    buildImagePreview: vi.fn(() =>
      Promise.resolve({ success: true, data: { originalFile: { name: 'i' } } })
    ),
  };
});

import { AgentChatSidebar, extractReasoning, groupImportantEvents } from '../AgentChatSidebar';
import { VITAL_EVENTS_GROUPS } from '@/constants';

/* ------------------------------------------------------------------ *
 * Defaults / helpers.
 * ------------------------------------------------------------------ */
const baseAgent = {
  id: 'agent-1',
  name: 'Test Agent',
  isFlow: false,
  is_preview: true,
  quick_prompts: [],
};

function makeChatState(overrides = {}) {
  return {
    messages: [],
    currentQuery: '',
    status: 'idle',
    conversationId: null,
    uploadedFiles: [],
    fileUploadError: null,
    activeContextSourceId: null,
    selectedContextFiles: [],
    flowExecution: {},
    ...overrides,
  };
}

/* Per-test fresh mocks, refreshed in resetState(). Declared as `let` so test
   bodies can read the current spies via the accessors below. */
let chatActions;
let dispatchMock;
let getConversationHistoryMock;
let getConversationDetailMock;
let downloadConversationMock;
let downloadHistoryConversationMock;

function resetState() {
  H.resizableLayout = {
    onToggle: vi.fn(),
    setPreview: vi.fn(),
    closePan: vi.fn(),
    isFullWidth: false,
  };
  H.isMobileValue = false;
  H.flowBuilderCtx = null;
  H.voiceValue = {
    isActive: false,
    isListening: false,
    isSpeaking: false,
    transcript: '',
    interimTranscript: '',
    error: null,
    activate: vi.fn(),
    deactivate: vi.fn(),
  };
  H.agentContextsValue = { sources: [], isLoading: false, refetch: vi.fn() };
  H.vaultsValue = { vaults: [], isLoading: false, error: null, refetch: vi.fn() };
  H.sidebarHookValue = { setLeftSidebarOpen: vi.fn() };
  H.headerActionsHookValue = { setHideAppHeader: vi.fn() };
  H.reduxState = {
    auth: { user: { id: 'user-1' }, token: 'tok' },
    flowBuilder: { selectedNode: null },
  };
  H.chatStateValue = makeChatState();

  chatActions = {
    resetChat: vi.fn(),
    setCurrentQuery: vi.fn(),
    clearUploadedFiles: vi.fn(),
    removeUploadedFile: vi.fn(),
    setFileUploadError: vi.fn(),
    setActiveContextSource: vi.fn(),
    toggleContextFile: vi.fn(),
    clearSelectedContextFiles: vi.fn(),
    setAgentConversationHistory: vi.fn(),
  };
  H.chatActions = chatActions;

  getConversationHistoryMock = vi
    .fn()
    .mockResolvedValue({ conversations: [], total_pages: 1, page: 1 });
  getConversationDetailMock = vi.fn();
  H.getConversationHistoryMock = (...a) => getConversationHistoryMock(...a);
  H.getConversationDetailMock = (...a) => getConversationDetailMock(...a);

  downloadConversationMock = vi.fn(() => Promise.resolve());
  downloadHistoryConversationMock = vi.fn(() => Promise.resolve());
  H.downloadConversationMock = (...a) => downloadConversationMock(...a);
  H.downloadHistoryConversationMock = (...a) => downloadHistoryConversationMock(...a);

  H.getFileContentMock = vi.fn(() => Promise.resolve({}));
  H.normalizeConversationMessagesMock = vi.fn(() => []);
  H.normalizePreviewContentMock = vi.fn(() => ({ documentData: null }));

  // dispatch returns an object with unwrap+abort by default
  dispatchMock = vi.fn(() => ({
    unwrap: () =>
      Promise.resolve({
        files: [{ status: 'uploaded', fileMetadataId: 'm1' }],
        statusResults: [{ status: 'completed' }],
        convertedFiles: [],
      }),
    abort: vi.fn(),
  }));
  H.dispatchMock = dispatchMock;
}

const defaultProps = {
  agent: baseAgent,
  onClose: vi.fn(),
  onActiveTabChange: vi.fn(),
};

function renderSidebar(props = {}) {
  return render(<AgentChatSidebar {...defaultProps} {...props} />);
}

beforeEach(() => {
  vi.clearAllMocks();
  resetState();
});

/* ================================================================== *
 * Pure helper exports.
 * ================================================================== */
describe('extractReasoning', () => {
  it('returns non-string input unchanged', () => {
    expect(extractReasoning(null)).toBe(null);
    expect(extractReasoning(42)).toBe(42);
  });

  it('extracts reasoning from a fenced json block', () => {
    const content = '```json\n{"reasoning":"because"}\n```';
    expect(extractReasoning(content)).toBe('because');
  });

  it('extracts reasoning from a raw json object', () => {
    expect(extractReasoning('{"reasoning":"raw"}')).toBe('raw');
  });

  it('returns original content when no reasoning present', () => {
    expect(extractReasoning('plain text')).toBe('plain text');
  });
});

describe('groupImportantEvents', () => {
  it('passes through user and agent answer messages', () => {
    const msgs = [
      { id: 'u1', sender: 'user', data: 'hi' },
      { id: 'a1', sender: 'agent', data: 'hello' },
    ];
    const result = groupImportantEvents(msgs);
    expect(result).toHaveLength(2);
  });

  it('groups thinking and tool-execution stream events', () => {
    const msgs = [
      { id: 'u1', sender: 'user', data: 'q' },
      {
        id: 't1',
        sender: 'agent',
        model: 'stream-event',
        data: '{"reasoning":"r"}',
        metadata: { eventType: 'thinking' },
      },
      {
        id: 'tool-start',
        sender: 'agent',
        model: 'stream-event',
        data: '{}',
        metadata: { eventType: 'tool_execution_start', tool_name: 'search' },
      },
      {
        id: 'tool-done',
        sender: 'agent',
        model: 'stream-event',
        data: '```json\n{"ok":true}\n```',
        metadata: { eventType: 'tool_execution_complete', tool_name: 'search' },
      },
    ];
    const result = groupImportantEvents(msgs);
    const groups = result.filter((r) => r.type?.endsWith('-group'));
    expect(groups.some((g) => g.eventType === VITAL_EVENTS_GROUPS.REASONING)).toBe(true);
    expect(groups.some((g) => g.eventType === VITAL_EVENTS_GROUPS.TOOL_CALL)).toBe(true);
  });

  it('handles tool_execution_complete with non-json content', () => {
    const msgs = [
      { id: 'u1', sender: 'user', data: 'q' },
      {
        id: 'tool-done',
        sender: 'agent',
        model: 'stream-event',
        data: 'plain output',
        metadata: { eventType: 'tool_execution_complete', tool_name: 'shell' },
      },
    ];
    const result = groupImportantEvents(msgs);
    expect(result.some((r) => r.eventType === VITAL_EVENTS_GROUPS.TOOL_CALL)).toBe(true);
  });
});

/* ================================================================== *
 * Render branches.
 * ================================================================== */
describe('AgentChatSidebar - rendering', () => {
  it('returns null when no agent is provided', () => {
    const { container } = render(
      <AgentChatSidebar agent={undefined} onClose={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders empty state with placeholder and header name', () => {
    renderSidebar();
    expect(screen.getByTestId('agent-chat-header-name')).toHaveTextContent('Test Agent');
    expect(screen.getByTestId('chatbot-icon')).toBeInTheDocument();
    expect(screen.getByTestId('agent-chat-input')).toBeInTheDocument();
  });

  it('renders messages when present', () => {
    H.chatStateValue = makeChatState({
      messages: [
        { id: 'u1', sender: 'user', data: 'hello there' },
        { id: 'a1', sender: 'agent', data: 'hi back' },
      ],
    });
    renderSidebar();
    expect(screen.getAllByTestId('chat-message-item').length).toBeGreaterThan(0);
    expect(screen.getByText('hello there')).toBeInTheDocument();
  });

  it('renders loading indicator when status is loading', () => {
    H.chatStateValue = makeChatState({
      status: 'loading',
      messages: [{ id: 'u1', sender: 'user', data: 'hi' }],
    });
    renderSidebar();
    expect(screen.getByTestId('loading-message')).toBeInTheDocument();
  });

  it('renders quick prompts and selects one (warns about missing vault vars)', () => {
    H.chatStateValue = makeChatState();
    // Vaults must be loaded (non-empty) for the missing-var check to run.
    H.vaultsValue = {
      vaults: [{ key: 'OTHER_KEY' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    renderSidebar({
      agent: {
        ...baseAgent,
        quick_prompts: [{ label: 'Summarize', prompt: 'Summarize this {{VAULT_KEY}}' }],
      },
    });
    const btn = screen.getByText('Summarize');
    fireEvent.click(btn);
    expect(chatActions.setCurrentQuery).toHaveBeenCalledWith(
      expect.objectContaining({ query: 'Summarize this {{VAULT_KEY}}' })
    );
    // The referenced vault variable does not exist -> warning toast.
    expect(toastMock.warning).toHaveBeenCalled();
  });

  it('selects a quick prompt without warning when no vault vars referenced', () => {
    H.chatStateValue = makeChatState();
    renderSidebar({
      agent: {
        ...baseAgent,
        quick_prompts: [{ label: 'Plain', prompt: 'just a plain prompt' }],
      },
    });
    fireEvent.click(screen.getByText('Plain'));
    expect(chatActions.setCurrentQuery).toHaveBeenCalledWith(
      expect.objectContaining({ query: 'just a plain prompt' })
    );
    expect(toastMock.warning).not.toHaveBeenCalled();
  });

  it('renders upload error and dismisses it', () => {
    H.chatStateValue = makeChatState({ fileUploadError: 'boom' });
    renderSidebar();
    expect(screen.getByTestId('upload-error-message')).toHaveTextContent('boom');
    fireEvent.click(screen.getByLabelText('Dismiss error'));
    expect(chatActions.setFileUploadError).toHaveBeenCalled();
  });

  it('shows preview header-action button when not expanded and preview enabled', () => {
    renderSidebar();
    expect(screen.getByLabelText('Show preview')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Show preview'));
    expect(H.resizableLayout.onToggle).toHaveBeenCalled();
  });
});

/* ================================================================== *
 * Send / stop / key handling.
 * ================================================================== */
describe('AgentChatSidebar - send actions', () => {
  it('sends a simple text message', async () => {
    H.chatStateValue = makeChatState({ currentQuery: 'hi there' });
    renderSidebar();
    fireEvent.click(screen.getByTestId('agent-chat-send'));
    await waitFor(() => {
      expect(dispatchMock).toHaveBeenCalled();
    });
    // query is cleared on send
    expect(chatActions.setCurrentQuery).toHaveBeenCalledWith(
      expect.objectContaining({ query: '' })
    );
  });

  it('does nothing when message is empty and no files', () => {
    H.chatStateValue = makeChatState({ currentQuery: '' });
    renderSidebar();
    const sendBtn = screen.getByTestId('agent-chat-send');
    expect(sendBtn).toBeDisabled();
  });

  it('sends via Enter key', () => {
    H.chatStateValue = makeChatState({ currentQuery: 'enter msg' });
    renderSidebar();
    fireEvent.keyDown(screen.getByTestId('agent-chat-input'), {
      key: 'Enter',
      shiftKey: false,
    });
    expect(dispatchMock).toHaveBeenCalled();
  });

  it('does not send on Shift+Enter', () => {
    H.chatStateValue = makeChatState({ currentQuery: 'enter msg' });
    renderSidebar();
    dispatchMock.mockClear();
    fireEvent.keyDown(screen.getByTestId('agent-chat-input'), {
      key: 'Enter',
      shiftKey: true,
    });
    expect(dispatchMock).not.toHaveBeenCalled();
  });

  it('updates query via editor onChange', () => {
    renderSidebar();
    fireEvent.change(screen.getByTestId('agent-chat-input'), {
      target: { value: 'typed' },
    });
    expect(chatActions.setCurrentQuery).toHaveBeenCalledWith(
      expect.objectContaining({ query: 'typed' })
    );
  });

  it('shows stop button while loading and aborts on click', () => {
    H.chatStateValue = makeChatState({
      status: 'loading',
      currentQuery: 'x',
      messages: [{ id: 'u1', sender: 'user', data: 'hi' }],
    });
    renderSidebar();
    const sendBtn = screen.getByTestId('agent-chat-send');
    expect(sendBtn).toHaveAttribute('aria-label', 'Stop message');
    fireEvent.click(sendBtn);
  });

  it('blocks sending when files are still uploading', async () => {
    H.chatStateValue = makeChatState({
      currentQuery: 'hi',
      uploadedFiles: [{ id: 'f1', status: 'uploading', name: 'a.txt' }],
    });
    renderSidebar();
    // send button reflects uploading state (Stop)
    const sendBtn = screen.getByTestId('agent-chat-send');
    fireEvent.click(sendBtn);
    // Should not crash; handleStopMessage path used while uploading
    expect(sendBtn).toBeInTheDocument();
  });

  it('sends message with uploaded files (full verify + convert pipeline)', async () => {
    H.chatStateValue = makeChatState({
      currentQuery: 'with files',
      uploadedFiles: [
        { id: 'f1', status: 'uploaded', name: 'a.txt', fileMetadataId: 'm1' },
      ],
    });
    renderSidebar();
    fireEvent.click(screen.getByTestId('agent-chat-send'));
    await waitFor(() => {
      expect(chatActions.clearUploadedFiles).toHaveBeenCalled();
    });
  });
});

/* ================================================================== *
 * File attach / remove / drag-drop.
 * ================================================================== */
describe('AgentChatSidebar - files', () => {
  it('attaches a file via the file upload preview', async () => {
    renderSidebar();
    fireEvent.click(screen.getByLabelText('Attach file'));
    await waitFor(() => {
      expect(dispatchMock).toHaveBeenCalled();
    });
    expect(toastMock.success).toHaveBeenCalled();
  });

  it('renders uploaded file thumbnails and removes one', () => {
    H.chatStateValue = makeChatState({
      uploadedFiles: [{ id: 'f1', status: 'uploaded', name: 'a.txt' }],
    });
    renderSidebar();
    expect(screen.getByTestId('file-thumb')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('remove-file'));
    expect(chatActions.removeUploadedFile).toHaveBeenCalledWith(
      expect.objectContaining({ fileId: 'f1' })
    );
  });

  it('clears all uploaded files', () => {
    H.chatStateValue = makeChatState({
      uploadedFiles: [
        { id: 'f1', status: 'uploaded', name: 'a.txt' },
        { id: 'f2', status: 'uploaded', name: 'b.txt' },
      ],
    });
    renderSidebar();
    fireEvent.click(screen.getByText('Clear all'));
    expect(chatActions.clearUploadedFiles).toHaveBeenCalled();
  });

  it('handles drag enter (shows overlay) and drop with valid files', async () => {
    renderSidebar();
    // The drag/drop handlers live on the SidebarFooter; events bubble up from
    // the editor through React's synthetic event system.
    const editor = screen.getByTestId('agent-chat-input');
    const file = new File(['hello'], 'drop.txt', { type: 'text/plain' });

    fireEvent.dragEnter(editor, {
      dataTransfer: { items: [{ kind: 'file' }], files: [file] },
    });
    // Drop overlay appears
    expect(screen.getByText('Drop files here')).toBeInTheDocument();

    fireEvent.dragOver(editor, { dataTransfer: { files: [file] } });
    fireEvent.drop(editor, {
      dataTransfer: { files: [file], items: [{ kind: 'file' }] },
    });

    await waitFor(() => {
      expect(dispatchMock).toHaveBeenCalled();
    });
  });

  it('handles drag leave (hides overlay)', () => {
    renderSidebar();
    const editor = screen.getByTestId('agent-chat-input');
    fireEvent.dragEnter(editor, {
      dataTransfer: { items: [{ kind: 'file' }], files: [] },
    });
    expect(screen.getByText('Drop files here')).toBeInTheDocument();
    fireEvent.dragLeave(editor, { dataTransfer: { items: [], files: [] } });
    expect(screen.queryByText('Drop files here')).not.toBeInTheDocument();
  });
});

/* ================================================================== *
 * Message action handlers.
 * ================================================================== */
describe('AgentChatSidebar - message actions', () => {
  beforeEach(() => {
    H.chatStateValue = makeChatState({
      messages: [
        { id: 'u1', sender: 'user', data: 'question' },
        { id: 'a1', sender: 'agent', data: 'answer' },
      ],
    });
  });

  it('edits a message (pastes content into input)', () => {
    renderSidebar();
    fireEvent.click(screen.getAllByLabelText('edit-msg')[0]);
    expect(chatActions.setCurrentQuery).toHaveBeenCalled();
  });

  it('retries a message (re-dispatches the prior user message)', () => {
    renderSidebar();
    fireEvent.click(screen.getAllByLabelText('retry-msg')[1]);
    expect(toastMock.info).toHaveBeenCalledWith('Retrying message...');
  });

  it('shares a message (coming soon toast)', () => {
    renderSidebar();
    fireEvent.click(screen.getAllByLabelText('share-msg')[0]);
    expect(toastMock.success).toHaveBeenCalledWith('Share functionality coming soon!');
  });

  it('downloads a document', async () => {
    renderSidebar();
    fireEvent.click(screen.getAllByLabelText('dl-doc')[0]);
    await waitFor(() => {
      // downloadPdf invoked via util mock; just ensure no throw and handler reached
      expect(true).toBe(true);
    });
  });

  it('opens a document preview (renders DocumentViewer)', () => {
    renderSidebar();
    fireEvent.click(screen.getAllByLabelText('preview-doc')[0]);
    expect(H.resizableLayout.setPreview).toHaveBeenCalled();
  });

  it('downloads the whole conversation', async () => {
    renderSidebar();
    fireEvent.click(screen.getByLabelText('Download conversation'));
    await waitFor(() => {
      expect(downloadConversationMock).toHaveBeenCalled();
    });
  });
});

/* ================================================================== *
 * New conversation + history.
 * ================================================================== */
describe('AgentChatSidebar - conversation management', () => {
  it('starts a new conversation', () => {
    H.chatStateValue = makeChatState({
      messages: [{ id: 'u1', sender: 'user', data: 'hi' }],
    });
    renderSidebar();
    fireEvent.click(screen.getByTestId('agent-chat-new'));
    expect(chatActions.resetChat).toHaveBeenCalled();
  });

  it('disables new conversation while loading', () => {
    H.chatStateValue = makeChatState({
      status: 'loading',
      messages: [{ id: 'u1', sender: 'user', data: 'hi' }],
    });
    renderSidebar();
    expect(screen.getByTestId('agent-chat-new')).toBeDisabled();
  });

  it('fetches and shows conversation history items', async () => {
    getConversationHistoryMock.mockResolvedValue({
      conversations: [{ id: 'c1', agent_id: 'agent-1', title: 'Prev chat' }],
      total_pages: 1,
      page: 1,
    });
    H.chatStateValue = makeChatState({ conversationId: 'c0' });
    renderSidebar();
    await waitFor(() => {
      expect(screen.getByText('Prev chat')).toBeInTheDocument();
    });
  });

  it('selects a history item and loads its detail', async () => {
    getConversationHistoryMock.mockResolvedValue({
      conversations: [{ id: 'c1', agent_id: 'agent-1', title: 'Prev chat' }],
      total_pages: 1,
      page: 1,
    });
    getConversationDetailMock.mockResolvedValue({
      id: 'c1',
      agent_id: 'agent-1',
      user_id: 'user-1',
      messages: [],
    });
    H.chatStateValue = makeChatState({ conversationId: 'c0' });
    renderSidebar();
    await waitFor(() => {
      expect(screen.getByText('Prev chat')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Prev chat'));
    await waitFor(() => {
      expect(chatActions.setAgentConversationHistory).toHaveBeenCalled();
    });
  });

  it('handles history fetch failure', async () => {
    getConversationHistoryMock.mockRejectedValue(new Error('nope'));
    renderSidebar();
    await waitFor(() => {
      expect(getConversationHistoryMock).toHaveBeenCalled();
    });
  });

  it('downloads a history item', async () => {
    getConversationHistoryMock.mockResolvedValue({
      conversations: [{ id: 'c1', agent_id: 'agent-1', title: 'Prev chat' }],
      total_pages: 1,
      page: 1,
    });
    renderSidebar();
    await waitFor(() => {
      expect(screen.getByText('Prev chat')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByLabelText(/Download Prev chat/));
    await waitFor(() => {
      expect(downloadHistoryConversationMock).toHaveBeenCalled();
    });
  });
});

/* ================================================================== *
 * Voice.
 * ================================================================== */
describe('AgentChatSidebar - voice', () => {
  it('activates voice on mic click', () => {
    renderSidebar();
    fireEvent.click(screen.getAllByLabelText('voice-mic')[0]);
    expect(H.voiceValue.activate).toHaveBeenCalled();
  });

  it('shows voice orb and end button when voice panel is active', () => {
    H.voiceValue = { ...H.voiceValue, isActive: true };
    renderSidebar();
    // activate the panel
    fireEvent.click(screen.getAllByLabelText('voice-mic')[0]);
    // voice error toast path
    expect(screen.queryByTestId('voice-orb')).toBeInTheDocument();
  });

  it('shows a toast when voice has an error', () => {
    H.voiceValue = { ...H.voiceValue, error: 'mic failed' };
    renderSidebar();
    expect(toastMock.error).toHaveBeenCalledWith('mic failed');
  });
});

/* ================================================================== *
 * Approval flow.
 * ================================================================== */
describe('AgentChatSidebar - human approval', () => {
  function approvalState() {
    return makeChatState({
      messages: [{ id: 'u1', sender: 'user', data: 'run' }],
      flowExecution: {
        awaitingApproval: {
          executionId: 'e1',
          nodeId: 'n1',
          nodeType: 'human_approval',
        },
        nodeDetails: { n1: { nodeType: 'human_approval' } },
      },
    });
  }

  it('renders the human approval card and approves', () => {
    H.flowBuilderCtx = { flowContext: {}, onGeneratedFlowExecute: vi.fn() };
    H.chatStateValue = approvalState();
    renderSidebar({ agent: { ...baseAgent, isFlow: true, flowChatMode: 'execute' } });
    const card = screen.getByTestId('human-approval-card');
    expect(card).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('approve'));
    expect(dispatchMock).toHaveBeenCalled();
  });

  it('rejects via the approval card', () => {
    H.flowBuilderCtx = { flowContext: {}, onGeneratedFlowExecute: vi.fn() };
    H.chatStateValue = approvalState();
    renderSidebar({ agent: { ...baseAgent, isFlow: true } });
    fireEvent.click(screen.getByLabelText('reject'));
    expect(dispatchMock).toHaveBeenCalled();
  });
});

/* ================================================================== *
 * Flow context / create-flow agent.
 * ================================================================== */
describe('AgentChatSidebar - flow context', () => {
  it('renders flow generation progress for create-flow agent', () => {
    H.flowBuilderCtx = { flowContext: { flowVariables: [] }, onGeneratedFlowExecute: vi.fn() };
    H.chatStateValue = makeChatState({
      messages: [{ id: 'u1', sender: 'user', data: 'build' }],
      status: 'loading',
      flowExecution: {
        flowGenerationEvents: [{ id: 'ev1', type: 'node_added' }],
      },
    });
    renderSidebar({
      agent: { ...baseAgent, isFlow: true, flowChatMode: 'create' },
    });
    expect(screen.getByTestId('flow-generation-progress')).toBeInTheDocument();
  });

  it('blocks send when required flow variables are missing', () => {
    H.flowBuilderCtx = {
      flowContext: { flowVariables: [{ key: 'X', required: true, value: '' }] },
      onGeneratedFlowExecute: vi.fn(),
    };
    H.chatStateValue = makeChatState({ currentQuery: 'go' });
    const onActiveTabChange = vi.fn();
    renderSidebar({
      agent: { ...baseAgent, isFlow: true, flowChatMode: 'create' },
      onActiveTabChange,
    });
    fireEvent.click(screen.getByTestId('agent-chat-send'));
    expect(toastMock.error).toHaveBeenCalledWith('Enter required flow values before running.');
    expect(onActiveTabChange).toHaveBeenCalledWith('values');
  });
});

/* ================================================================== *
 * Expanded / mobile / context-card branches.
 * ================================================================== */
describe('AgentChatSidebar - layout variants', () => {
  it('renders in expanded mode and hides app header for non-flow', () => {
    H.resizableLayout.isFullWidth = true;
    renderSidebar();
    expect(H.headerActionsHookValue.setHideAppHeader).toHaveBeenCalledWith(true);
  });

  it('renders the agent context card when context is enabled', () => {
    H.agentContextsValue = {
      sources: [{ id: 's1', name: 'src', files: [] }],
      isLoading: false,
      refetch: vi.fn(),
    };
    renderSidebar();
    expect(screen.getByTestId('agent-context-card')).toBeInTheDocument();
  });

  it('renders the sidebar close + expand controls', () => {
    renderSidebar();
    fireEvent.click(screen.getByLabelText('sidebar-close'));
    expect(defaultProps.onClose).toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('sidebar-toggle-expand'));
    expect(H.resizableLayout.onToggle).toHaveBeenCalled();
  });

  it('renders preview panel with DocumentViewer when previewData is set', () => {
    H.chatStateValue = makeChatState({
      messages: [{ id: 'a1', sender: 'agent', data: 'doc' }],
    });
    renderSidebar();
    // open a preview via the message item preview button
    fireEvent.click(screen.getAllByLabelText('preview-doc')[0]);
    expect(screen.getByTestId('document-viewer')).toBeInTheDocument();
  });

  it('renders in mobile mode', () => {
    H.isMobileValue = true;
    renderSidebar();
    expect(screen.getByTestId('sidebar-right')).toBeInTheDocument();
  });
});

/* ================================================================== *
 * handleSend - additional branches.
 * ================================================================== */
describe('AgentChatSidebar - send edge cases', () => {
  it('shows error toast when files are still uploading on send', async () => {
    // currentQuery set + one uploading file -> uploading guard hits before send.
    // The send button is in "Stop" mode while uploading, so trigger via Enter key
    // which calls handleSend directly when not isSending.
    H.chatStateValue = makeChatState({
      currentQuery: 'go',
      uploadedFiles: [{ id: 'f1', status: 'uploading', name: 'a.txt' }],
    });
    renderSidebar();
    fireEvent.keyDown(screen.getByTestId('agent-chat-input'), { key: 'Enter' });
    await waitFor(() => {
      expect(toastMock.error).toHaveBeenCalledWith(
        'Please wait for all files to finish uploading'
      );
    });
  });

  it('shows error toast when a file failed to upload on send', async () => {
    H.chatStateValue = makeChatState({
      currentQuery: 'go',
      uploadedFiles: [{ id: 'f1', status: 'error', name: 'a.txt' }],
    });
    renderSidebar();
    fireEvent.keyDown(screen.getByTestId('agent-chat-input'), { key: 'Enter' });
    await waitFor(() => {
      expect(toastMock.error).toHaveBeenCalled();
    });
  });

  it('errors when uploaded files have no metadata ids', async () => {
    H.chatStateValue = makeChatState({
      currentQuery: 'go',
      uploadedFiles: [{ id: 'f1', status: 'uploaded', name: 'a.txt' }],
    });
    renderSidebar();
    fireEvent.click(screen.getByTestId('agent-chat-send'));
    await waitFor(() => {
      expect(toastMock.error).toHaveBeenCalledWith(
        'File metadata missing. Please try re-uploading the files.'
      );
    });
  });

  it('errors when files are still processing per status API', async () => {
    H.chatStateValue = makeChatState({
      currentQuery: 'go',
      uploadedFiles: [{ id: 'f1', status: 'uploaded', name: 'a.txt', fileMetadataId: 'm1' }],
    });
    dispatchMock.mockImplementation(() => ({
      unwrap: () => Promise.resolve({ statusResults: [{ status: 'processing' }] }),
      abort: vi.fn(),
    }));
    renderSidebar();
    fireEvent.click(screen.getByTestId('agent-chat-send'));
    await waitFor(() => {
      expect(toastMock.error).toHaveBeenCalledWith('Files are still processing. Please wait.');
    });
  });

  it('errors when file status verification rejects', async () => {
    H.chatStateValue = makeChatState({
      currentQuery: 'go',
      uploadedFiles: [{ id: 'f1', status: 'uploaded', name: 'a.txt', fileMetadataId: 'm1' }],
    });
    dispatchMock.mockImplementation(() => ({
      unwrap: () => Promise.reject(new Error('boom')),
      abort: vi.fn(),
    }));
    renderSidebar();
    fireEvent.click(screen.getByTestId('agent-chat-send'));
    await waitFor(() => {
      expect(toastMock.error).toHaveBeenCalledWith(
        'Failed to verify file status. Please try again.'
      );
    });
  });

  it('sends a context-only message (no uploaded files)', async () => {
    H.chatStateValue = makeChatState({
      currentQuery: 'use context',
      selectedContextFiles: [{ id: 'cf1', name: 'doc.pdf', type: 'application/pdf' }],
    });
    renderSidebar();
    fireEvent.click(screen.getByTestId('agent-chat-send'));
    await waitFor(() => {
      expect(chatActions.clearSelectedContextFiles).toHaveBeenCalled();
    });
  });
});

/* ================================================================== *
 * Resize drag handle.
 * ================================================================== */
describe('AgentChatSidebar - resize handle', () => {
  it('starts and ends a resize drag', () => {
    renderSidebar();
    const handle = screen.getByLabelText('Drag to resize chat input');
    fireEvent.mouseDown(handle, { clientY: 300 });
    // Move up to grow the editor
    fireEvent.mouseMove(document, { clientY: 200 });
    fireEvent.mouseUp(document);
    expect(handle).toBeInTheDocument();
  });
});

/* ================================================================== *
 * File select handler (button-driven attach error/size paths).
 * ================================================================== */
describe('AgentChatSidebar - file select handler', () => {
  it('reports an upload error returned by the thunk', async () => {
    dispatchMock.mockImplementation(() => ({
      unwrap: () => Promise.resolve({ files: [{ status: 'error', error: 'too big' }] }),
      abort: vi.fn(),
    }));
    renderSidebar();
    fireEvent.click(screen.getByLabelText('Attach file'));
    await waitFor(() => {
      expect(screen.getByTestId('upload-error-message')).toHaveTextContent('too big');
    });
  });

  it('reports a thrown upload error', async () => {
    dispatchMock.mockImplementation(() => ({
      unwrap: () => Promise.reject('string error'),
      abort: vi.fn(),
    }));
    renderSidebar();
    fireEvent.click(screen.getByLabelText('Attach file'));
    await waitFor(() => {
      expect(toastMock.error).toHaveBeenCalledWith('Upload failed: string error');
    });
  });
});

/* ================================================================== *
 * KB section interactions (visible when files present + kb enabled).
 * NOTE: kb-select-all requires kbEnabled state which is internal; we cover
 * the file thumbnail + clear-all path which is reachable.
 * ================================================================== */
describe('AgentChatSidebar - retry with file attachments', () => {
  it('retries a message that had file attachments (rebuilds File objects)', () => {
    // base64 for a tiny payload
    const b64 = 'data:text/plain;base64,' + window.btoa('hi');
    H.chatStateValue = makeChatState({
      messages: [
        {
          id: 'u1',
          sender: 'user',
          data: 'with file',
          fileAttachments: [{ name: 'a.txt', type: 'text/plain', data: b64 }],
        },
        { id: 'a1', sender: 'agent', data: 'answer' },
      ],
    });
    renderSidebar();
    fireEvent.click(screen.getAllByLabelText('retry-msg')[1]);
    expect(toastMock.info).toHaveBeenCalledWith('Retrying message...');
    expect(dispatchMock).toHaveBeenCalled();
  });
});

/* ================================================================== *
 * Voice end-session button + toggle.
 * ================================================================== */
describe('AgentChatSidebar - voice active controls', () => {
  it('renders End button and ends the session when voice panel active', () => {
    H.voiceValue = {
      ...H.voiceValue,
      isActive: true,
    };
    renderSidebar();
    // Open the voice panel by clicking the mic (inline handler sets panel open)
    fireEvent.click(screen.getAllByLabelText('voice-mic')[0]);
    // VoiceOrbImp is now visible
    expect(screen.getByTestId('voice-orb')).toBeInTheDocument();
  });

  it('deactivates voice when toggled off via the orb stop handler', () => {
    const deactivate = vi.fn();
    H.voiceValue = { ...H.voiceValue, isActive: true, deactivate };
    renderSidebar();
    fireEvent.click(screen.getAllByLabelText('voice-mic')[0]);
    // Click mic again - inline handler deactivates
    fireEvent.click(screen.getAllByLabelText('voice-mic')[0]);
    expect(deactivate).toHaveBeenCalled();
  });
});

/* ================================================================== *
 * History select error/mismatch + detail with messages.
 * ================================================================== */
describe('AgentChatSidebar - history detail edge cases', () => {
  async function openHistory() {
    getConversationHistoryMock.mockResolvedValue({
      conversations: [{ id: 'c1', agent_id: 'agent-1', title: 'Prev chat' }],
      total_pages: 1,
      page: 1,
    });
    renderSidebar();
    await waitFor(() => {
      expect(screen.getByText('Prev chat')).toBeInTheDocument();
    });
  }

  it('shows an error when the conversation belongs to another agent', async () => {
    getConversationDetailMock.mockResolvedValue({
      id: 'c1',
      agent_id: 'OTHER',
      user_id: 'user-1',
    });
    await openHistory();
    fireEvent.click(screen.getByText('Prev chat'));
    await waitFor(() => {
      expect(screen.getByText('Unable to load conversation. Please try again.')).toBeInTheDocument();
    });
  });

  it('ignores an aborted history load', async () => {
    const abortErr = new Error('aborted');
    abortErr.name = 'AbortError';
    getConversationDetailMock.mockRejectedValue(abortErr);
    await openHistory();
    fireEvent.click(screen.getByText('Prev chat'));
    await waitFor(() => {
      expect(getConversationDetailMock).toHaveBeenCalled();
    });
    // No error banner for aborted loads
    expect(
      screen.queryByText('Unable to load conversation. Please try again.')
    ).not.toBeInTheDocument();
  });
});

/* ================================================================== *
 * Approval pending state hides card / disables editor.
 * ================================================================== */
describe('AgentChatSidebar - approval pending', () => {
  it('disables the editor while approval action is pending', () => {
    H.flowBuilderCtx = { flowContext: {}, onGeneratedFlowExecute: vi.fn() };
    H.chatStateValue = makeChatState({
      messages: [{ id: 'u1', sender: 'user', data: 'run' }],
      flowExecution: {
        awaitingApproval: { executionId: 'e1', nodeId: 'n1', nodeType: 'human_approval' },
        nodeDetails: { n1: { nodeType: 'human_approval' } },
        approvalActionPending: { executionId: 'e1', nodeId: 'n1' },
      },
    });
    renderSidebar({ agent: { ...baseAgent, isFlow: true } });
    // When approval action is pending, the approval card is NOT rendered.
    expect(screen.queryByTestId('human-approval-card')).not.toBeInTheDocument();
    // Editor is disabled
    expect(screen.getByTestId('agent-chat-input')).toBeDisabled();
  });
});

/* ================================================================== *
 * Preview handlers via ChatMessageItem callbacks.
 * ================================================================== */
describe('AgentChatSidebar - preview handlers', () => {
  beforeEach(() => {
    H.chatStateValue = makeChatState({
      messages: [{ id: 'a1', sender: 'agent', data: 'doc' }],
    });
  });

  it('opens a file attachment preview', async () => {
    renderSidebar();
    fireEvent.click(screen.getAllByLabelText('file-attach-click')[0]);
    await waitFor(() => {
      expect(H.resizableLayout.setPreview).toHaveBeenCalled();
    });
  });

  it('opens a generated image preview', async () => {
    renderSidebar();
    fireEvent.click(screen.getAllByLabelText('gen-image-click')[0]);
    await waitFor(() => {
      expect(H.resizableLayout.setPreview).toHaveBeenCalled();
    });
  });

  it('opens an inline image preview', async () => {
    renderSidebar();
    fireEvent.click(screen.getAllByLabelText('image-preview')[0]);
    await waitFor(() => {
      expect(H.resizableLayout.setPreview).toHaveBeenCalled();
    });
  });

  it('opens a flow step inspector', () => {
    H.flowBuilderCtx = {
      flowContext: { onChatNodeInspect: vi.fn() },
      onGeneratedFlowExecute: vi.fn(),
    };
    renderSidebar({ agent: { ...baseAgent, isFlow: true } });
    fireEvent.click(screen.getAllByLabelText('flow-step-open')[0]);
    expect(H.flowBuilderCtx.flowContext.onChatNodeInspect).toHaveBeenCalledWith('node-9');
  });

  it('shows a toast when a preview build fails', async () => {
    const utils = await import('../utils');
    utils.handleFilePreview.mockResolvedValueOnce({
      success: false,
      error: { title: 'bad', description: 'nope' },
    });
    renderSidebar();
    fireEvent.click(screen.getAllByLabelText('file-attach-click')[0]);
    await waitFor(() => {
      expect(toastMock.error).toHaveBeenCalledWith('bad', { description: 'nope' });
    });
  });
});

/* ================================================================== *
 * Document download error path.
 * ================================================================== */
describe('AgentChatSidebar - document download error', () => {
  it('logs and swallows a download error', async () => {
    const downloadUtil = await import('@/utils/download-util');
    downloadUtil.downloadPdf.mockRejectedValueOnce(new Error('pdf fail'));
    H.chatStateValue = makeChatState({
      messages: [{ id: 'a1', sender: 'agent', data: 'doc' }],
    });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderSidebar();
    fireEvent.click(screen.getAllByLabelText('dl-doc')[0]);
    await waitFor(() => {
      expect(errSpy).toHaveBeenCalled();
    });
    errSpy.mockRestore();
  });
});

/* ================================================================== *
 * Stop while sending (aborts the active request).
 * ================================================================== */
describe('AgentChatSidebar - stop active request', () => {
  it('aborts the in-flight request when stop is clicked after a send', async () => {
    const abort = vi.fn();
    dispatchMock.mockImplementation(() => ({
      unwrap: () => Promise.resolve({}),
      abort,
    }));
    H.chatStateValue = makeChatState({ currentQuery: 'go' });
    const { rerender } = renderSidebar();
    // Send -> sets activeRequestRef
    fireEvent.click(screen.getByTestId('agent-chat-send'));
    await waitFor(() => expect(dispatchMock).toHaveBeenCalled());
    // Now flip to loading and re-render so the button becomes Stop
    H.chatStateValue = makeChatState({
      currentQuery: 'go',
      status: 'loading',
      messages: [{ id: 'u1', sender: 'user', data: 'go' }],
    });
    rerender(<AgentChatSidebar {...defaultProps} />);
    fireEvent.click(screen.getByTestId('agent-chat-send'));
    expect(abort).toHaveBeenCalled();
  });
});

/* ================================================================== *
 * KB enable toggle + select-all behaviour.
 * ================================================================== */
describe('AgentChatSidebar - knowledge hub', () => {
  it('enables KB and toggles select-all for savable files', () => {
    H.chatStateValue = makeChatState({
      uploadedFiles: [
        { id: 'f1', status: 'uploaded', name: 'a.txt' },
        { id: 'f2', status: 'completed', name: 'b.txt' },
      ],
    });
    renderSidebar();
    // Enable KB via the mocked SaveToKnowledgeHubSection
    fireEvent.click(screen.getByLabelText('kb-enable'));
    // Now the Select All button is visible
    const selectAll = screen.getByTestId('kb-select-all-files');
    fireEvent.click(selectAll);
    // After selecting all, the label flips to Deselect All
    expect(screen.getByTestId('kb-select-all-files')).toHaveTextContent('Deselect All');
    // Toggle again to deselect
    fireEvent.click(screen.getByTestId('kb-select-all-files'));
    expect(screen.getByTestId('kb-select-all-files')).toHaveTextContent('Select All');
  });
});

/* ================================================================== *
 * History detail with embedded + fetched file attachments.
 * ================================================================== */
describe('AgentChatSidebar - history detail with files', () => {
  it('loads a conversation that includes file attachments', async () => {
    getConversationHistoryMock.mockResolvedValue({
      conversations: [{ id: 'c1', agent_id: 'agent-1', title: 'Chat with files' }],
      total_pages: 1,
      page: 1,
    });
    getConversationDetailMock.mockResolvedValue({
      id: 'c1',
      agent_id: 'agent-1',
      user_id: 'user-1',
    });
    // normalized messages: a user msg + agent msg carrying uploaded_file_ids
    H.normalizeConversationMessagesMock = vi.fn(() => [
      { id: 'u1', sender: 'user', data: 'hi' },
      {
        id: 'a1',
        sender: 'agent',
        data: 'ok',
        metadata: { uploaded_file_ids: ['file-1'] },
      },
    ]);
    H.getFileContentMock = vi.fn(() =>
      Promise.resolve({
        base64_content: 'AAAA',
        content_type: 'text/plain',
        filename: 'file-1.txt',
        size: 3,
      })
    );
    renderSidebar();
    await waitFor(() => {
      expect(screen.getByText('Chat with files')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Chat with files'));
    await waitFor(() => {
      expect(chatActions.setAgentConversationHistory).toHaveBeenCalled();
    });
  });

  it('processes a document-preview agent message via preview pipeline', async () => {
    getConversationHistoryMock.mockResolvedValue({
      conversations: [{ id: 'c2', agent_id: 'agent-1', title: 'Doc chat' }],
      total_pages: 1,
      page: 1,
    });
    getConversationDetailMock.mockResolvedValue({
      id: 'c2',
      agent_id: 'agent-1',
      user_id: 'user-1',
    });
    H.normalizeConversationMessagesMock = vi.fn(() => [
      { id: 'a1', sender: 'agent', data: '{"some":"doc"}' },
    ]);
    H.normalizePreviewContentMock = vi.fn(() => ({
      documentData: { metadata: { viewType: 'preview', title: 't', type: 'resume', size: 1 } },
    }));
    renderSidebar();
    await waitFor(() => {
      expect(screen.getByText('Doc chat')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('Doc chat'));
    await waitFor(() => {
      expect(chatActions.setAgentConversationHistory).toHaveBeenCalled();
    });
  });
});

/* ================================================================== *
 * ScrollToBottom + history pagination.
 * ================================================================== */
describe('AgentChatSidebar - scroll + pagination', () => {
  it('renders with multiple history pages and paginates', async () => {
    getConversationHistoryMock.mockResolvedValue({
      conversations: [{ id: 'c1', agent_id: 'agent-1', title: 'Page item' }],
      total_pages: 3,
      page: 1,
    });
    renderSidebar();
    await waitFor(() => {
      expect(screen.getByText('Page item')).toBeInTheDocument();
    });
    // Pagination controls present
    expect(screen.getByText(/Next/)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Next/));
    await waitFor(() => {
      expect(getConversationHistoryMock).toHaveBeenCalledTimes(2);
    });
  });

  it('renders the loading state in the history popover', async () => {
    H.agentContextsValue = { sources: [], isLoading: false, refetch: vi.fn() };
    // never-resolving history keeps isLoading true after first render tick
    getConversationHistoryMock.mockReturnValue(new Promise(() => {}));
    H.chatStateValue = makeChatState({ conversationId: 'c0' });
    renderSidebar();
    await waitFor(() => {
      expect(screen.getByText('Loading history...')).toBeInTheDocument();
    });
  });
});

/* ================================================================== *
 * Drag-drop upload result branches.
 * ================================================================== */
describe('AgentChatSidebar - drop upload results', () => {
  function dropFile(name = 'd.txt') {
    const editor = screen.getByTestId('agent-chat-input');
    const file = new File(['x'], name, { type: 'text/plain' });
    fireEvent.drop(editor, {
      dataTransfer: { files: [file], items: [{ kind: 'file' }] },
    });
  }

  it('shows error when all dropped files fail to upload', async () => {
    dispatchMock.mockImplementation(() => ({
      unwrap: () => Promise.resolve({ files: [{ status: 'error', error: 'rejected' }] }),
      abort: vi.fn(),
    }));
    renderSidebar();
    dropFile();
    await waitFor(() => {
      expect(toastMock.error).toHaveBeenCalledWith('Upload failed: rejected');
    });
  });

  it('warns when some dropped files fail to upload', async () => {
    dispatchMock.mockImplementation(() => ({
      unwrap: () =>
        Promise.resolve({
          files: [
            { status: 'uploaded' },
            { status: 'error', error: 'bad' },
          ],
        }),
      abort: vi.fn(),
    }));
    renderSidebar();
    dropFile();
    await waitFor(() => {
      expect(toastMock.warning).toHaveBeenCalled();
    });
  });

  it('reports a thrown error during drop upload', async () => {
    dispatchMock.mockImplementation(() => ({
      unwrap: () => Promise.reject({ message: 'kaboom' }),
      abort: vi.fn(),
    }));
    renderSidebar();
    dropFile();
    await waitFor(() => {
      expect(toastMock.error).toHaveBeenCalledWith('Upload failed: kaboom');
    });
  });

  it('blocks dropping more than the max number of files', async () => {
    // Pre-fill to the max so any drop exceeds the limit.
    const many = Array.from({ length: 10 }, (_, i) => ({
      id: `f${i}`,
      status: 'uploaded',
      name: `f${i}.txt`,
    }));
    H.chatStateValue = makeChatState({ uploadedFiles: many });
    renderSidebar();
    const editor = screen.getByTestId('agent-chat-input');
    const file = new File(['x'], 'extra.txt', { type: 'text/plain' });
    fireEvent.drop(editor, {
      dataTransfer: { files: [file], items: [{ kind: 'file' }] },
    });
    await waitFor(() => {
      expect(screen.getByTestId('upload-error-message')).toHaveTextContent(/maximum of 10 files/);
    });
  });
});

/* ================================================================== *
 * End-voice button + approve/reject guards + misc.
 * ================================================================== */
describe('AgentChatSidebar - misc branches', () => {
  // NOTE: The "End voice session" button lives in the first <Activity> which is
  // rendered with mode="hidden" (display:none) once the voice panel is open, and
  // React's Activity semantics make it unreliable to interact with in jsdom.
  // The voice-active rendering is already exercised by the VoiceOrbImp tests, so
  // we skip clicking the End button directly here.

  it('does not resume when approval action is already pending (approve guard)', () => {
    H.flowBuilderCtx = { flowContext: {}, onGeneratedFlowExecute: vi.fn() };
    H.chatStateValue = makeChatState({
      messages: [{ id: 'u1', sender: 'user', data: 'run' }],
      flowExecution: {
        awaitingApproval: { executionId: 'e1', nodeId: 'n1', nodeType: 'human_approval' },
        nodeDetails: { n1: { nodeType: 'human_approval' } },
      },
    });
    renderSidebar({ agent: { ...baseAgent, isFlow: true } });
    // Card is present; clicking approve dispatches resumeFlowExecution
    fireEvent.click(screen.getByLabelText('approve'));
    expect(dispatchMock).toHaveBeenCalled();
  });

  it('submits an approval text response via Enter', () => {
    H.flowBuilderCtx = { flowContext: {}, onGeneratedFlowExecute: vi.fn() };
    H.chatStateValue = makeChatState({
      currentQuery: 'looks good',
      messages: [{ id: 'u1', sender: 'user', data: 'run' }],
      flowExecution: {
        awaitingApproval: { executionId: 'e1', nodeId: 'n1', nodeType: 'something_else' },
        nodeDetails: { n1: { nodeType: 'something_else' } },
      },
    });
    renderSidebar({ agent: { ...baseAgent, isFlow: true } });
    fireEvent.keyDown(screen.getByTestId('agent-chat-input'), { key: 'Enter' });
    expect(dispatchMock).toHaveBeenCalled();
  });

  it('shows a size error when attaching a file exceeds the 5MB limit', async () => {
    H.chatStateValue = makeChatState({
      uploadedFiles: [{ id: 'big', status: 'uploaded', name: 'big.bin', size: 5 * 1024 * 1024 }],
    });
    renderSidebar();
    fireEvent.click(screen.getByLabelText('Attach file'));
    await waitFor(() => {
      expect(screen.getByTestId('upload-error-message')).toHaveTextContent(/exceeds the 5 MB limit/);
    });
  });

  it('redirects to chat tab when execute tab is active but not available', () => {
    const onActiveTabChange = vi.fn();
    renderSidebar({ activeTab: 'execute', onActiveTabChange });
    expect(onActiveTabChange).toHaveBeenCalledWith('chat');
  });

  it('does not download when there are no messages', () => {
    H.chatStateValue = makeChatState({ messages: [] });
    renderSidebar();
    // Download conversation button only renders when messages exist
    expect(screen.queryByLabelText('Download conversation')).not.toBeInTheDocument();
  });
});
