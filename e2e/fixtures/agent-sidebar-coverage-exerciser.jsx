/* global ClipboardEvent, Element, Event, File, FormData, HTMLAnchorElement, HTMLCanvasElement, HTMLMediaElement, IntersectionObserver, KeyboardEvent, MouseEvent, ResizeObserver, document, localStorage, navigator, sessionStorage, window */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { $createParagraphNode, $createTextNode, $getRoot } from 'lexical';

import rootReducer from '/src/redux/reducer.js';
import { setApiClientStore } from '/src/lib/apiClient.js';
import { SidebarProvider } from '/src/components/ui/sidebar.jsx';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';
import { FlowBuilderContext } from '/src/components/flow-builder/FlowBuilderContext.js';
import { ResizableLayoutContext } from '/src/hooks/use-resizable-layout.js';
import StickToBottom from '/src/components/stick-to-bottom.jsx';
import { VITAL_EVENTS_GROUPS } from '/src/constants.js';
import AgentChatSidebar from '/src/components/agent/AgentChatSidebar.jsx';
import { extractReasoning, groupImportantEvents } from '/src/components/agent/utils-sec.js';
import { CustomMentionsEditor } from '/src/components/agent/CustomMentionsEditor.jsx';
import { ChatStatusAccordion } from '/src/components/agent/ChatStatusAccordion.jsx';
import { SaveToKnowledgeHubSection } from '/src/components/agent/SaveToKnowledgeHubSection.jsx';
import { fileRegistry } from '/src/redux/slices/chat/fileRegistry.js';

const TARGET_MODULES = [
  'src/components/agent/AgentChatSidebar.jsx',
  'src/components/agent/CustomMentionsEditor.jsx',
  'src/components/agent/ChatStatusAccordion.jsx',
  'src/components/agent/SaveToKnowledgeHubSection.jsx',
];

const now = '2026-06-19T09:00:00.000Z';
const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const noop = () => {};
const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));

const readyFile = new File(['sidebar ready file'], 'sidebar-upload.txt', {
  type: 'text/plain',
});
const secondReadyFile = new File(['second sidebar file'], 'sidebar-second.txt', {
  type: 'text/plain',
});

const quickAgent = {
  id: 'sidebar-quick-agent',
  name: 'Sidebar Quick Agent',
  provider: 'openai',
  model: 'coverage-model',
  status: 'active',
  is_owned_by_me: true,
  can_save_kb: true,
  isPreview: true,
  quick_prompts: [
    { label: 'Missing prompt', prompt: '/MISSING_ONLY' },
    { label: 'Mixed prompt', prompt: '/ACCOUNT_ID and /MISSING_PART' },
  ],
  database_ids: ['db-coverage', 'db-secondary'],
  vectordb_collections: ['col-coverage'],
};

const historyAgent = {
  ...quickAgent,
  id: 'sidebar-history-agent',
  name: 'Sidebar History Agent',
  quick_prompts: [],
  database_ids: ['db-coverage'],
};

const uploadingAgent = {
  ...quickAgent,
  id: 'sidebar-uploading-agent',
  name: 'Sidebar Uploading Agent',
  quick_prompts: [],
};

const errorAgent = {
  ...quickAgent,
  id: 'sidebar-error-agent',
  name: 'Sidebar Error Agent',
  quick_prompts: [],
};

const flowAgent = {
  ...quickAgent,
  id: 'sidebar-flow-agent',
  name: 'Sidebar Flow Agent',
  isFlow: true,
  flowChatMode: 'create',
  quick_prompts: [],
};

const executeAgent = {
  ...flowAgent,
  id: 'sidebar-flow-execute-agent',
  name: 'Sidebar Flow Execute Agent',
  flowChatMode: 'execute',
};

const approvalAgent = {
  ...flowAgent,
  id: 'sidebar-approval-agent',
  name: 'Sidebar Approval Agent',
  flowChatMode: 'execute',
};

const sampleNode = {
  id: 'node-approval',
  type: 'human_approval',
  position: { x: 0, y: 0 },
  data: { label: 'Approval Node', nodeType: 'human_approval' },
};

const sampleFlow = {
  id: 'flow-sidebar',
  name: 'Sidebar Coverage Flow',
  nodes: [sampleNode],
  edges: [],
};

const contextFile = {
  id: 'ctx-upload-pdf',
  name: 'Sidebar Context.pdf',
  type: 'application/pdf',
  extension: 'pdf',
  sourceId: 'uploaded',
};

