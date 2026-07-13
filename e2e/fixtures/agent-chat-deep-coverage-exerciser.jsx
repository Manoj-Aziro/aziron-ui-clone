/* global Blob, ClipboardEvent, Event, File, FileReader, FormData, HTMLAnchorElement, HTMLCanvasElement, HTMLImageElement, HTMLMediaElement, IntersectionObserver, MouseEvent, ResizeObserver, URL, document, localStorage, navigator, sessionStorage, window */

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
import { cn } from '/src/lib/utils.js';
import { VITAL_EVENTS_GROUPS } from '/src/constants.js';

import AgentChatSidebar from '/src/components/agent/AgentChatSidebar.jsx';
import { extractReasoning, groupImportantEvents } from '/src/components/agent/utils-sec.js';
import { CustomMentionsEditor } from '/src/components/agent/CustomMentionsEditor.jsx';
import { ChatStatusAccordion } from '/src/components/agent/ChatStatusAccordion.jsx';
import { AgentActions } from '/src/components/agent/AgentActions.jsx';
import { AgentCard } from '/src/components/agent/AgentCard.jsx';
import { AgentListRow } from '/src/components/agent/AgentListRow.jsx';
import { AgentsListView } from '/src/components/agent/AgentsListView.jsx';
import { AgentContextCard, ContextChipStrip } from '/src/components/agent/AgentContextCard.jsx';
import FilePreviewThumbnail from '/src/components/agent/FilePreviewThumbnail.jsx';
import { FlowGenerationProgress } from '/src/components/agent/FlowGenerationProgress.jsx';
import {
  anyTrue,
  buildGeneratedImagePreview,
  buildImagePreview,
  calculateTotalFileSize,
  createFileAttachmentInfo,
  createFileObject,
  createProgressCallback,
  debounce,
  getChatSidebarClasses,
  handleFileDrop,
  handleFilePreview,
  revokeBlobUrls,
  revokeMessageBlobUrls,
  sortTopFiveConversations,
  validateFileCount,
  validateFileSize,
} from '/src/components/agent/utils.js';
import FlowNodeResultCard from '/src/components/chat/FlowNodeResultCard.jsx';
import MessageActionBar from '/src/components/chat/MessageActionBar.jsx';
import FileMessageBubble from '/src/components/chat/FileMessageBubble.jsx';
import dashboardChatReducer, {
  addDashboardStreamEvent,
  addMessage,
  clearConversation,
  ensureConversationExists,
  hydrateFromStorage,
  sendDashboardMessage,
  setActiveConversation,
  setConversationStatus,
  setConversationVoiceSummary,
  upsertDashboardFlowProgressEvent,
  upsertStreamingAssistantMessage,
} from '/src/redux/slices/dashboardChatSlice.js';
import { fileRegistry } from '/src/redux/slices/chat/fileRegistry.js';

const TARGET_MODULES = [
  'src/components/agent/AgentChatSidebar.jsx',
  'src/components/agent/CustomMentionsEditor.jsx',
  'src/components/agent/ChatStatusAccordion.jsx',
  'src/components/agent/AgentActions.jsx',
  'src/components/agent/AgentCard.jsx',
  'src/components/agent/AgentListRow.jsx',
  'src/components/agent/AgentsListView.jsx',
  'src/components/agent/AgentContextCard.jsx',
  'src/components/agent/FilePreviewThumbnail.jsx',
  'src/components/agent/FlowGenerationProgress.jsx',
  'src/components/agent/utils.js',
  'src/components/chat/FlowNodeResultCard.jsx',
  'src/components/chat/MessageActionBar.jsx',
  'src/components/chat/FileMessageBubble.jsx',
  'src/redux/slices/dashboardChatSlice.js',
];

const now = '2026-06-18T09:00:00.000Z';
const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const transparentPng =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p94AAAAASUVORK5CYII=';

const noop = () => {};
const asyncNoop = async () => ({ ok: true });
const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));

const sampleTextFile = new File(['line one\nline two'], 'coverage.txt', { type: 'text/plain' });
const sampleImageFile = new File(['image'], 'coverage.png', { type: 'image/png' });
const sampleCsvFile = new File(['name,value\nCoverage,42'], 'coverage.csv', { type: 'text/csv' });

const sampleAgent = {
  id: 'agent-deep',
  name: 'Coverage Agent',
  description: 'Deterministic deep coverage agent',
  provider: 'openai',
  model: 'gpt-4o-20250101',
  status: 'active',
  visibility: 'private',
  quick_prompts: ['Summarize the coverage gap', 'Draft a fix'],
  isFlow: false,
  is_owned_by_me: true,
  can_save_kb: true,
  database_ids: ['db-coverage'],
  vectordb_collections: ['col-coverage'],
  tools: [{ id: 'tool-1', name: 'Search' }],
  contexts: [{ id: 'ctx-1', name: 'Coverage Context' }],
  created_at: now,
};

const publicAgent = {
  ...sampleAgent,
  id: 'agent-public',
  name: 'Published Coverage Agent',
  visibility: 'public',
  description: '',
  status: 'disabled',
  provider: 'anthropic',
  model: 'claude-coverage-20250101',
};

const flowAgent = {
  ...sampleAgent,
  id: 'flow-create-agent',
  name: 'Flow Creator',
  isFlow: true,
  flowChatMode: 'create',
  visibility: 'public',
};

const executeAgent = {
  ...flowAgent,
  id: 'flow-execute-agent',
  name: 'Flow Executor',
  flowChatMode: 'execute',
};

const sampleNode = {
  id: 'node-agent',
  type: 'agent',
  position: { x: 0, y: 0 },
  data: { label: 'Coverage Node', nodeType: 'agent', prompt: 'Answer deterministically' },
};

const sampleFlow = {
  id: 'flow-coverage',
  name: 'Coverage Flow',
  nodes: [sampleNode],
  edges: [],
};

