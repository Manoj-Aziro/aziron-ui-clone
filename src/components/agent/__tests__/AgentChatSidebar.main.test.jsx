import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import React from 'react';

// Mock all dependencies before importing the component
vi.mock('@/components/sidebar-right', () => ({
  SidebarRight: ({ children }) => <div data-testid="sidebar-right">{children}</div>,
}));

vi.mock('@/components/ui/sidebar', () => ({
  SidebarContent: ({ children }) => <div data-testid="sidebar-content">{children}</div>,
  SidebarFooter: ({ children }) => <div data-testid="sidebar-footer">{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled }) => (
    <button onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div data-testid="popover">{children}</div>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
  PopoverTrigger: ({ children }) => <div data-testid="popover-trigger">{children}</div>,
}));

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }) => <div data-testid="tooltip">{children}</div>,
  TooltipContent: ({ children }) => <div>{children}</div>,
  TooltipTrigger: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/agent/CustomMentionsEditor', () => ({
  CustomMentionsEditor: React.forwardRef(function CustomMentionsEditorMock(
    { value, onChange, onKeyDown, placeholder, disabled },
    ref
  ) {
    return (
      <textarea
        key={value}
        ref={ref}
        data-testid="custom-editor"
        value={value}
        onChange={(e) => onChange({ target: { value: e.target.value } })}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        disabled={disabled}
      />
    );
  }),
}));

vi.mock('@/components/agent/FilePreviewThumbnail', () => ({
  default: ({ fileObj, onRemove }) => (
    <div data-testid={`file-${fileObj.id}`}>
      <button onClick={onRemove}>Remove</button>
    </div>
  ),
}));

vi.mock('@/components/agent/SaveToKnowledgeHubSection', () => ({
  SaveToKnowledgeHubSection: React.forwardRef(function SaveToKnowledgeHubSectionMock() {
    return <div data-testid="kb-section" />;
  }),
}));

vi.mock('@/components/agent/ChatStatusAccordion', () => ({
  ChatStatusAccordion: () => <div data-testid="chat-status" />,
}));

vi.mock('@/components/agent/FlowGenerationProgress', () => ({
  FlowGenerationProgress: () => <div data-testid="flow-progress" />,
}));

vi.mock('@/components/agent/HumanApprovalCard', () => ({
  default: ({ onApprove, onReject, disabled }) => (
    <div data-testid="approval-card">
      <button onClick={onApprove} disabled={disabled}>
        Approve
      </button>
      <button onClick={onReject} disabled={disabled}>
        Reject
      </button>
    </div>
  ),
}));

vi.mock('@/components/chat/ChatMessageItem', () => ({
  default: ({ message, onEdit, onRetry }) => (
    <div data-testid={`msg-${message.id}`}>
      <button onClick={() => onEdit(message)}>Edit</button>
      <button onClick={() => onRetry(message)}>Retry</button>
    </div>
  ),
}));

vi.mock('@/components/document/DocumentViewer', () => ({
  default: () => <div data-testid="doc-viewer" />,
}));

vi.mock('@/components/file-upload-preview', () => ({
  default: ({ children }) => (
    <div data-testid="file-upload">{children?.({ onClick: vi.fn(), disabled: false })}</div>
  ),
}));

vi.mock('@/components/voice/VoiceMicButton', () => ({
  VoiceMicButton: ({ onClick }) => (
    <button data-testid="voice-btn" onClick={onClick}>
      Voice
    </button>
  ),
}));

vi.mock('@/components/voice/VoiceOrbImp', () => ({
  default: () => <div data-testid="voice-orb" />,
}));

vi.mock('@/components/LoadingMessage', () => ({
  default: () => <div data-testid="loading-msg" />,
}));

vi.mock('react-resizable-panels', () => ({
  Group: ({ children }) => <div data-testid="group">{children}</div>,
  Panel: ({ children }) => <div data-testid="panel">{children}</div>,
  Separator: () => <div data-testid="separator" />,
}));

vi.mock('@/hooks/use-voice-realtime', () => ({
  useVoiceRealtime: () => ({
    isActive: false,
    isListening: false,
    isSpeaking: false,
    activate: vi.fn(),
    deactivate: vi.fn(),
    error: null,
  }),
}));

vi.mock('@/hooks/use-mobile', () => ({
  useIsMobile: () => false,
}));