const streamMessages = [
  {
    id: 'msg-user-sidebar',
    sender: 'user',
    role: 'user',
    data: 'Run sidebar coverage',
    content: 'Run sidebar coverage',
    fileAttachments: [
      {
        name: 'sidebar-upload.txt',
        type: 'text/plain',
        size: readyFile.size,
        fileMetadataId: 'file-meta-ready',
        uploadStatus: 'completed',
        uploadProgress: 100,
        data: 'data:text/plain;base64,c2lkZWJhcg==',
      },
    ],
  },
  {
    id: 'msg-thinking-sidebar',
    sender: 'agent',
    model: 'stream-event',
    data: '```json\n{"reasoning":"Sidebar grouped reasoning"}\n```',
    metadata: { eventType: 'thinking', timestamp: now },
  },
  {
    id: 'msg-tool-start-sidebar',
    sender: 'agent',
    model: 'stream-event',
    data: '{"tool_name":"sidebar_lookup"}',
    metadata: { eventType: 'tool_execution_start', tool_name: 'sidebar_lookup', timestamp: now },
  },
  {
    id: 'msg-tool-done-sidebar',
    sender: 'agent',
    model: 'stream-event',
    data: 'not-json tool output',
    metadata: { eventType: 'tool_execution_complete', tool_name: 'sidebar_lookup', timestamp: now },
  },
  {
    id: 'msg-agent-sidebar',
    sender: 'agent',
    role: 'assistant',
    model: 'coverage-model',
    data: 'Sidebar answer',
    content: 'Sidebar answer',
  },
];

class CoverageBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch() {}

  render() {
    if (this.state.error) {
      return (
        <div data-agent-sidebar-coverage-error>
          {String(this.state.error?.message || this.state.error)}
        </div>
      );
    }
    return this.props.children;
  }
}

function uploadedReadyFileEntry(file, id, fileMetadataId, fileRefId) {
  return {
    id,
    name: file.name,
    size: file.size,
    type: file.type,
    status: 'completed',
    progress: 100,
    fileMetadataId,
    fileRefId,
  };
}

function createSidebarStore() {
  const readyRefId = fileRegistry.register(readyFile, 'sidebar-ready-ref');
  const secondRefId = fileRegistry.register(secondReadyFile, 'sidebar-second-ready-ref');

  return configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        token: 'e2e-agent-sidebar-token',
        refreshToken: 'e2e-agent-sidebar-refresh',
        expiresAt: futureExpiry,
        status: 'idle',
        loading: false,
        error: null,
        user: {
          id: 'coverage-user',
          user_id: 'coverage-user',
          email: 'coverage@example.com',
          name: 'Coverage User',
          role: 'admin',
          super_user: true,
        },
      },
      agentChat: {
        chats: {
          [quickAgent.id]: {
            messages: [],
            currentQuery: '',
            conversationId: null,
            status: 'idle',
            uploadedFiles: [],
            activeContextSourceId: null,
            selectedContextFiles: [],
            fileUploadError: null,
          },
          [historyAgent.id]: {
            messages: streamMessages,
            currentQuery: 'Send with /ACCOUNT_ID and saved files',
            conversationId: 'conversation-ready',
            status: 'idle',
            uploadedFiles: [
              uploadedReadyFileEntry(readyFile, 'uploaded-ready', 'file-meta-ready', readyRefId),
              uploadedReadyFileEntry(
                secondReadyFile,
                'uploaded-second',
                'file-meta-second',
                secondRefId
              ),
            ],
            activeContextSourceId: 'uploaded',
            selectedContextFiles: [contextFile],
            fileUploadError: 'Dismissable upload warning',
          },
          [uploadingAgent.id]: {
            messages: [],
            currentQuery: 'Stop uploading state',
            conversationId: null,
            status: 'idle',
            uploadedFiles: [
              {
                id: 'uploading-file',
                name: 'uploading.txt',
                size: 12,
                type: 'text/plain',
                status: 'uploading',
                progress: 45,
                fileMetadataId: 'file-meta-uploading',
              },
            ],
            activeContextSourceId: null,
            selectedContextFiles: [],
            fileUploadError: null,
          },
          [errorAgent.id]: {
            messages: [],
            currentQuery: 'Try file error send',
            conversationId: null,
            status: 'idle',
            uploadedFiles: [
              {
                id: 'error-file',
                name: 'bad.txt',
                size: 12,
                type: 'text/plain',
                status: 'error',
                progress: 100,
                fileMetadataId: 'file-meta-error',
                error: 'Parse failed',
              },
            ],
            activeContextSourceId: null,
            selectedContextFiles: [],
            fileUploadError: null,
          },
        },
      },
      flowChat: {
        chats: {
          [flowAgent.id]: {
            messages: [],
            currentQuery: 'Create a flow with missing variables',
            conversationId: null,
            status: 'idle',
            uploadedFiles: [],
            flowExecution: {
              executionId: null,
              flowStatus: 'idle',
              awaitingApproval: null,
              nodeDetails: {},
              flowGenerationEvents: [],
            },
          },
          [executeAgent.id]: {
            messages: [],
            currentQuery: '',
            conversationId: null,
            status: 'idle',
            uploadedFiles: [],
          },
          [approvalAgent.id]: {
            messages: [
              {
                id: 'approval-user',
                sender: 'user',
                data: 'Approval needed',
                model: null,
              },
            ],
            currentQuery: 'Manual approval response',
            conversationId: 'flow-conversation-ready',
            status: 'idle',
            uploadedFiles: [],
            flowExecution: {
              executionId: 'exec-approval',
              flowStatus: 'running',
              awaitingApproval: {
                executionId: 'exec-approval',
                nodeId: 'node-approval',
                nodeType: 'human_approval',
                capturedAt: now,
              },
              nodeDetails: {
                'node-approval': { nodeType: 'human_approval', name: 'Approval Node' },
              },
              flowGenerationEvents: [],
              approvalActionPending: null,
            },
          },
        },
      },
      flowBuilder: {
        activeFlowId: sampleFlow.id,
        selectedNode: sampleNode,
        pageMode: 'edit',
        isFlowHydrationLoading: false,
        hasUnsavedChanges: false,
        flowMetadata: { name: sampleFlow.name, description: 'Coverage flow' },
      },
      createAgent: { toolsCat: {} },
      kHub: {
        tableData: [],
        resourcesData: [],
        selectedHubs: ['db-coverage'],
        cloudConnections: [],
        cloudFiles: [],
      },
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });
}