const sampleFileAttachment = {
  id: 'file-meta-1',
  name: 'coverage.txt',
  size: 2048,
  type: 'text/plain',
  data: 'data:text/plain;base64,Y292ZXJhZ2U=',
  uploadStatus: 'completed',
  uploadProgress: 100,
  fileMetadataId: 'file-meta-1',
};

const sampleMessages = [
  {
    id: 'msg-user-1',
    sender: 'user',
    role: 'user',
    data: 'Run the coverage scenario',
    content: 'Run the coverage scenario',
    fileAttachments: [sampleFileAttachment],
    created_at: now,
  },
  {
    id: 'msg-thinking-1',
    sender: 'agent',
    role: 'assistant',
    model: 'stream-event',
    data: '```json\n{"tool_calls":[{"name":"inspect"}],"reasoning":"Inspecting agent branches"}\n```',
    content: 'Inspecting agent branches',
    metadata: { eventType: 'thinking', timestamp: now },
  },
  {
    id: 'msg-tool-start',
    sender: 'agent',
    model: 'stream-event',
    data: '{"tool_name":"coverage_tool"}',
    content: '{"tool_name":"coverage_tool"}',
    metadata: { eventType: 'tool_execution_start', tool_name: 'coverage_tool', timestamp: now },
  },
  {
    id: 'msg-tool-done',
    sender: 'agent',
    model: 'stream-event',
    data: '```json\n{"tool_name":"coverage_tool","result":{"ok":true}}\n```',
    content: '{"tool_name":"coverage_tool","result":{"ok":true}}',
    metadata: { eventType: 'tool_execution_complete', timestamp: now },
  },
  {
    id: 'msg-agent-1',
    sender: 'agent',
    role: 'assistant',
    model: 'coverage-model',
    data: 'Coverage answer with ![chart](/api/v1/flows/artifacts?path=coverage.png)',
    content: 'Coverage answer with chart',
    metadata: { generated_image: { file_name: 'coverage.png', mime_type: 'image/png' } },
  },
  {
    id: 'msg-flow-progress',
    sender: 'agent',
    role: 'assistant',
    model: 'flow-progress',
    data: '',
    content: '',
    metadata: {
      eventType: 'flow_progress',
      executionId: 'exec-flow',
      flowStatus: 'running',
      progress: { completed: 2, total: 4, percentage: 50 },
      steps: [
        {
          id: 'flow-step-agent',
          title: 'Agent running',
          nodeId: 'node-agent',
          nodeType: 'agent',
          status: 'running',
          content: 'Agent node is processing',
        },
        {
          id: 'flow-step-approval',
          title: 'Awaiting approval',
          nodeId: 'node-approval',
          nodeType: 'human_approval',
          eventType: 'approval_requested',
          status: 'pending',
          executionId: 'exec-flow',
          content: 'Approval needed',
        },
      ],
    },
  },
];

const contextSources = [
  {
    id: 'uploaded',
    label: 'Uploaded Files',
    kind: 'uploaded',
    files: [
      {
        id: 'ctx-upload-pdf',
        name: 'Coverage Context.pdf',
        extension: 'pdf',
        type: 'application/pdf',
      },
      { id: 'ctx-upload-txt', name: 'notes.txt', extension: 'txt', type: 'text/plain' },
    ],
  },
  {
    id: 'db-coverage',
    label: 'Coverage Knowledge',
    kind: 'vectordb',
    files: [{ id: 'ctx-vdb-csv', name: 'metrics.csv', extension: 'csv', type: 'text/csv' }],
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
        <div data-agent-chat-deep-error>
          {String(this.state.error?.message || this.state.error)}
        </div>
      );
    }
    return this.props.children;
  }
}

function createCoverageStore() {
  return configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        isAuthenticated: true,
        token: 'e2e-agent-chat-deep-token',
        refreshToken: 'e2e-agent-chat-deep-refresh',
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
          groups: ['admin', 'aziron_engineering'],
        },
      },
      agentChat: {
        chats: {
          [sampleAgent.id]: {
            messages: sampleMessages,
            currentQuery: 'Summarize /ACCOUNT_ID',
            conversationId: 'conversation-1',
            status: 'idle',
            uploadedFiles: [
              {
                id: 'uploaded-1',
                name: 'uploaded.txt',
                size: 1024,
                type: 'text/plain',
                status: 'completed',
                progress: 100,
                fileMetadataId: 'file-meta-1',
                data: 'data:text/plain;base64,Y292ZXJhZ2U=',
              },
            ],
            activeContextSourceId: 'uploaded',
            selectedContextFiles: [contextSources[0].files[0]],
            fileUploadError: null,
          },
        },
      },
      flowChat: {
        chats: {
          [flowAgent.id]: {
            messages: sampleMessages,
            currentQuery: 'Create a flow',
            conversationId: 'flow-conversation-1',
            status: 'idle',
            uploadedFiles: [],
            flowExecution: {
              executionId: 'exec-flow',
              flowStatus: 'running',
              awaitingApproval: {
                executionId: 'exec-flow',
                nodeId: 'node-approval',
                capturedAt: now,
              },
              nodeDetails: {
                'node-approval': { nodeType: 'human_approval', name: 'Approval Node' },
              },
              flowGenerationEvents: [],
            },
          },
          [executeAgent.id]: {
            messages: sampleMessages.slice(0, 2),
            currentQuery: '',
            conversationId: 'flow-exec-conversation-1',
            status: 'idle',
            uploadedFiles: [],
          },
        },
      },
      dashboardChat: {
        conversations: {
          'conversation-1': {
            id: 'conversation-1',
            createdAt: now,
            updatedAt: now,
            messages: [],
            status: 'idle',
            error: null,
          },
        },
        conversationOrder: ['conversation-1'],
        activeConversationId: 'conversation-1',
        hydrated: true,
      },
      flowBuilder: {
        activeFlowId: sampleFlow.id,
        selectedNode: sampleNode,
        pageMode: 'edit',
        isFlowHydrationLoading: false,
        hasUnsavedChanges: false,
        flowMetadata: { name: sampleFlow.name, description: 'Coverage flow' },
      },
      createAgent: { toolsCat: { search: [{ id: 'tool-1', name: 'Search' }] } },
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