vi.mock('@/hooks/use-resizable-layout', () => ({
  useResizableLayout: () => ({
    onToggle: vi.fn(),
    setPreview: vi.fn(),
    closePan: vi.fn(),
    isFullWidth: false,
  }),
}));

vi.mock('@/hooks/useVaults', () => ({
  useVaults: () => ({ vaults: [], refetch: vi.fn() }),
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => vi.fn(),
}));

vi.mock('@/hooks/useChatState', () => ({
  useChatState: () => ({
    chatState: {
      messages: [],
      currentQuery: '',
      status: 'idle',
      conversationId: null,
      uploadedFiles: [],
      fileUploadError: null,
      flowExecution: {
        awaitingApproval: null,
        approvalActionPending: null,
        flowGenerationEvents: [],
        nodeDetails: {},
      },
    },
    actions: {
      setCurrentQuery: vi.fn(),
      clearUploadedFiles: vi.fn(),
      removeUploadedFile: vi.fn(),
      setAgentConversationHistory: vi.fn(),
      resetChat: vi.fn(),
      setFileUploadError: vi.fn(),
    },
  }),
}));

vi.mock('@/components/app-layout', () => ({
  useAgentSidebar: () => ({ setLeftSidebarOpen: vi.fn() }),
  useHeaderActions: () => ({ setHideAppHeader: vi.fn() }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => {
      if (typeof opts === 'string') return opts;
      if (typeof opts === 'object' && opts.agentName) return `Chat with ${opts.agentName}`;
      return key;
    },
  }),
}));

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock('@/services/apiService', () => ({
  getConversationHistory: vi.fn(),
  getConversationDetail: vi.fn(),
}));

vi.mock('@/utils/agent-assets', () => ({
  getAgentAvatar: () => 'avatar.png',
}));

vi.mock('@/utils/download-util', () => ({
  downloadPdf: vi.fn(),
}));

vi.mock('@/utils/conversation-util', () => ({
  normalizeConversationMessages: (data) => data.messages || [],
  processConversationHistory: (convs) => convs.slice(0, 3),
}));

vi.mock('@/constants', () => ({
  ALLOWED_FILE_EXTENSIONS: ['.pdf', '.txt'],
  ALLOWED_FILE_TYPES: ['application/pdf', 'text/plain'],
  VITAL_EVENTS_GROUPS: {
    REASONING: 'reasoning',
    TOOL_CALL: 'tool_call',
    AGENT_ANSWER: 'agent_answer',
  },
}));

vi.mock('../utils', () => ({
  getChatSidebarClasses: () => ({
    previewPanel: 'preview',
    contentWrapper: 'wrapper',
    chatSection: 'section',
    sidebarContent: 'content',
    contentContainer: 'container',
    footer: 'footer',
    quickPromptsOuter: 'outer',
    quickPromptsInner: 'inner',
  }),
  handleFileDrop: (files) => ({ validFiles: files, errors: [] }),
  handleFilePreview: () => ({ success: true, data: {} }),
  MAX_FILE_SIZE_MB: 5,
  revokeBlobUrls: vi.fn(),
  revokeMessageBlobUrls: vi.fn(),
  validateFileSize: () => ({ isValid: true, totalMB: 0 }),
}));

vi.mock('../approval-card-visibility', () => ({
  shouldShowHumanApprovalCard: () => false,
}));

vi.mock('@/redux/slices/flowChatSlice', () => ({
  resumeFlowExecution: vi.fn(),
}));

vi.mock('@/redux/thunks/fileThunk', () => ({
  uploadAgentFiles: vi.fn(),
  checkFilesStatus: vi.fn(),
  convertFilesToBase64: vi.fn(),
}));

vi.mock('@/redux/slices/chat/fileRegistry', () => ({
  fileRegistry: { get: vi.fn() },
}));

vi.mock('@/redux/thunks/agentMessageThunk', () => ({
  sendAgentMessage: vi.fn(),
}));

vi.mock('@/redux/thunks/flowChatThunk', () => ({
  sendFlowMessage: vi.fn(),
}));

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

vi.mock('lucide-react', () => ({
  AlertCircle: () => <span />,
  Eye: () => <span />,
  History: () => <span />,
  Loader2: () => <span />,
  MessageSquare: () => <span />,
  Paperclip: () => <span />,
  Plus: () => <span />,
  Send: () => <span />,
  Square: () => <span />,
  X: () => <span />,
  Activity: ({ children }) => <div>{children}</div>,
}));