function CoverageProviders({ children, route = '/agents/sidebar-history-agent' }) {
  const store = useMemo(() => createSidebarStore(), []);
  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: 0, staleTime: 0 },
          mutations: { retry: false },
        },
      }),
    []
  );

  useEffect(() => {
    setApiClientStore(store);
  }, [store]);

  const flowContextValue = useMemo(() => {
    const flowContext = {
      flowId: sampleFlow.id,
      flow: sampleFlow,
      nodes: sampleFlow.nodes,
      edges: sampleFlow.edges,
      selectedNode: sampleNode,
      currentExecutingNode: sampleNode,
      flowVariables: [
        { id: 'required-empty', name: 'Required Empty', required: true, value: '' },
        { id: 'required-filled', name: 'Required Filled', required: true, defaultValue: 'ready' },
      ],
      onUpdateNode: noop,
      onChatNodeInspect: (nodeId) => {
        window.__agentSidebarCoverageInspected = nodeId;
      },
    };
    return {
      flowContext,
      onGeneratedFlowExecute: noop,
      ...flowContext,
    };
  }, []);

  const resizeContext = useMemo(
    () => ({
      rightRef: { current: null },
      leftRef: { current: null },
      setRightRef: noop,
      setLeftRef: noop,
      onToggle: () => {
        window.__agentSidebarCoverageToggled = true;
      },
      setPreview: () => {
        window.__agentSidebarCoveragePreview = true;
      },
      closePan: noop,
      isFullWidth: true,
    }),
    []
  );

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <TooltipProvider delayDuration={0}>
            <SidebarProvider defaultOpen>
              <ResizableLayoutContext.Provider value={resizeContext}>
                <FlowBuilderContext.Provider value={flowContextValue}>
                  <StickToBottom>
                    <CoverageBoundary>{children}</CoverageBoundary>
                  </StickToBottom>
                </FlowBuilderContext.Provider>
              </ResizableLayoutContext.Provider>
            </SidebarProvider>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

function installBrowserMocks() {
  window.console = {
    ...window.console,
    warn: () => {},
    error: () => {},
  };

  window.matchMedia =
    window.matchMedia ||
    (() => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: noop,
      removeListener: noop,
      addEventListener: noop,
      removeEventListener: noop,
      dispatchEvent: () => false,
    }));

  window.ResizeObserver =
    window.ResizeObserver ||
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };

  window.IntersectionObserver =
    window.IntersectionObserver ||
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    };

  if (!navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => undefined },
    });
  }

  if (!navigator.share) {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async () => undefined,
    });
  }

  if (!HTMLCanvasElement.prototype.getContext) {
    HTMLCanvasElement.prototype.getContext = () => ({
      clearRect: noop,
      drawImage: noop,
      fillRect: noop,
      getImageData: () => ({ data: [] }),
      putImageData: noop,
      measureText: () => ({ width: 1 }),
    });
  }

  HTMLAnchorElement.prototype.click = HTMLAnchorElement.prototype.click || noop;
  HTMLMediaElement.prototype.load = HTMLMediaElement.prototype.load || noop;
  HTMLMediaElement.prototype.play = HTMLMediaElement.prototype.play || (() => Promise.resolve());
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || noop;

  localStorage.setItem('agent-sidebar-coverage-auth', 'ready');
  sessionStorage.setItem('agent-sidebar-coverage-session', 'ready');
}