function CoverageProviders({ children, route = '/agents/agent-deep' }) {
  const store = useMemo(() => createCoverageStore(), []);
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
      onChatNodeInspect: noop,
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
      onToggle: noop,
      setPreview: noop,
      closePan: noop,
      isFullWidth: false,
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

  localStorage.setItem('coverage-auth', 'ready');
  sessionStorage.setItem('coverage-session', 'ready');
}

const click = (el) => {
  if (!el) return false;
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  return true;
};

const keydown = (el, key) => {
  if (!el) return false;
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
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

const changeInput = (el, value) => {
  if (!el) return false;
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
};

const clickByText = (text) => {
  const button = Array.from(document.body.querySelectorAll('button')).find((el) =>
    el.textContent?.includes(text)
  );
  return click(button);
};

async function renderScenario(summary, name, element, options = {}) {
  const host = document.createElement('div');
  host.dataset.agentChatDeepCoverageHost = name;
  host.style.width = options.width || '1280px';
  host.style.minHeight = options.minHeight || '720px';
  document.body.appendChild(host);

  const root = createRoot(host);
  try {
    root.render(<CoverageProviders route={options.route}>{element}</CoverageProviders>);
    await wait(options.waitMs ?? 40);
    if (typeof options.interact === 'function') {
      await options.interact(host);
      await wait(options.waitAfterInteractMs ?? 25);
    }
    const boundaryError = host.querySelector('[data-agent-chat-deep-error]');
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
      // Best-effort cleanup after a render failure.
    }
    host.remove();
    document.body
      .querySelectorAll('[role="dialog"], [data-radix-popper-content-wrapper]')
      .forEach((node) => node.remove());
  }
}

async function exerciseUtilities(summary) {
  const imageObj = createFileObject(sampleImageFile);
  const textObj = createFileObject(sampleTextFile);
  const attachment = createFileAttachmentInfo(textObj);
  const progressUpdates = [];
  const progress = createProgressCallback(
    [100, 300],
    [
      { name: 'one.txt', uploadProgress: 0, uploadStatus: 'idle' },
      { name: 'two.txt', uploadProgress: 0, uploadStatus: 'idle' },
    ],
    (next) => progressUpdates.push(next)
  );

  progress({ loaded: 0, total: 400 });
  progress({ loaded: 150, total: 400 });
  progress({ loaded: 400, total: 400 });

  fileRegistry.clear();
  const registryId = fileRegistry.register(sampleTextFile, 'coverage-registry-file');

  const previewFromData = await handleFilePreview({
    name: 'inline.txt',
    type: 'text/plain',
    size: 8,
    data: 'data:text/plain;base64,aW5saW5l',
  });
  const previewFromRegistry = await handleFilePreview({
    name: 'registry.txt',
    type: 'text/plain',
    size: sampleTextFile.size,
    fileRefId: registryId,
  });
  const previewMissing = await handleFilePreview({
    name: 'missing.txt',
    type: 'text/plain',
    size: 0,
  });
  const generatedPreview = await buildGeneratedImagePreview({
    image: { file_name: 'generated.png', mime_type: 'image/png' },
    blob: new Blob(['generated'], { type: 'image/png' }),
  });
  const generatedFailure = await buildGeneratedImagePreview({
    image: { file_name: 'missing.png', mime_type: 'image/png' },
  });
  const imagePreview = await buildImagePreview({
    src: '/api/v1/images/coverage.png',
    alt: 'coverage.png',
    mimeType: 'image/png',
    blob: new Blob(['image'], { type: 'image/png' }),
  });
  const imageFailure = await buildImagePreview({ alt: 'missing image' });

  const validDrop = handleFileDrop([sampleTextFile], [], () => null, {
    acceptedExtensions: ['.txt'],
  });
  const invalidDrop = handleFileDrop([sampleCsvFile], [], () => 'Unsupported file', {
    acceptedExtensions: ['.txt'],
  });
  const oversizeDrop = handleFileDrop(
    [new File(['x'.repeat(1024)], 'huge.bin', { type: 'application/octet-stream' })],
    [{ size: 6 * 1024 * 1024 }],
    () => null,
    {}
  );

  const sorted = sortTopFiveConversations([
    { id: 'old', last_message_at: '2026-01-01T00:00:00.000Z' },
    { id: 'invalid', last_message_at: 'not-a-date' },
    { id: 'new', last_message_at: '2026-06-18T00:00:00.000Z' },
    { id: 'mid', last_message_at: '2026-03-01T00:00:00.000Z' },
    { id: 'extra-1', last_message_at: '2026-02-01T00:00:00.000Z' },
    { id: 'extra-2', last_message_at: '2026-04-01T00:00:00.000Z' },
  ]);

  let debouncedCount = 0;
  const debounced = debounce(() => {
    debouncedCount += 1;
  }, 1);
  debounced();
  debounced();
  await wait(5);
  debounced.cancel();

  revokeBlobUrls([imageObj, textObj]);
  revokeMessageBlobUrls([
    { fileAttachments: [{ preview: 'blob:coverage' }, { preview: 'data:x' }] },
  ]);

  const classSet = getChatSidebarClasses(true, true, cn);
  const compactClassSet = getChatSidebarClasses(false, false, cn);
  const extractedReasoning = [
    extractReasoning(null),
    extractReasoning('```json\n{"reasoning":"from block"}\n```'),
    extractReasoning('prefix {"reasoning":"from object"} suffix'),
    extractReasoning('not json'),
  ];
  const grouped = groupImportantEvents(sampleMessages);
  const groupedWithoutUser = groupImportantEvents(sampleMessages.slice(1));

  const checks = [
    calculateTotalFileSize([{ file: sampleTextFile }, { size: 12 }]) > 0,
    validateFileSize([], sampleTextFile).isValid,
    !validateFileSize([{ size: 6 * 1024 * 1024 }], sampleTextFile).isValid,
    validateFileCount(null).isValid,
    !validateFileCount(new Array(11).fill(sampleTextFile)).isValid,
    imageObj.preview !== null,
    textObj.preview === null,
    attachment.uploadStatus === 'uploading',
    progressUpdates.length === 3,
    previewFromData.success,
    previewFromRegistry.success,
    !previewMissing.success,
    generatedPreview.success,
    !generatedFailure.success,
    imagePreview.success,
    !imageFailure.success,
    validDrop.success,
    invalidDrop.errors.length === 1,
    !oversizeDrop.success,
    sorted[0]?.id === 'new',
    sortTopFiveConversations(null).length === 0,
    debouncedCount === 1,
    Boolean(classSet.previewPanel),
    Boolean(compactClassSet.footer),
    anyTrue(false, 0, 'yes'),
    extractedReasoning.length === 4,
    grouped.length > 0,
    groupedWithoutUser.length > 0,
  ];

  summary.utilities += checks.filter(Boolean).length;
}