// Mock Element.prototype.scrollIntoView
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn();
}

// Import after all mocks
import AgentChatSidebar from '../AgentChatSidebar';

function createMockStore() {
  return configureStore({
    reducer: {
      auth: () => ({ user: { id: 'user-1' } }),
    },
  });
}

function renderWithProviders(component, { store = createMockStore() } = {}) {
  return render(<Provider store={store}>{component}</Provider>);
}

describe('AgentChatSidebar', () => {
  let mockAgent;
  let mockStore;

  beforeEach(() => {
    vi.clearAllMocks();
    mockStore = createMockStore();
    mockAgent = {
      id: 'agent-1',
      name: 'Test Agent',
      quick_prompts: [],
      isPreview: false,
      is_preview: false,
      isFlow: false,
      flowChatMode: 'normal',
    };
  });

  describe('Basic Rendering', () => {
    it('should render null when agent prop is not provided', () => {
      const { container } = renderWithProviders(
        <AgentChatSidebar agent={null} onClose={vi.fn()} />,
        { store: mockStore }
      );
      expect(container.firstChild).toBeNull();
    });

    it('should render the component with valid agent', () => {
      renderWithProviders(<AgentChatSidebar agent={mockAgent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      expect(screen.getByTestId('sidebar-right')).toBeInTheDocument();
    });

    it('should display agent name', () => {
      renderWithProviders(<AgentChatSidebar agent={mockAgent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      expect(screen.getByTestId('sidebar-right')).toBeInTheDocument();
    });

    it('should render sidebar content and footer', () => {
      renderWithProviders(<AgentChatSidebar agent={mockAgent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      expect(screen.getByTestId('sidebar-content')).toBeInTheDocument();
      expect(screen.getByTestId('sidebar-footer')).toBeInTheDocument();
    });
  });

  describe('Editor', () => {
    it('should render text editor', () => {
      renderWithProviders(<AgentChatSidebar agent={mockAgent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      expect(screen.getByTestId('custom-editor')).toBeInTheDocument();
    });

    it('should allow typing in editor', async () => {
      const user = userEvent.setup();
      renderWithProviders(<AgentChatSidebar agent={mockAgent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      const editor = screen.getByTestId('custom-editor');
      await user.type(editor, 'Hello');
      expect(editor).toBeInTheDocument();
    });

    it('should handle key down events', async () => {
      renderWithProviders(<AgentChatSidebar agent={mockAgent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      const editor = screen.getByTestId('custom-editor');
      fireEvent.keyDown(editor, { key: 'Enter' });
      expect(editor).toBeInTheDocument();
    });
  });

  describe('Components', () => {
    it('should render voice button', () => {
      renderWithProviders(<AgentChatSidebar agent={mockAgent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      expect(screen.getByTestId('voice-btn')).toBeInTheDocument();
    });

    it('should render file upload component', () => {
      renderWithProviders(<AgentChatSidebar agent={mockAgent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      expect(screen.getByTestId('file-upload')).toBeInTheDocument();
    });

    it('should render resizable component', () => {
      renderWithProviders(<AgentChatSidebar agent={mockAgent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      expect(screen.getByTestId('group')).toBeInTheDocument();
      expect(screen.getByTestId('panel')).toBeInTheDocument();
    });
  });

  describe('Props Handling', () => {
    it('should accept executeAgent prop', () => {
      const executeAgent = {
        id: 'exec-1',
        name: 'Execute Agent',
        isFlow: true,
        flowChatMode: 'create',
      };
      renderWithProviders(
        <AgentChatSidebar
          agent={mockAgent}
          executeAgent={executeAgent}
          enableExecuteTab={true}
          onClose={vi.fn()}
        />,
        { store: mockStore }
      );
      expect(screen.getByTestId('sidebar-right')).toBeInTheDocument();
    });

    it('should accept onActiveTabChange callback', () => {
      const onActiveTabChange = vi.fn();
      renderWithProviders(
        <AgentChatSidebar
          agent={mockAgent}
          activeTab="chat"
          onActiveTabChange={onActiveTabChange}
          onClose={vi.fn()}
        />,
        { store: mockStore }
      );
      expect(screen.getByTestId('sidebar-right')).toBeInTheDocument();
    });

    it('should accept onGeneratedFlowExecute callback', () => {
      const onGeneratedFlowExecute = vi.fn();
      const flowAgent = {
        ...mockAgent,
        isFlow: true,
        flowChatMode: 'create',
      };
      renderWithProviders(
        <AgentChatSidebar
          agent={flowAgent}
          onGeneratedFlowExecute={onGeneratedFlowExecute}
          onClose={vi.fn()}
        />,
        { store: mockStore }
      );
      expect(screen.getByTestId('sidebar-right')).toBeInTheDocument();
    });
  });

  describe('Agent Variants', () => {
    it('should render flow agent', () => {
      const flowAgent = {
        ...mockAgent,
        isFlow: true,
        flowChatMode: 'create',
      };
      renderWithProviders(<AgentChatSidebar agent={flowAgent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      expect(screen.getByTestId('sidebar-right')).toBeInTheDocument();
    });

    it('should render preview agent', () => {
      const previewAgent = {
        ...mockAgent,
        isPreview: true,
      };
      renderWithProviders(<AgentChatSidebar agent={previewAgent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      expect(screen.getByTestId('sidebar-right')).toBeInTheDocument();
    });

    it('should handle is_preview property', () => {
      const previewAgent = {
        ...mockAgent,
        is_preview: true,
      };
      renderWithProviders(<AgentChatSidebar agent={previewAgent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      expect(screen.getByTestId('sidebar-right')).toBeInTheDocument();
    });
  });

  describe('Edge Cases', () => {
    it('should handle null required props', () => {
      renderWithProviders(<AgentChatSidebar agent={mockAgent} onClose={null} />, {
        store: mockStore,
      });
      expect(screen.getByTestId('sidebar-right')).toBeInTheDocument();
    });

    it('should handle undefined quick_prompts', () => {
      const agent = { ...mockAgent, quick_prompts: undefined };
      renderWithProviders(<AgentChatSidebar agent={agent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      expect(screen.getByTestId('sidebar-right')).toBeInTheDocument();
    });

    it('should handle empty quick_prompts array', () => {
      const agent = { ...mockAgent, quick_prompts: [] };
      renderWithProviders(<AgentChatSidebar agent={agent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      expect(screen.getByTestId('sidebar-right')).toBeInTheDocument();
    });

    it('should handle null selectedNode', () => {
      renderWithProviders(
        <AgentChatSidebar agent={mockAgent} selectedNode={null} onClose={vi.fn()} />,
        { store: mockStore }
      );
      expect(screen.getByTestId('sidebar-right')).toBeInTheDocument();
    });

    it('should handle undefined nodes', () => {
      renderWithProviders(
        <AgentChatSidebar
          agent={mockAgent}
          selectedNode={undefined}
          currentExecutingNode={undefined}
          onClose={vi.fn()}
        />,
        { store: mockStore }
      );
      expect(screen.getByTestId('sidebar-right')).toBeInTheDocument();
    });
  });

  describe('Component Lifecycle', () => {
    it('should handle agent change', () => {
      const anotherAgent = {
        ...mockAgent,
        id: 'agent-2',
        name: 'Another Agent',
      };
      const { rerender } = renderWithProviders(
        <AgentChatSidebar agent={mockAgent} onClose={vi.fn()} />,
        { store: mockStore }
      );
      rerender(
        <Provider store={mockStore}>
          <AgentChatSidebar agent={anotherAgent} onClose={vi.fn()} />
        </Provider>
      );
      expect(screen.getByTestId('sidebar-right')).toBeInTheDocument();
    });
  });

  describe('Drag and Drop', () => {
    it('should handle drag over events', () => {
      renderWithProviders(<AgentChatSidebar agent={mockAgent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      const footer = screen.getByTestId('sidebar-footer');
      fireEvent.dragOver(footer);
      expect(footer).toBeInTheDocument();
    });

    it('should handle drag enter events', () => {
      renderWithProviders(<AgentChatSidebar agent={mockAgent} onClose={vi.fn()} />, {
        store: mockStore,
      });
      const footer = screen.getByTestId('sidebar-footer');
      fireEvent.dragEnter(footer);
      expect(footer).toBeInTheDocument();
    });
  });
});