const click = (el) => {
  if (!el) return false;
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  return true;
};

const keydown = (el, key, options = {}) => {
  if (!el) return false;
  el.dispatchEvent(
    new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      shiftKey: Boolean(options.shiftKey),
    })
  );
  return true;
};

const changeInput = (el, value) => {
  if (!el) return false;
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
};

const clickByText = (text) => {
  const el = Array.from(document.body.querySelectorAll('button, [role="button"]')).find((node) =>
    node.textContent?.includes(text)
  );
  return click(el);
};

const dispatchPaste = (el, files) => {
  if (!el) return false;
  const pasteEvent = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(pasteEvent, 'clipboardData', {
    configurable: true,
    value: {
      files,
      items: files.map((file) => ({ kind: 'file', getAsFile: () => file })),
    },
  });
  el.dispatchEvent(pasteEvent);
  return true;
};

const dispatchDragEvent = (el, type, files = []) => {
  if (!el) return false;
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', {
    configurable: true,
    value: {
      files,
      items: files.map((file) => ({ kind: 'file', getAsFile: () => file })),
    },
  });
  el.dispatchEvent(event);
  return true;
};

async function renderScenario(summary, name, element, options = {}) {
  const host = document.createElement('div');
  host.dataset.agentSidebarCoverageHost = name;
  host.style.width = options.width || '1440px';
  host.style.minHeight = options.minHeight || '900px';
  document.body.appendChild(host);

  const root = createRoot(host);
  try {
    root.render(<CoverageProviders route={options.route}>{element}</CoverageProviders>);
    await wait(options.waitMs ?? 80);
    if (typeof options.interact === 'function') {
      const count = await options.interact(host);
      summary.interactions += Number(count || 0);
      await wait(options.waitAfterInteractMs ?? 60);
    }
    const boundaryError = host.querySelector('[data-agent-sidebar-coverage-error]');
    if (boundaryError) {
      summary.failed.push({ name, error: boundaryError.textContent || 'boundary error' });
    } else {
      summary.mounted += 1;
    }
  } catch (error) {
    summary.failed.push({ name, error: error?.message || String(error) });
  } finally {
    try {
      root.unmount();
    } catch {
      // best-effort cleanup
    }
    host.remove();
    document.body
      .querySelectorAll('[role="dialog"], [data-radix-popper-content-wrapper]')
      .forEach((node) => node.remove());
  }
}

function exerciseHelpers(summary) {
  const grouped = groupImportantEvents([
    { id: 'user-1', sender: 'user', data: 'hello' },
    {
      id: 'think-1',
      sender: 'agent',
      model: 'stream-event',
      data: '```json\n{"reasoning":"block reason"}\n```',
      metadata: { eventType: 'thinking', timestamp: now },
    },
    {
      id: 'tool-start',
      sender: 'agent',
      model: 'stream-event',
      data: '{"tool_name":"lookup"}',
      metadata: { eventType: 'tool_execution_start', tool_name: 'lookup', timestamp: now },
    },
    {
      id: 'tool-complete-json',
      sender: 'agent',
      model: 'stream-event',
      data: '{"result":{"ok":true}}',
      metadata: { eventType: 'tool_execution_complete', tool_name: 'lookup', timestamp: now },
    },
    {
      id: 'tool-complete-text',
      sender: 'agent',
      model: 'stream-event',
      data: 'plain output',
      metadata: { eventType: 'tool_execution_complete', tool_name: 'other', timestamp: now },
    },
    { id: 'answer', sender: 'agent', model: 'coverage-model', data: 'answer' },
  ]);

  const checks = [
    extractReasoning(null) === null,
    extractReasoning('```json\n{"reasoning":"from block"}\n```') === 'from block',
    extractReasoning('prefix {"reasoning":"from object"} suffix') === 'from object',
    extractReasoning('```json\n{"nope":true}\n```')?.includes('nope'),
    extractReasoning('not json') === 'not json',
    groupImportantEvents([]).length === 0,
    groupImportantEvents([{ id: 'orphan', sender: 'agent', model: 'stream-event', data: 'x' }])
      .length > 0,
    grouped.some((item) => item.eventType === VITAL_EVENTS_GROUPS.REASONING),
    grouped.some((item) => item.eventType === VITAL_EVENTS_GROUPS.TOOL_CALL),
    grouped.some((item) => item.id === 'answer'),
  ];
  summary.helpers += checks.filter(Boolean).length;
}