async function exerciseDashboardRedux(summary) {
  let state = dashboardChatReducer(undefined, { type: '@@init' });
  state = dashboardChatReducer(state, hydrateFromStorage(null));
  summary.redux += state.hydrated ? 1 : 0;

  state = dashboardChatReducer(
    undefined,
    hydrateFromStorage({
      conversations: {
        'stored-1': {
          messages: [
            { content: 'stored answer' },
            { id: 'stored-error', role: 'assistant', error: true },
          ],
          status: 'loading',
          error: 'old',
        },
      },
      conversationOrder: ['stored-1'],
      activeConversationId: 'stored-1',
    })
  );
  summary.redux += state.conversations['stored-1']?.messages.length === 2 ? 1 : 0;

  state = dashboardChatReducer(state, ensureConversationExists({ conversationId: 'conv-2' }));
  state = dashboardChatReducer(
    state,
    addMessage({
      conversationId: 'conv-2',
      message: { role: 'user', content: 'hello', createdAt: now },
    })
  );
  state = dashboardChatReducer(
    state,
    upsertStreamingAssistantMessage({
      conversationId: 'conv-2',
      messageId: 'assistant-stream',
      content: 'partial',
      metadata: { model: 'coverage' },
    })
  );
  state = dashboardChatReducer(
    state,
    upsertStreamingAssistantMessage({
      conversationId: 'conv-2',
      messageId: 'assistant-stream',
      content: 'final',
      metadata: { usage: { total_tokens: 4 } },
    })
  );
  summary.redux +=
    state.conversations['conv-2']?.messages.find((message) => message.id === 'assistant-stream')
      ?.content === 'final'
      ? 1
      : 0;

  state = dashboardChatReducer(
    state,
    setConversationVoiceSummary({ conversationId: 'conv-2', summary: 'voice summary' })
  );
  summary.redux += state.conversations['conv-2']?.voiceSummary === 'voice summary' ? 1 : 0;

  state = dashboardChatReducer(
    state,
    addDashboardStreamEvent({
      conversationId: 'conv-2',
      event: {
        id: 'event-thinking',
        eventType: 'thinking',
        content: '```json\n{"tool_calls":[{"name":"lookup"}],"reasoning":"Only reasoning"}\n```',
      },
    })
  );
  state = dashboardChatReducer(
    state,
    addDashboardStreamEvent({
      conversationId: 'conv-2',
      event: {
        id: 'event-tool',
        eventType: 'tool_execution_complete',
        content: '{"result":{"tool_name":"lookup"}}',
      },
    })
  );
  state = dashboardChatReducer(
    state,
    addDashboardStreamEvent({
      conversationId: 'conv-2',
      event: { eventType: 'thinking', content: '' },
    })
  );
  summary.redux += state.conversations['conv-2']?.messages.some((m) => m.role === 'stream-event')
    ? 1
    : 0;

  state = dashboardChatReducer(
    state,
    upsertDashboardFlowProgressEvent({
      conversationId: 'conv-2',
      executionId: 'exec-1',
      flowStatus: 'running',
      progress: { percentage: 25 },
      displayEvent: {
        id: 'step-1',
        title: 'Started',
        status: 'running',
        timestamp: now,
        raw: { executionId: 'exec-1' },
      },
    })
  );
  state = dashboardChatReducer(
    state,
    upsertDashboardFlowProgressEvent({
      conversationId: 'conv-2',
      executionId: 'exec-1',
      flowStatus: 'completed',
      displayEvent: {
        id: 'step-1',
        title: 'Completed',
        status: 'completed',
        timestamp: now,
      },
    })
  );
  const flowProgress = state.conversations['conv-2']?.messages.find(
    (m) => m.model === 'flow-progress'
  );
  summary.redux += flowProgress?.metadata?.steps?.[0]?.title === 'Completed' ? 1 : 0;

  state = dashboardChatReducer(
    state,
    setConversationStatus({ conversationId: 'conv-2', status: 'loading' })
  );
  state = dashboardChatReducer(state, setActiveConversation('conv-2'));
  state = dashboardChatReducer(state, setActiveConversation(null));
  summary.redux += state.activeConversationId === null ? 1 : 0;

  state = dashboardChatReducer(state, {
    type: 'dashboardChat/sendMessage/fulfilled',
    payload: {
      conversationId: 'conv-2',
      agentMessage: {
        id: 'assistant-stream',
        role: 'assistant',
        content: 'fulfilled',
        createdAt: now,
      },
    },
  });
  state = dashboardChatReducer(state, {
    type: 'dashboardChat/sendMessage/fulfilled',
    payload: {
      conversationId: 'conv-2',
      agentMessage: { id: 'assistant-new', role: 'assistant', content: 'new', createdAt: now },
    },
  });
  summary.redux += state.conversations['conv-2']?.status === 'succeeded' ? 1 : 0;

  state = dashboardChatReducer(state, {
    type: 'dashboardChat/sendMessage/rejected',
    payload: { conversationId: 'conv-2', agentMessageId: 'empty-stream', error: 'Failed request' },
    meta: { arg: { conversationId: 'conv-2' } },
    error: { message: 'fallback' },
  });
  state = dashboardChatReducer(state, {
    type: 'dashboardChat/sendMessage/rejected',
    payload: { conversationId: 'conv-2', agentMessageId: 'assistant-new', error: null },
    meta: { arg: { conversationId: 'conv-2' }, aborted: true },
  });
  summary.redux += state.conversations['conv-2']?.status === 'idle' ? 1 : 0;

  state = dashboardChatReducer(state, clearConversation({ conversationId: 'conv-2' }));
  state = dashboardChatReducer(state, clearConversation({}));
  summary.redux += !state.conversations['conv-2'] ? 1 : 0;

  const thunkStore = configureStore({
    reducer: {
      dashboardChat: dashboardChatReducer,
      auth: (
        authState = {
          token: 'e2e-agent-chat-deep-token',
          refreshToken: 'refresh',
          expiresAt: futureExpiry,
          user: { id: 'coverage-user' },
        }
      ) => authState,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });
  setApiClientStore(thunkStore);

  const fulfilled = await thunkStore.dispatch(
    sendDashboardMessage({
      conversationId: 'thunk-conversation',
      message: 'Use /ACCOUNT_ID for coverage',
      displayMessage: 'Use /ACCOUNT_ID for coverage',
      provider: 'openai',
      model: 'coverage-model',
      databaseId: 'db-coverage',
      vectordbCollections: ['col-coverage'],
      toolCategories: ['search', ''],
      allowedTools: ['coverage_lookup'],
      webSearchEnabled: true,
      maxIterations: '3',
      timeout: '9',
      vaultKeys: ['ACCOUNT_ID'],
      voiceMode: true,
    })
  );
  const blank = await thunkStore.dispatch(
    sendDashboardMessage({
      conversationId: 'blank-conversation',
      message: '   ',
      model: 'coverage-model',
    })
  );
  const missingModel = await thunkStore.dispatch(
    sendDashboardMessage({ conversationId: 'missing-model-conversation', message: 'hello' })
  );

  summary.redux += fulfilled.type.endsWith('/fulfilled') ? 1 : 0;
  summary.redux += blank.type.endsWith('/rejected') ? 1 : 0;
  summary.redux += missingModel.type.endsWith('/rejected') ? 1 : 0;
}

function EditorHarness() {
  const editorRef = useRef(null);
  const [value, setValue] = useState('Ask /ACCOUNT_ID and {{CUSTOMER_ID}}');
  const [pastes, setPastes] = useState(0);

  useEffect(() => {
    const editor = editorRef.current?.getEditor?.();
    editor?.update(() => {
      const root = $getRoot();
      root.clear();
      const paragraph = $createParagraphNode();
      paragraph.append($createTextNode('Mention @ada and /ACCOUNT_ID'));
      root.append(paragraph);
      paragraph.selectEnd();
    });
    editorRef.current?.focus?.();
    window.setTimeout(() => editorRef.current?.clear?.(), 20);
  }, []);

  return (
    <div className="h-28">
      <CustomMentionsEditor
        ref={editorRef}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.preventDefault();
        }}
        onFilePaste={() => setPastes((count) => count + 1)}
        placeholder={`Coverage editor ${pastes}`}
        mentionData={[
          { id: 'ACCOUNT_ID', value: 'ACCOUNT_ID', display: 'ACCOUNT_ID' },
          { id: 'CUSTOMER_ID', value: 'CUSTOMER_ID', display: 'CUSTOMER_ID' },
        ]}
        mentionTriggers={['/', '{{']}
        menuHeader="Coverage variables"
        onVaultCreated={noop}
        testId="coverage-mentions-editor"
      />
    </div>
  );
}