function SaveHubHarness() {
  const ref = useRef(null);
  const [selectedIds, setSelectedIds] = useState(new Set(['direct-ready']));
  const [expanded, setExpanded] = useState(true);
  const readyRefId = useMemo(() => fileRegistry.register(readyFile, 'direct-sidebar-ready-ref'), []);

  const uploadedFiles = useMemo(
    () => [
      {
        id: 'direct-ready',
        name: readyFile.name,
        size: readyFile.size,
        status: 'completed',
        fileRefId: readyRefId,
      },
      {
        id: 'direct-processing',
        name: 'processing.txt',
        size: 10,
        status: 'processing',
      },
    ],
    [readyRefId]
  );

  return (
    <div>
      <button data-testid="direct-khub-save" type="button" onClick={() => ref.current?.save?.()}>
        Save now
      </button>
      <button
        data-testid="direct-khub-empty-selection"
        type="button"
        onClick={() => setSelectedIds(new Set(['missing-file']))}
      >
        Empty selection
      </button>
      <button
        data-testid="direct-khub-ready-selection"
        type="button"
        onClick={() => setSelectedIds(new Set(['direct-ready']))}
      >
        Ready selection
      </button>
      <button
        data-testid="direct-khub-toggle-expanded"
        type="button"
        onClick={() => setExpanded((value) => !value)}
      >
        Toggle expanded
      </button>
      <SaveToKnowledgeHubSection uploadedFiles={[]} />
      <SaveToKnowledgeHubSection uploadedFiles={uploadedFiles} disabled />
      <SaveToKnowledgeHubSection
        ref={ref}
        uploadedFiles={uploadedFiles}
        isExpanded={expanded}
        selectedFileIds={selectedIds}
        onEnabledChange={(enabled) => {
          window.__agentSidebarCoverageKbEnabled = enabled;
        }}
        onHubChange={(hubId) => {
          window.__agentSidebarCoverageHubId = hubId;
        }}
      />
    </div>
  );
}

function MentionsHarness() {
  const editorRef = useRef(null);
  const [value, setValue] = useState('Ask /ACCOUNT_ID and {{CUSTOMER_ID}} plus /UNKNOWN');
  const [pastes, setPastes] = useState(0);

  const setEditorText = (text) => {
    setValue(text);
    const editor = editorRef.current?.getEditor?.();
    editor?.update(() => {
      const root = $getRoot();
      root.clear();
      const paragraph = $createParagraphNode();
      paragraph.append($createTextNode(text));
      root.append(paragraph);
      paragraph.selectEnd();
    });
    editorRef.current?.focus?.();
  };

  return (
    <div className="space-y-3">
      <button data-testid="mentions-focus" type="button" onClick={() => editorRef.current?.focus?.()}>
        Focus
      </button>
      <button data-testid="mentions-clear" type="button" onClick={() => editorRef.current?.clear?.()}>
        Clear
      </button>
      <button
        data-testid="mentions-load-at"
        type="button"
        onClick={() => setEditorText('@Ada')}
      >
        Load at
      </button>
      <button
        data-testid="mentions-load-duplicates"
        type="button"
        onClick={() => setValue('/ACCOUNT_ID /ACCOUNT_ID {{CUSTOMER_ID}}')}
      >
        Load duplicates
      </button>
      <div className="h-32">
        <CustomMentionsEditor
          ref={editorRef}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              window.__agentSidebarCoverageEnter = (window.__agentSidebarCoverageEnter || 0) + 1;
              event.preventDefault();
            }
          }}
          onFilePaste={() => setPastes((count) => count + 1)}
          placeholder={`Sidebar editor ${pastes}`}
          mentionData={[
            { id: 'ACCOUNT_ID', value: 'ACCOUNT_ID', display: 'ACCOUNT_ID' },
            { id: 'CUSTOMER_ID', value: 'CUSTOMER_ID', display: 'CUSTOMER_ID' },
          ]}
          mentionTriggers={['/', '{{']}
          menuHeader="Sidebar variables"
          onVaultCreated={(vault) => {
            window.__agentSidebarCoverageVault = vault?.key || 'created';
          }}
          testId="sidebar-mentions-editor"
        />
      </div>
      <div className="h-24">
        <CustomMentionsEditor
          value=""
          onChange={noop}
          placeholder="Disabled sidebar editor"
          disabled
          testId="sidebar-disabled-mentions-editor"
        />
      </div>
    </div>
  );
}

function StatusHarness() {
  const longJson = '```json\n' + JSON.stringify({ rows: [1, 2, 3, 4, 5, 6] }, null, 2) + '\n```';
  const longText = Array.from({ length: 14 }, (_, index) => `reasoning line ${index}`).join('\n');

  const flowSteps = [
    {
      id: 'flow-notify',
      title: 'Notify stakeholder with a very long title that forces tooltip wrapping in mobile mode',
      nodeType: 'notification',
      status: 'pending',
      isNotification: true,
      content: 'Notification body',
    },
    {
      id: 'flow-approval',
      title: 'Awaiting approval',
      nodeId: 'node-approval',
      executionId: 'exec-approval',
      nodeType: 'human_approval',
      eventType: 'approval_requested',
      status: 'pending',
      content: 'Approval required',
    },
    {
      id: 'flow-failed',
      title: 'Failed step',
      nodeType: 'code_block',
      status: 'failed',
      nodeInput: { prompt: 'input' },
      nodeOutput: { error: 'boom' },
    },
    {
      id: 'flow-cancelled',
      title: 'Cancelled step',
      nodeType: 'api_call',
      status: 'cancelled',
      content: 'Cancelled body',
    },
  ];

  const pulseSteps = [
    {
      id: 'pulse-session',
      title: 'Session created',
      pulseKind: 'milestone',
      pulseIcon: 'flag',
      status: 'completed',
      pulseTime: '09:00:00',
      content: 'session ready',
    },
    {
      id: 'pulse-queued',
      title: 'Queued',
      pulseKind: 'milestone',
      pulseIcon: 'hourglass',
      status: 'completed',
      pulseTime: '09:00:01',
      content: 'queued',
    },
    {
      id: 'pulse-runner',
      title: 'Runner claimed sidebar-runner-1',
      pulseKind: 'milestone',
      pulseIcon: 'cpu',
      status: 'completed',
      pulseTime: '09:00:02',
      content: 'sidebar-runner-1',
    },
    {
      id: 'pulse-thought',
      title: 'Reasoning',
      pulseKind: 'thought',
      status: 'running',
      pulseThoughts: ['Check status branches', 'Render inline reasoning'],
    },
    {
      id: 'pulse-plan',
      title: 'Plan',
      pulseKind: 'plan',
      pulseIcon: 'listChecks',
      status: 'completed',
      pulseTodos: [
        { content: 'Mount component', status: 'completed' },
        { content: 'Click branch', status: 'pending' },
      ],
      content: 'Plan content',
    },
    {
      id: 'pulse-edit',
      title: 'Edit cards',
      pulseKind: 'edit',
      status: 'cancelled',
      pulseEdits: [{ file: 'src/components/agent/AgentChatSidebar.jsx', summary: 'covered' }],
      pulseRaw: { ok: true },
      pulseMetaDetails: ['mode: deterministic'],
      pulseMetaFiles: [{ path: 'src/components/agent/ChatStatusAccordion.jsx' }],
      content: 'Edit content',
    },
  ];

  return (
    <div>
      <ChatStatusAccordion steps={[]} />
      <ChatStatusAccordion
        steps={[{ id: 'reason-long', content: longText }]}
        eventType={VITAL_EVENTS_GROUPS.REASONING}
        defaultOpen
        isStreaming
      />
      <ChatStatusAccordion
        steps={[
          { id: 'tool-empty', title: 'Started only' },
          { id: 'tool-json', title: 'JSON tool', content: longJson },
          { id: 'tool-text', title: 'Text tool', content: 'plain text' },
        ]}
        eventType={VITAL_EVENTS_GROUPS.TOOL_CALL}
        defaultOpen
        isStreaming
      />
      <ChatStatusAccordion
        steps={flowSteps}
        eventType={VITAL_EVENTS_GROUPS.FLOW_PROGRESS}
        flowStatus="running"
        progress={{ percentage: 49.5 }}
        approvalControls={{
          awaitingApproval: { nodeId: 'node-approval', executionId: 'exec-approval' },
          disabled: false,
          onApprove: () => {
            window.__agentSidebarCoverageApproved = true;
          },
          onReject: () => {
            window.__agentSidebarCoverageRejected = true;
          },
        }}
        onFlowStepOpen={(nodeId) => {
          window.__agentSidebarCoverageFlowStep = nodeId;
        }}
      />
      <ChatStatusAccordion
        steps={pulseSteps}
        eventType={VITAL_EVENTS_GROUPS.PULSE_TIMELINE}
        pulseStatus="completed"
        defaultOpen
      />
    </div>
  );
}