function AgentsScenario() {
  const agents = [sampleAgent, publicAgent];
  const [search, setSearch] = useState('coverage');
  const [view, setView] = useState('grid');
  const statChipClass = (filter) =>
    cn(
      'inline-flex rounded-md px-2 py-1',
      filter === 'active' ? 'bg-primary/10 text-primary' : 'text-muted-foreground'
    );

  return (
    <div>
      <AgentActions agent={sampleAgent} isSelected />
      <AgentCard agent={sampleAgent} isSelected onSelect={noop} />
      <AgentListRow agent={publicAgent} onSelect={noop} />
      <AgentsListView
        hasAgents={false}
        searchQuery=""
        setSearchQuery={setSearch}
        statFilter={null}
        statChipClass={statChipClass}
        toggleStatFilter={noop}
        total={0}
        activeN={0}
        disabledN={0}
        publicN={0}
        privateN={0}
        filteredAgents={[]}
        view="grid"
        onViewChange={setView}
        selectedAgentId={null}
        onSelectAgent={noop}
        onCreateAgent={noop}
      />
      <AgentsListView
        hasAgents
        searchQuery={search}
        setSearchQuery={setSearch}
        statFilter="active"
        statChipClass={statChipClass}
        toggleStatFilter={noop}
        total={2}
        activeN={1}
        disabledN={1}
        publicN={1}
        privateN={1}
        filteredAgents={[]}
        view={view}
        onViewChange={setView}
        selectedAgentId={sampleAgent.id}
        onSelectAgent={noop}
        onCreateAgent={noop}
      />
      <AgentsListView
        hasAgents
        searchQuery=""
        setSearchQuery={setSearch}
        statFilter={null}
        statChipClass={statChipClass}
        toggleStatFilter={noop}
        total={2}
        activeN={1}
        disabledN={1}
        publicN={1}
        privateN={1}
        filteredAgents={agents}
        view="list"
        onViewChange={setView}
        selectedAgentId={publicAgent.id}
        onSelectAgent={noop}
        onCreateAgent={noop}
      />
    </div>
  );
}

function StatusScenario() {
  const longContent = Array.from({ length: 12 }, (_, index) => `line ${index + 1}`).join('\n');
  const flowSteps = [
    {
      id: 'flow-complete',
      title: 'Completed agent call',
      nodeId: 'node-agent',
      nodeType: 'agent_call',
      status: 'completed',
      content: 'Agent call completed',
      nodeInput: { prompt: 'Input prompt' },
      nodeOutput: { output: { ok: true } },
    },
    {
      id: 'flow-notification',
      title: 'Notify owner',
      nodeType: 'notification',
      status: 'running',
      isNotification: true,
      content: 'Notification sent',
    },
    {
      id: 'flow-api',
      title: 'Call coverage API',
      nodeType: 'api_call',
      status: 'running',
      content: 'API call in progress',
    },
    {
      id: 'flow-cron',
      title: 'Schedule follow up',
      nodeType: 'cron',
      status: 'pending',
      content: 'Cron trigger pending',
    },
    {
      id: 'flow-domain',
      title: 'Domain notification',
      nodeType: 'domain',
      group: 'domain',
      status: 'completed',
      content: 'Domain event complete',
    },
    {
      id: 'flow-approval',
      title: 'Awaiting approval',
      nodeId: 'node-approval',
      executionId: 'exec-flow',
      nodeType: 'human_approval',
      eventType: 'approval_requested',
      status: 'pending',
      content: 'Approval required',
    },
    {
      id: 'flow-failed',
      title: 'Failed code block',
      nodeType: 'code_block',
      status: 'failed',
      content: 'Failure output',
      nodeOutput: { error: 'boom' },
    },
  ];

  const flowGenerationEvents = [
    { event: { action: 'request_validated', details: {} } },
    {
      event: { action: 'candidate_nodes_selected', details: { types: ['agent', 'notification'] } },
    },
    {
      event: {
        action: 'builder_output_nodes_summarized',
        details: { count: 2, nodes: [{ name: 'Agent' }, { name: 'Notify' }] },
      },
    },
    { event: { action: 'flow_normalized', details: { nodes: 2 } } },
    {
      event: {
        action: 'create_flow_completed',
        type: 'done',
        details: { flow_id: 'flow-created', name: 'Created Coverage Flow' },
      },
      status: { flow_status: 'completed' },
    },
  ];

  return (
    <div>
      <ChatStatusAccordion
        steps={[
          { id: 'reason-1', content: longContent },
          { id: 'reason-2', content: 'Short reason' },
        ]}
        eventType={VITAL_EVENTS_GROUPS.REASONING}
        defaultOpen
        isStreaming
      />
      <ChatStatusAccordion
        steps={[
          { id: 'tool-1', title: 'coverage_lookup', content: '```json\n{"rows":[1,2]}\n```' },
          { id: 'tool-2', title: 'coverage_write', content: longContent },
        ]}
        eventType={VITAL_EVENTS_GROUPS.TOOL_CALL}
        defaultOpen
        isStreaming
      />
      <ChatStatusAccordion
        steps={flowSteps}
        eventType={VITAL_EVENTS_GROUPS.FLOW_PROGRESS}
        progress={{ percentage: 75 }}
        flowStatus="failed"
        approvalControls={{
          awaitingApproval: { nodeId: 'node-approval', executionId: 'exec-flow' },
          disabled: false,
          onApprove: noop,
          onReject: noop,
        }}
        onFlowStepOpen={noop}
      />
      <ChatStatusAccordion
        steps={[
          {
            id: 'pulse-1',
            title: 'Read files',
            icon: 'fileSearch',
            tone: 'ok',
            status: 'completed',
            content: 'Read coverage files',
            pulseMetaDetails: ['files: 4', 'mode: deterministic'],
            pulseMetaFiles: [{ path: 'src/components/agent/AgentChatSidebar.jsx' }],
          },
          {
            id: 'pulse-2',
            title: 'Run command',
            icon: 'terminal',
            tone: 'warn',
            status: 'running',
          },
        ]}
        eventType={VITAL_EVENTS_GROUPS.PULSE_TIMELINE}
        pulseStatus="running"
        defaultOpen
      />
      <ChatStatusAccordion
        steps={[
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
            content: 'queued for runner',
          },
          {
            id: 'pulse-runner',
            title: 'Runner claimed pulse-runner-3',
            pulseKind: 'milestone',
            pulseIcon: 'cpu',
            status: 'completed',
            pulseTime: '09:00:02',
            content: 'pulse-runner-3 accepted',
          },
          {
            id: 'pulse-plan',
            title: 'Plan updates',
            icon: 'listChecks',
            pulseKind: 'plan',
            status: 'completed',
            content: 'Plan complete',
            pulseTodos: [
              { content: 'Read file', status: 'completed' },
              { content: 'Patch test', status: 'cancelled' },
            ],
          },
          {
            id: 'pulse-edit',
            title: 'Apply edits',
            icon: 'pencilLine',
            pulseKind: 'edit',
            status: 'cancelled',
            content: 'Edit skipped',
          },
        ]}
        eventType={VITAL_EVENTS_GROUPS.PULSE_TIMELINE}
        pulseStatus="completed"
        defaultOpen
      />
      <FlowGenerationProgress events={[]} isStreaming />
      <FlowGenerationProgress events={[{ event: { type: 'started' } }]} isStreaming />
      <FlowGenerationProgress events={flowGenerationEvents} onExecute={noop} />
      <FlowGenerationProgress
        events={[
          {
            event: {
              type: 'error',
              error: {
                code: 'PROMPT_INJECTION_DETECTED',
                message: 'Prompt rejected',
                retryable: false,
              },
            },
          },
        ]}
      />
      <FlowGenerationProgress
        events={[
          {
            type: 'error',
            message: { metadata: { error_code: 'FLOW_CREATION_ESCALATED' }, content: 'Escalated' },
            status: { flow_status: 'failed' },
          },
        ]}
      />
    </div>
  );
}