function SidebarModesHarness() {
  const [flowTab, setFlowTab] = useState('chat');
  const [executeTab, setExecuteTab] = useState('execute');
  return (
    <div className="grid grid-cols-2 gap-4">
      <AgentChatSidebar agent={null} onClose={noop} />
      <AgentChatSidebar
        agent={quickAgent}
        activeTab="chat"
        onActiveTabChange={noop}
        onClose={noop}
      />
      <AgentChatSidebar
        agent={historyAgent}
        activeTab="chat"
        onActiveTabChange={noop}
        onClose={noop}
      />
      <AgentChatSidebar
        agent={uploadingAgent}
        activeTab="chat"
        onActiveTabChange={noop}
        onClose={noop}
      />
      <AgentChatSidebar
        agent={errorAgent}
        activeTab="chat"
        onActiveTabChange={noop}
        onClose={noop}
      />
      <AgentChatSidebar
        agent={flowAgent}
        executeAgent={executeAgent}
        activeTab={flowTab}
        onActiveTabChange={setFlowTab}
        enableExecuteTab
        selectedNode={sampleNode}
        currentExecutingNode={sampleNode}
        handleUpdateNode={noop}
        onGeneratedFlowExecute={noop}
        flowContext={{
          selectedNode: sampleNode,
          currentExecutingNode: sampleNode,
          flowVariables: [{ name: 'Required Empty', required: true, value: '' }],
          onUpdateNode: noop,
          onChatNodeInspect: noop,
        }}
      />
      <AgentChatSidebar
        agent={flowAgent}
        executeAgent={executeAgent}
        activeTab={executeTab}
        onActiveTabChange={setExecuteTab}
        enableExecuteTab
        selectedNode={sampleNode}
        currentExecutingNode={sampleNode}
        handleUpdateNode={noop}
        onGeneratedFlowExecute={noop}
        flowContext={{
          selectedNode: sampleNode,
          currentExecutingNode: sampleNode,
          flowVariables: [{ name: 'Required Filled', required: true, value: 'ready' }],
          onUpdateNode: noop,
          onChatNodeInspect: noop,
        }}
      />
      <AgentChatSidebar
        agent={approvalAgent}
        activeTab="chat"
        onActiveTabChange={noop}
        selectedNode={sampleNode}
        currentExecutingNode={sampleNode}
        handleUpdateNode={noop}
        onClose={noop}
      />
    </div>
  );
}

async function exerciseSaveHub(summary) {
  await renderScenario(summary, 'save-to-knowledge-hub', <SaveHubHarness />, {
    interact: async (host) => {
      let count = 0;
      count += Number(click(host.querySelector('[data-testid="direct-khub-save"]')));
      count += Number(click(host.querySelector('[data-testid="save-to-khub-toggle"]')));
      await wait(30);
      count += Number(click(host.querySelector('[data-testid="direct-khub-save"]')));
      count += Number(click(host.querySelector('[data-testid="save-to-kb-hub-trigger"]')));
      await wait(60);
      count += Number(click(document.body.querySelector('[data-testid="kb-hub-item-db-coverage"]')));
      count += Number(click(host.querySelector('[data-testid="direct-khub-empty-selection"]')));
      count += Number(click(host.querySelector('[data-testid="direct-khub-save"]')));
      count += Number(click(host.querySelector('[data-testid="direct-khub-ready-selection"]')));
      count += Number(click(host.querySelector('[data-testid="direct-khub-save"]')));
      await wait(80);
      count += Number(click(host.querySelector('[data-testid="save-to-khub-toggle"]')));
      count += Number(click(host.querySelector('[data-testid="direct-khub-toggle-expanded"]')));
      count += Number(click(host.querySelector('[data-testid="save-to-khub-toggle"]')));
      await wait(30);
      count += Number(click(host.querySelector('[data-testid="save-to-kb-hub-trigger"]')));
      await wait(60);
      count += Number(click(document.body.querySelector('[data-testid="kb-hub-selector-create-btn"]')));
      await wait(20);
      const createInput = document.body.querySelector('[data-testid="kb-hub-name-input"]');
      count += Number(changeInput(createInput, 'Created Sidebar Hub'));
      count += Number(keydown(createInput, 'Escape'));
      await wait(20);
      count += Number(click(document.body.querySelector('[data-testid="kb-hub-selector-create-btn"]')));
      await wait(20);
      const secondInput = document.body.querySelector('[data-testid="kb-hub-name-input"]');
      count += Number(changeInput(secondInput, 'Created Sidebar Hub'));
      count += Number(keydown(secondInput, 'Enter'));
      await wait(120);
      count += Number(click(host.querySelector('[data-testid="direct-khub-save"]')));
      return count;
    },
    waitMs: 100,
  });
}