function FileScenario() {
  const sentRefId = fileRegistry.register(sampleTextFile, 'sent-coverage-file');
  const thumbnails = [
    {
      file: sampleImageFile,
      fileObj: {
        id: 'image-file',
        name: 'coverage.png',
        size: 512,
        type: 'image/png',
        status: 'uploaded',
        data: transparentPng,
      },
    },
    {
      fileObj: {
        id: 'pdf-file',
        name: 'coverage.pdf',
        size: 2048,
        type: 'application/pdf',
        status: 'uploading',
        progress: 42,
      },
    },
    {
      fileObj: {
        id: 'text-file',
        name: 'coverage.txt',
        size: 128,
        type: 'text/plain',
        status: 'error',
        error: 'Parse failed',
        data: 'data:text/plain;base64,Y292ZXJhZ2U=',
      },
    },
    {
      fileObj: {
        id: 'doc-file',
        name: 'coverage.doc',
        size: 128,
        type: 'application/msword',
        status: 'completed',
      },
    },
    {
      fileObj: {
        id: 'sent-file',
        name: 'sent.txt',
        size: 128,
        type: 'text/plain',
        status: 'completed',
        fileRefId: sentRefId,
      },
    },
  ];

  return (
    <div>
      <div className="flex gap-2">
        {thumbnails.map((item) => (
          <FilePreviewThumbnail
            key={item.fileObj.id}
            file={item.file}
            fileObj={item.fileObj}
            onRemove={item.fileObj.id === 'sent-file' ? undefined : noop}
            showCheckbox
            isChecked={item.fileObj.id === 'image-file'}
            onCheckedChange={noop}
          />
        ))}
      </div>
      <FileMessageBubble
        fileAttachment={{
          name: 'image.png',
          size: 600,
          type: 'image/png',
          preview: transparentPng,
          uploadStatus: 'completed',
        }}
        onClick={noop}
      />
      <FileMessageBubble
        fileAttachment={{
          name: 'uploading.pdf',
          size: 2 * 1024 * 1024,
          type: 'application/pdf',
          uploadStatus: 'uploading',
          uploadProgress: 66,
        }}
      />
      <FileMessageBubble
        fileAttachment={{
          name: 'document.docx',
          size: 512,
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          uploadStatus: 'idle',
        }}
      />
      <FileMessageBubble fileAttachment={null} />
    </div>
  );
}

function ChatAndNodeScenario() {
  const allMessages = [
    sampleMessages[0],
    { ...sampleMessages[1], model: 'flow-notification', data: 'Flow notice one' },
    { id: 'flow-two', sender: 'agent', model: 'flow', data: 'Flow notice two' },
    { id: 'agent-final', sender: 'agent', model: 'coverage-model', data: 'Final answer' },
  ];

  const nodeOutput = {
    success: true,
    status: 'success',
    metrics: {
      violations_count: 2,
      violation_rate_pct: 75.5,
      fps: 30,
      total_frames: 120,
      violation_frames: 6,
      resolution: '1920x1080',
      violation_classes_detected: ['hardhat', 'vest'],
    },
    artifact_path: '/tmp/coverage-output.png',
    uploaded_count: 2,
    upload_summary: ['one', 'two'],
    batch_id: 'batch-coverage',
    image_data_dir_relative: 'outputs/images',
    image_data_dir: '/tmp/outputs/images',
    inference_status: 'success',
    adaptive_card: {
      body: [
        { type: 'TextBlock', text: 'Coverage notification', weight: 'Bolder', size: 'Large' },
        { type: 'FactSet', facts: [{ title: 'Status', value: 'Ready' }] },
        { type: 'Container', items: [{ type: 'TextBlock', text: 'Nested item' }] },
      ],
    },
    panels: [
      { type: 'chart_image', title: 'Chart', artifact_path: '/tmp/chart.png' },
      {
        type: 'table',
        title: 'Rows',
        columns: ['name', { key: 'value', label: 'Value' }],
        rows: [['A', 1], { name: 'B', value: 2 }],
      },
      {
        type: 'metric_group',
        title: 'Metrics',
        metrics: { accuracy: { value: 0.93, unit: '%' }, rows: 2 },
      },
      { type: 'text', title: 'Summary', body: 'Coverage panel rendered.' },
      { type: 'unknown', title: 'Raw', value: { ok: true } },
    ],
  };

  return (
    <div>
      <MessageActionBar
        message={sampleMessages[0]}
        isAgentMessage={false}
        onEdit={noop}
        allMessages={allMessages}
        fileAttachments={[sampleFileAttachment]}
        agentName="Coverage Agent"
      />
      <MessageActionBar
        message={{ id: 'flow-two', model: 'flow', data: 'Flow notice two' }}
        isAgentMessage
        onRetry={noop}
        allMessages={allMessages}
        agentName="Coverage Agent"
      />
      <MessageActionBar message={{ id: 'error-message', error: true }} isAgentMessage />
      <FlowNodeResultCard
        nodeOutput={nodeOutput}
        nodeName="Safety Inference"
        nodeType="ml_notebook"
        executionId="exec-node-123456"
      />
      <FlowNodeResultCard
        nodeOutput={{
          success: false,
          inference_status: 'failed',
          artifact_path: 'data://video-output',
          media_type: 'video',
          metrics: { violation_rate_pct: 0 },
        }}
        nodeName="Failed Video Node"
        nodeType="display_media"
        executionId="exec-node-failed"
      />
    </div>
  );
}

function ContextScenario() {
  return (
    <div>
      <AgentContextCard
        sources={contextSources}
        activeSourceId="uploaded"
        selectedFileIds={['ctx-upload-pdf']}
        onSourceChange={noop}
        onToggleFile={noop}
      />
      <ContextChipStrip
        files={[contextSources[0].files[0], contextSources[1].files[0]]}
        onRemove={noop}
      />
      <AgentContextCard sources={[]} />
    </div>
  );
}

function SidebarScenario() {
  const [tab, setTab] = useState('chat');
  return (
    <div className="grid grid-cols-2 gap-4">
      <AgentChatSidebar
        agent={sampleAgent}
        activeTab={tab}
        onActiveTabChange={setTab}
        onClose={noop}
      />
      <AgentChatSidebar
        agent={flowAgent}
        executeAgent={executeAgent}
        activeTab="execute"
        onActiveTabChange={setTab}
        enableExecuteTab
        selectedNode={sampleNode}
        currentExecutingNode={sampleNode}
        handleUpdateNode={noop}
        onGeneratedFlowExecute={noop}
        flowContext={{
          selectedNode: sampleNode,
          currentExecutingNode: sampleNode,
          flowVariables: [{ name: 'Required', required: true, value: 'ready' }],
          onUpdateNode: noop,
        }}
      />
    </div>
  );
}

async function exerciseReactScenarios(summary) {
  await renderScenario(summary, 'agents-list-card-actions', <AgentsScenario />, {
    interact: async (host) => {
      click(host.querySelector('[data-testid="agent-options-agent-deep"]'));
      await wait(5);
      click(document.body.querySelector('[data-testid="agent-edit-agent-deep"]'));
      click(host.querySelector('[data-testid="agent-options-agent-public"]'));
      await wait(5);
      click(document.body.querySelector('[data-testid="agent-publish-agent-public"]'));
      await wait(5);
      clickByText('Publish');
      click(host.querySelector('[data-testid="agents-view-list"]'));
      click(host.querySelector('[data-testid="agents-filter-active"]'));
      changeInput(host.querySelector('[data-testid="agents-search-input"]'), 'updated');
      click(host.querySelector('[data-testid="create-agent-button"]'));
      keydown(host.querySelector('[data-testid="agent-card-agent-deep"]'), 'Enter');
      keydown(host.querySelector('[data-testid="agent-row-agent-public"]'), ' ');
    },
  });

  await renderScenario(summary, 'context-cards', <ContextScenario />, {
    interact: async (host) => {
      host.querySelectorAll('button').forEach((button) => click(button));
    },
  });

  await renderScenario(summary, 'status-and-flow-generation', <StatusScenario />, {
    interact: async (host) => {
      host.querySelectorAll('button').forEach((button) => click(button));
      await wait(5);
      document.body.querySelectorAll('button').forEach((button) => click(button));
    },
    waitMs: 80,
  });

  await renderScenario(summary, 'file-previews-and-bubbles', <FileScenario />, {
    interact: async (host) => {
      host.querySelectorAll('[data-testid="file-thumbnail-card"]').forEach((card) => {
        card.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, view: window }));
      });
      await wait(10);
      click(host.querySelector('[aria-label="File actions"]'));
      await wait(10);
      clickByText('Download file');
      click(host.querySelector('[aria-label="File actions"]'));
      await wait(10);
      clickByText('Save to Knowledge Hub');
      await wait(20);
      click(document.body.querySelector('[data-testid="kb-hub-item-db-coverage"]'));
      const img = host.querySelector('img');
      img?.dispatchEvent(new Event('error', { bubbles: true }));
      click(host.querySelector('[role="button"]'));
      keydown(host.querySelector('[role="button"]'), 'Enter');
    },
    waitMs: 80,
  });

  await renderScenario(summary, 'chat-actions-and-node-results', <ChatAndNodeScenario />, {
    interact: async (host) => {
      host
        .querySelectorAll('[data-testid="message-action-copy"]')
        .forEach((button) => click(button));
      host
        .querySelectorAll('[data-testid="message-action-edit"]')
        .forEach((button) => click(button));
      host
        .querySelectorAll('[data-testid="message-action-retry"]')
        .forEach((button) => click(button));
      host
        .querySelectorAll('[data-testid="message-action-download"]')
        .forEach((button) => click(button));
      click(host.querySelector('[aria-label="File actions"]'));
      await wait(10);
      clickByText('Save all to Knowledge Hub');
      await wait(20);
      click(document.body.querySelector('[data-testid="kb-hub-item-db-coverage"]'));
      click(host.querySelector('button'));
    },
    waitMs: 80,
  });

  await renderScenario(summary, 'custom-mentions-editor', <EditorHarness />, {
    interact: async (host) => {
      const editable = host.querySelector('[data-testid="coverage-mentions-editor"]');
      editable?.focus();
      keydown(editable, 'Enter');
      keydown(editable, 'Escape');
      const pasteEvent = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(pasteEvent, 'clipboardData', {
        configurable: true,
        value: {
          files: [sampleTextFile],
          items: [{ kind: 'file', getAsFile: () => sampleTextFile }],
        },
      });
      editable?.dispatchEvent(pasteEvent);
    },
    waitMs: 120,
  });

  await renderScenario(summary, 'agent-chat-sidebar', <SidebarScenario />, {
    interact: async (host) => {
      clickByText('Draft a fix');
      click(host.querySelector('[aria-label="Switch context source"]'));
      await wait(20);
      const resizeHandle = host.querySelector('[aria-label="Drag to resize chat input"]');
      resizeHandle?.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientY: 360, view: window })
      );
      document.dispatchEvent(
        new MouseEvent('mousemove', { bubbles: true, cancelable: true, clientY: 300, view: window })
      );
      document.dispatchEvent(
        new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window })
      );
      const dropZone = host.querySelector('[data-testid="chat-drop-zone"]');
      const rejectedFile = new File(['not allowed'], 'coverage.exe', {
        type: 'application/x-msdownload',
      });
      dispatchDragEvent(dropZone, 'dragenter', [rejectedFile]);
      dispatchDragEvent(dropZone, 'dragover', [rejectedFile]);
      dispatchDragEvent(dropZone, 'drop', [rejectedFile]);
      await wait(30);
      click(host.querySelector('[aria-label="Dismiss error"]'));
      host.querySelectorAll('button').forEach((button, index) => {
        if (index < 12) click(button);
      });
    },
    waitMs: 120,
  });
}

export async function exerciseAgentChatDeepCoverage() {
  installBrowserMocks();

  const summary = {
    modules: TARGET_MODULES.length,
    mounted: 0,
    utilities: 0,
    redux: 0,
    failed: [],
  };

  await exerciseUtilities(summary);
  await exerciseDashboardRedux(summary);
  await exerciseReactScenarios(summary);

  return summary;
}