async function exerciseMentions(summary) {
  await renderScenario(summary, 'custom-mentions-editor-focused', <MentionsHarness />, {
    interact: async (host) => {
      let count = 0;
      const editable = host.querySelector('[data-testid="sidebar-mentions-editor"]');
      count += Number(click(host.querySelector('[data-testid="mentions-focus"]')));
      count += Number(keydown(editable, 'Enter', { shiftKey: true }));
      count += Number(keydown(editable, 'Enter'));
      count += Number(dispatchPaste(editable, [readyFile, readyFile]));
      count += Number(click(host.querySelector('[data-testid="mentions-load-duplicates"]')));
      await wait(80);
      count += Number(click(host.querySelector('[data-testid="mentions-clear"]')));
      count += Number(click(host.querySelector('[data-testid="mentions-load-at"]')));
      await wait(700);
      count += Number(keydown(editable, 'ArrowDown'));
      count += Number(keydown(editable, 'ArrowUp'));
      count += Number(keydown(editable, 'Escape'));
      count += Number(click(host.querySelector('[data-testid="mentions-load-at"]')));
      await wait(700);
      count += Number(clickByText('Ada Coverage'));
      return count;
    },
    waitMs: 160,
  });
}

async function exerciseStatus(summary) {
  await renderScenario(summary, 'chat-status-accordion-focused', <StatusHarness />, {
    interact: async (host) => {
      let count = 0;
      host.querySelectorAll('button').forEach((button, index) => {
        if (index < 30) {
          count += Number(click(button));
        }
      });
      await wait(80);
      document.body.querySelectorAll('button').forEach((button, index) => {
        if (index < 10) {
          count += Number(click(button));
        }
      });
      return count;
    },
    waitMs: 120,
  });
}

async function exerciseSidebarModes(summary) {
  await renderScenario(summary, 'agent-chat-sidebar-focused', <SidebarModesHarness />, {
    interact: async (host) => {
      let count = 0;
      count += Number(clickByText('Missing prompt'));
      count += Number(clickByText('Mixed prompt'));
      await wait(80);

      count += Number(click(host.querySelector('[data-testid="agent-chat-history"]')));
      await wait(80);
      count += Number(clickByText('Next'));
      await wait(80);
      count += Number(clickByText('Prev'));
      await wait(80);
      count += Number(clickByText('Ready conversation'));
      await wait(160);

      count += Number(click(host.querySelector('[aria-label="Download conversation"]')));
      count += Number(click(host.querySelector('[aria-label="Dismiss error"]')));
      count += Number(click(host.querySelector('[aria-label="Switch context source"]')));
      await wait(50);
      count += Number(clickByText('Coverage Knowledge'));
      count += Number(click(host.querySelector('[aria-label="Select chat data sources"]')));
      await wait(60);
      count += Number(clickByText('Coverage Knowledge'));

      const resizeHandle = host.querySelector('[aria-label="Drag to resize chat input"]');
      if (resizeHandle) {
        resizeHandle.dispatchEvent(
          new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientY: 520, view: window })
        );
        document.dispatchEvent(
          new MouseEvent('mousemove', { bubbles: true, cancelable: true, clientY: 420, view: window })
        );
        document.dispatchEvent(
          new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window })
        );
        count += 1;
      }

      const dropZone = host.querySelector('[data-testid="chat-drop-zone"]');
      const rejectedFile = new File(['not allowed'], 'sidebar.exe', {
        type: 'application/x-msdownload',
      });
      count += Number(dispatchDragEvent(dropZone, 'dragenter', [rejectedFile]));
      count += Number(dispatchDragEvent(dropZone, 'dragover', [rejectedFile]));
      count += Number(dispatchDragEvent(dropZone, 'drop', [rejectedFile]));
      await wait(100);

      const kbToggle = host.querySelector('[data-testid="save-to-khub-toggle"]');
      count += Number(click(kbToggle));
      await wait(40);
      count += Number(click(host.querySelector('[data-testid="kb-select-all-files"]')));
      count += Number(click(host.querySelector('[data-testid="save-to-kb-hub-trigger"]')));
      await wait(80);
      count += Number(click(document.body.querySelector('[data-testid="kb-hub-item-db-coverage"]')));
      await wait(40);

      const sendButtons = Array.from(host.querySelectorAll('[data-testid="agent-chat-send"]'));
      for (const button of sendButtons) {
        count += Number(click(button));
        await wait(120);
      }

      count += Number(clickByText('Approve'));
      await wait(160);
      count += Number(clickByText('Reject'));
      count += Number(click(host.querySelector('[data-testid="agent-chat-new"]')));
      return count;
    },
    waitMs: 180,
    waitAfterInteractMs: 180,
  });
}

export async function exerciseAgentSidebarCoverage() {
  installBrowserMocks();
  fileRegistry.clear();

  const summary = {
    modules: TARGET_MODULES.length,
    helpers: 0,
    mounted: 0,
    interactions: 0,
    failed: [],
  };

  exerciseHelpers(summary);
  await exerciseSaveHub(summary);
  await exerciseMentions(summary);
  await exerciseStatus(summary);
  await exerciseSidebarModes(summary);

  return summary;
}
