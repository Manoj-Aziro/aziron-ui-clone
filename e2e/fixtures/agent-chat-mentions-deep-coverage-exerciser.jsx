/* global ClipboardEvent, DataTransfer, Event, File, FormData, HTMLAnchorElement, HTMLCanvasElement, HTMLMediaElement, IntersectionObserver, KeyboardEvent, MouseEvent, NodeFilter, ResizeObserver, document, localStorage, navigator, sessionStorage, window */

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

import AgentChatSidebar from '/src/components/agent/AgentChatSidebar.jsx';
import { extractReasoning, groupImportantEvents } from '/src/components/agent/utils-sec.js';
import { CustomMentionsEditor } from '/src/components/agent/CustomMentionsEditor.jsx';

const TARGET_MODULES = [
  'src/components/agent/AgentChatSidebar.jsx',
  'src/components/agent/CustomMentionsEditor.jsx',
];

const now = '2026-06-18T09:00:00.000Z';
const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const noop = () => {};
const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));

const vaultMentions = [
  { id: 'ACCOUNT_ID', value: 'ACCOUNT_ID', display: 'ACCOUNT_ID' },
  { id: 'CUSTOMER_ID', value: 'CUSTOMER_ID', display: 'CUSTOMER_ID' },
];

const sampleAgent = {
  id: 'agent-mentions',
  name: 'Mentions Coverage Agent',
  description: 'Deterministic mentions coverage agent',
  provider: 'openai',
  model: 'gpt-4o-mentions-coverage',
  status: 'active',
  visibility: 'private',
  quick_prompts: [
    { label: 'Known vault', prompt: 'Summarize {{ACCOUNT_ID}} for /CUSTOMER_ID' },
    { label: 'Missing vault', prompt: 'Use {{MISSING_ONE}} and /MISSING_TWO' },
  ],
  isFlow: false,
  is_owned_by_me: true,
  can_save_kb: true,
  database_ids: ['db-coverage'],
  vectordb_collections: ['col-coverage'],
  contexts: [{ id: 'ctx-1', name: 'Coverage Context' }],
  created_at: now,
};

const flowAgent = {
  ...sampleAgent,
  id: 'flow-mentions',
  name: 'Mentions Flow Agent',
  isFlow: true,
  flowChatMode: 'create',
  quick_prompts: [{ label: 'Flow prompt', prompt: 'Create flow with {{ACCOUNT_ID}}' }],
};

const executeAgent = {
  ...flowAgent,
  id: 'flow-mentions-execute',
  name: 'Mentions Flow Execute Agent',
  flowChatMode: 'execute',
};

const sampleNode = {
  id: 'node-mentions',
  type: 'agent',
  position: { x: 0, y: 0 },
  data: { label: 'Mentions Node', nodeType: 'agent', prompt: 'Use deterministic mentions' },
};

const sampleFlow = {
  id: 'flow-mentions',
  name: 'Mentions Coverage Flow',
  nodes: [sampleNode],
  edges: [],
};

const completedUpload = {
  id: 'upload-mentions',
  name: 'mentions.txt',
  size: 512,
  type: 'text/plain',
  status: 'completed',
  progress: 100,
  fileMetadataId: 'file-meta-mentions',
  data: 'data:text/plain;base64,bWVudGlvbnM=',
};

const contextFile = {
  id: 'ctx-upload-pdf',
  name: 'Coverage Context.pdf',
  type: 'application/pdf',
  extension: 'pdf',
  sourceId: 'uploaded',
};

const sampleMessages = [
  {
    id: 'msg-user-mentions',
    sender: 'user',
    role: 'user',
    data: 'Run the mentions coverage scenario',
    content: 'Run the mentions coverage scenario',
    created_at: now,
    fileAttachments: [completedUpload],
  },
  {
    id: 'msg-thinking-mentions',
    sender: 'agent',
    model: 'stream-event',
    data: '```json\n{"reasoning":"Thinking through mentions"}\n```',
    content: 'Thinking through mentions',
    metadata: { eventType: 'thinking', timestamp: now },
  },
  {
    id: 'msg-tool-start-mentions',
    sender: 'agent',
    model: 'stream-event',
    data: '{"tool_name":"mentions_lookup"}',
    content: '{"tool_name":"mentions_lookup"}',
    metadata: { eventType: 'tool_execution_start', tool_name: 'mentions_lookup', timestamp: now },
  },
  {
    id: 'msg-tool-complete-mentions',
    sender: 'agent',
    model: 'stream-event',
    data: 'not-json tool output',
    content: 'not-json tool output',
    metadata: { eventType: 'tool_execution_complete', tool_name: 'mentions_lookup', timestamp: now },
  },
  {
    id: 'msg-answer-mentions',
    sender: 'agent',
    role: 'assistant',
    model: 'coverage-model',
    data: 'Mentions answer with {{ACCOUNT_ID}}',
    content: 'Mentions answer with {{ACCOUNT_ID}}',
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
        <div data-agent-chat-mentions-error>
          {String(this.state.error?.message || this.state.error)}
        </div>
      );
    }
    return this.props.children;
  }
}

function createCoverageState(options = {}) {
  const agentState = {
    messages: options.messages ?? [],
    currentQuery: options.currentQuery ?? '',
    conversationId: options.conversationId ?? 'conversation-active',
    status: options.status ?? 'idle',
    uploadedFiles: options.uploadedFiles ?? [],
    activeContextSourceId: options.activeContextSourceId ?? null,
    selectedContextFiles: options.selectedContextFiles ?? [],
    fileUploadError: options.fileUploadError ?? null,
  };

  const flowState = {
    messages: options.flowMessages ?? [],
    currentQuery: options.flowCurrentQuery ?? '',
    conversationId: 'flow-conversation-active',
    status: options.flowStatus ?? 'idle',
    uploadedFiles: [],
    flowExecution: {
      executionId: 'exec-mentions',
      flowStatus: 'running',
      awaitingApproval: options.awaitingApproval ?? null,
      nodeDetails: {
        'approval-node': { nodeType: 'human_approval', name: 'Approval Node' },
      },
      flowGenerationEvents: options.flowGenerationEvents ?? [],
      approvalActionPending: options.approvalActionPending ?? null,
    },
  };

  return {
    auth: {
      isAuthenticated: true,
      token: 'e2e-agent-chat-mentions-token',
      refreshToken: 'e2e-agent-chat-mentions-refresh',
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
        [sampleAgent.id]: agentState,
      },
    },
    flowChat: {
      chats: {
        [flowAgent.id]: flowState,
        [executeAgent.id]: {
          messages: [],
          currentQuery: '',
          conversationId: 'flow-execute-conversation',
          status: 'idle',
          uploadedFiles: [],
        },
      },
    },
    flowBuilder: {
      activeFlowId: sampleFlow.id,
      selectedNode: sampleNode,
      pageMode: 'edit',
      isFlowHydrationLoading: false,
      hasUnsavedChanges: false,
      flowMetadata: { name: sampleFlow.name },
    },
    createAgent: { toolsCat: {} },
    kHub: {
      tableData: [],
      resourcesData: [],
      selectedHubs: ['db-coverage'],
      cloudConnections: [],
      cloudFiles: [],
    },
  };
}

function createCoverageStore(options) {
  return configureStore({
    reducer: rootReducer,
    preloadedState: createCoverageState(options),
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });
}

function CoverageProviders({ children, route = '/agents/agent-mentions', stateOptions = {} }) {
  const store = useMemo(() => createCoverageStore(stateOptions), [stateOptions]);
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
    window.__agentChatMentionsStore = store;
  }, [store]);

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

  const flowContextValue = useMemo(() => {
    const flowContext = {
      flowId: sampleFlow.id,
      flow: sampleFlow,
      nodes: sampleFlow.nodes,
      edges: sampleFlow.edges,
      selectedNode: sampleNode,
      currentExecutingNode: sampleNode,
      flowVariables: [
        { id: 'missing-required', name: 'Missing Required', required: true, value: '' },
        { id: 'filled-required', name: 'Filled Required', required: true, value: 'ready' },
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

function DirectMentionsHarness() {
  const [value, setValue] = useState('Ask {{ACCOUNT_ID}} and /CUSTOMER_ID now');
  const ref = useRef(null);

  useEffect(() => {
    window.__mentionsDeepEvents = {
      changes: [],
      files: [],
      keys: [],
      vaults: [],
    };
    window.__mentionsDeepControls = {
      setValue,
      focus: () => ref.current?.focus(),
      clear: () => ref.current?.clear(),
      getEditor: () => ref.current?.getEditor?.(),
    };
  }, []);

  return (
    <div className="h-[180px] w-[620px] border border-border">
      <CustomMentionsEditor
        ref={ref}
        testId="mentions-direct-editor"
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          window.__mentionsDeepEvents?.changes.push(next);
          setValue(next);
        }}
        onKeyDown={(event) => {
          window.__mentionsDeepEvents?.keys.push({
            key: event.key,
            shiftKey: Boolean(event.shiftKey),
          });
        }}
        placeholder="Mention a user or vault"
        mentionData={vaultMentions}
        mentionTriggers={['/', '{{']}
        menuHeader="Coverage Vaults"
        onFilePaste={(file) => {
          window.__mentionsDeepEvents?.files.push({
            name: file.name,
            size: file.size,
            type: file.type,
          });
        }}
        onVaultCreated={(vault) => {
          window.__mentionsDeepEvents?.vaults.push(vault);
        }}
      />
    </div>
  );
}

function DisabledMentionsHarness() {
  return (
    <div className="h-[120px] w-[420px] border border-border">
      <CustomMentionsEditor
        testId="mentions-disabled-editor"
        value=""
        onChange={noop}
        placeholder="Disabled mentions editor"
        disabled
        mentionData={[]}
      />
    </div>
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
      constructor(callback) {
        this.callback = callback;
      }
      observe(target) {
        this.callback?.([{ isIntersecting: true, target }]);
      }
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

const mouseDown = (el) => {
  if (!el) return false;
  el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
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

const buttonByText = (text, root = document.body) =>
  Array.from(root.querySelectorAll('button')).find((button) =>
    button.textContent?.toLowerCase().includes(text.toLowerCase())
  );

const buttonByLabel = (label, root = document.body) =>
  Array.from(root.querySelectorAll('button')).find(
    (button) => button.getAttribute('aria-label') === label
  );

const optionByText = (text, root = document.body) =>
  Array.from(root.querySelectorAll('[role="option"], button, label')).find((el) =>
    el.textContent?.toLowerCase().includes(text.toLowerCase())
  );

async function waitFor(predicate, timeoutMs = 1200) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const value = predicate();
    if (value) return value;
    await wait(25);
  }
  return null;
}

function insertText(editable, text) {
  editable?.focus();
  if (document.execCommand) {
    document.execCommand('insertText', false, text);
  }
  editable?.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
}

function dispatchPasteFile(editable) {
  const pasted = new File(['pasted coverage'], 'pasted-mentions.txt', { type: 'text/plain' });
  const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
  const clipboardData =
    typeof DataTransfer === 'function'
      ? new DataTransfer()
      : {
          files: [pasted],
          items: [{ kind: 'file', getAsFile: () => pasted }],
        };

  if (typeof clipboardData.items?.add === 'function') {
    clipboardData.items.add(pasted);
  }

  Object.defineProperty(event, 'clipboardData', {
    configurable: true,
    value: clipboardData,
  });
  editable.dispatchEvent(event);
}

function firstTextNode(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if ((node.textContent || '').trim()) return node;
    node = walker.nextNode();
  }
  return null;
}

function setLexicalText(editor, text) {
  editor?.update(() => {
    const root = $getRoot();
    root.clear();
    const paragraph = $createParagraphNode();
    paragraph.append($createTextNode(text));
    root.append(paragraph);
    paragraph.selectEnd();
  });
}

async function renderScenario(summary, name, element, options = {}) {
  const host = document.createElement('div');
  host.dataset.agentChatMentionsCoverageHost = name;
  host.style.width = options.width || '1280px';
  host.style.minHeight = options.minHeight || '720px';
  document.body.appendChild(host);

  const root = createRoot(host);
  try {
    root.render(
      <CoverageProviders route={options.route} stateOptions={options.stateOptions}>
        {element}
      </CoverageProviders>
    );
    await wait(options.waitMs ?? 120);
    if (typeof options.interact === 'function') {
      await options.interact(host);
      await wait(options.waitAfterInteractMs ?? 80);
    }
    const boundaryError = host.querySelector('[data-agent-chat-mentions-error]');
    if (boundaryError) {
      summary.failed.push({ name, error: boundaryError.textContent || 'boundary error' });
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
    document
      .querySelectorAll('[role="dialog"], [data-radix-popper-content-wrapper]')
      .forEach((node) => node.remove());
  }
}

async function exerciseDirectMentionsEditor(summary) {
  await renderScenario(summary, 'direct-editor', <DirectMentionsHarness />, {
    interact: async (host) => {
      const editable = await waitFor(() => host.querySelector('[data-testid="mentions-direct-editor"]'));
      if (!editable) {
        summary.failed.push({ name: 'direct-editor', error: 'editor did not mount' });
        return;
      }

      summary.editor.mounted = true;
      summary.editor.interactions += 1;

      window.__mentionsDeepControls?.focus();
      window.__mentionsDeepControls?.setValue(
        'Repeat {{ACCOUNT_ID}} and {{ACCOUNT_ID}} plus /CUSTOMER_ID and /UNKNOWN'
      );
      await wait(160);
      summary.editor.interactions += 1;

      keydown(editable, 'Enter');
      keydown(editable, 'Enter', { shiftKey: true });
      summary.editor.keyEvents = window.__mentionsDeepEvents?.keys.length ?? 0;
      summary.editor.interactions += 1;

      const editor = window.__mentionsDeepControls?.getEditor?.();
      setLexicalText(editor, '@Ada');
      await wait(700);
      const adaButton = await waitFor(() => buttonByText('Ada Coverage'), 1000);
      summary.editor.userDropdownSeen = Boolean(adaButton);
      if (adaButton) {
        keydown(editable, 'ArrowDown');
        keydown(editable, 'ArrowUp');
        const dropdownScroller = document.body.querySelector('.overflow-y-auto');
        if (dropdownScroller) {
          dropdownScroller.scrollTop = dropdownScroller.scrollHeight;
          dropdownScroller.dispatchEvent(new Event('scroll', { bubbles: true }));
          await wait(180);
          summary.editor.loadMoreAttempted = true;
        }
        mouseDown(adaButton);
        await wait(120);
        const serializedText = editor
          ?.getEditorState()
          ?.read(() => $getRoot().getTextContent());
        summary.editor.userMentionText = serializedText || '';
        summary.editor.userSelected = true;
        summary.editor.interactions += 1;
      }

      setLexicalText(editor, '@Ada');
      await wait(180);
      const duplicateAdaButton = buttonByText('Ada Coverage');
      if (duplicateAdaButton) {
        mouseDown(duplicateAdaButton);
        await wait(80);
        summary.editor.duplicateUserAttempted = true;
        summary.editor.interactions += 1;
      }

      insertText(editable, ' @ spaced');
      await wait(80);
      keydown(editable, 'Escape');
      summary.editor.interactions += 1;

      dispatchPasteFile(editable);
      await wait(40);
      summary.editor.pastedFiles = window.__mentionsDeepEvents?.files.length ?? 0;
      if (summary.editor.pastedFiles > 0) {
        summary.editor.interactions += 1;
      }

      const selectableTextNode = firstTextNode(editable);
      if (selectableTextNode) {
        const selection = window.getSelection();
        const range = document.createRange();
        const text = selectableTextNode.textContent || '';
        range.setStart(selectableTextNode, 0);
        range.setEnd(selectableTextNode, Math.min(6, text.length));
        selection.removeAllRanges();
        selection.addRange(range);
        editable.dispatchEvent(new Event('mouseup', { bubbles: true }));
        document.dispatchEvent(new Event('selectionchange', { bubbles: true }));
        await wait(260);
      }

      const addToVault = buttonByText('Add to vault');
      if (click(addToVault)) {
        await wait(80);
        const keyInput = document.getElementById('vault-key-name');
        const valueInput = document.getElementById('vault-value');
        if (keyInput && valueInput) {
          keyInput.value = 'CREATED_SECRET';
          keyInput.dispatchEvent(new Event('input', { bubbles: true }));
          valueInput.value = 'selected coverage value';
          valueInput.dispatchEvent(new Event('input', { bubbles: true }));
          click(buttonByText('Add'));
          await wait(160);
          summary.editor.vaultDialogSubmitted = true;
          summary.editor.interactions += 1;
        }
      }

      window.__mentionsDeepControls?.clear();
      await wait(80);
      summary.editor.refCleared = true;
      summary.editor.changeEvents = window.__mentionsDeepEvents?.changes.length ?? 0;
      summary.editor.interactions += 1;
    },
  });

  await renderScenario(summary, 'disabled-editor', <DisabledMentionsHarness />, {
    minHeight: '160px',
    interact: async (host) => {
      const disabledEditor = host.querySelector('[data-testid="mentions-disabled-editor"]');
      summary.editor.disabledMounted = Boolean(disabledEditor);
      if (disabledEditor?.getAttribute('aria-disabled') === 'true') {
        summary.editor.interactions += 1;
      }
    },
  });
}

async function exerciseSidebar(summary) {
  await renderScenario(
    summary,
    'agent-sidebar',
    <AgentChatSidebar agent={sampleAgent} onClose={noop} />,
    {
      stateOptions: {
        messages: [],
        currentQuery: '',
        conversationId: 'conversation-active',
        selectedContextFiles: [],
      },
      interact: async (host) => {
        const input = await waitFor(() => host.querySelector('[data-testid="agent-chat-input"]'));
        if (!input) {
          summary.failed.push({ name: 'agent-sidebar', error: 'chat input did not mount' });
          return;
        }

        summary.sidebar.mounted = true;
        summary.sidebar.interactions += 1;

        const quickPrompts = Array.from(host.querySelectorAll('[data-testid="agent-quick-prompt"]'));
        quickPrompts.forEach((prompt) => {
          click(prompt);
          summary.sidebar.quickPrompts = (summary.sidebar.quickPrompts || 0) + 1;
          summary.sidebar.interactions += 1;
        });
        await wait(220);

        const switchSource = buttonByLabel('Switch context source', host);
        if (click(switchSource)) {
          await wait(60);
          click(optionByText('Coverage Knowledge', host));
          await wait(60);
          summary.sidebar.sourceSwitched = true;
          summary.sidebar.interactions += 1;
        }

        const metricsFile = optionByText('metrics.csv', host);
        if (click(metricsFile)) {
          await wait(80);
          summary.sidebar.contextFileToggled = true;
          summary.sidebar.interactions += 1;
        }

        const sourceSelector = buttonByLabel('Select chat data sources', host);
        if (click(sourceSelector)) {
          await wait(100);
          const dbLabel = optionByText('Coverage Knowledge');
          click(dbLabel);
          await wait(80);
          summary.sidebar.vectorDbToggled = true;
          summary.sidebar.interactions += 1;
        }

        const enhanceButton = host.querySelector('[data-testid="prompt-enhance-button"]');
        if (click(enhanceButton)) {
          await wait(220);
          summary.sidebar.enhanceClicked = true;
          summary.sidebar.interactions += 1;
        }

        input.focus();
        insertText(input, ' Send with {{ACCOUNT_ID}} and @ada.coverage@example.com');
        await wait(120);
        if (click(host.querySelector('[data-testid="agent-chat-send"]'))) {
          await wait(700);
          summary.sidebar.sent = true;
          summary.sidebar.interactions += 1;
        }

        const historyButton = buttonByLabel('Show conversation history', host);
        if (click(historyButton)) {
          await wait(120);
          const historyItem = optionByText('Mentions history');
          click(historyItem);
          await wait(240);
          summary.sidebar.historyOpened = true;
          summary.sidebar.interactions += 1;
        }

        const newButton = host.querySelector('[data-testid="agent-chat-new"]');
        if (click(newButton)) {
          await wait(80);
          summary.sidebar.newConversation = true;
          summary.sidebar.interactions += 1;
        }

        const store = window.__agentChatMentionsStore;
        summary.sidebar.messageCount =
          store?.getState()?.agentChat?.chats?.[sampleAgent.id]?.messages?.length ?? 0;
      },
    }
  );

  await renderScenario(
    summary,
    'agent-sidebar-with-uploads',
    <AgentChatSidebar agent={sampleAgent} onClose={noop} />,
    {
      stateOptions: {
        messages: sampleMessages,
        currentQuery: 'Send uploaded file with {{ACCOUNT_ID}}',
        uploadedFiles: [completedUpload],
        selectedContextFiles: [contextFile],
      },
      interact: async (host) => {
        await wait(250);
        const clearAll = buttonByText('Clear all', host);
        if (click(clearAll)) {
          await wait(80);
          summary.sidebar.uploadsCleared = true;
          summary.sidebar.interactions += 1;
        }

        const grouped = groupImportantEvents(sampleMessages);
        const extracted = [
          extractReasoning(null),
          extractReasoning('```json\n{"reasoning":"from fenced json"}\n```'),
          extractReasoning('prefix {"reasoning":"from inline json"} suffix'),
          extractReasoning('not-json'),
        ];
        summary.sidebar.groupedMessages = grouped.length;
        summary.sidebar.reasoningResults = extracted.length;
        summary.sidebar.interactions += 1;
      },
    }
  );

  await renderScenario(
    summary,
    'flow-sidebar-missing-values',
    <AgentChatSidebar
      agent={flowAgent}
      executeAgent={executeAgent}
      activeTab="chat"
      enableExecuteTab
      onActiveTabChange={(tab) => {
        summary.sidebar.lastTabChange = tab;
      }}
      onClose={noop}
    />,
    {
      route: '/flows/flow-mentions',
      stateOptions: {
        flowCurrentQuery: 'Run flow with missing required value',
        flowMessages: [],
      },
      interact: async (host) => {
        await wait(180);
        if (click(host.querySelector('[data-testid="agent-chat-send"]'))) {
          await wait(80);
          summary.sidebar.flowMissingValueAttempt = true;
          summary.sidebar.interactions += 1;
        }
      },
    }
  );
}

function collectCoverageTargets(summary) {
  const coverage = window.__coverage__ || {};
  const keys = Object.keys(coverage);
  summary.coveredTargets = TARGET_MODULES.filter((target) =>
    keys.some((key) => key.includes(target))
  ).length;
}

export async function exerciseAgentChatMentionsDeepCoverage() {
  installBrowserMocks();

  const summary = {
    modules: TARGET_MODULES.length,
    coveredTargets: 0,
    editor: { interactions: 0 },
    sidebar: { interactions: 0 },
    failed: [],
  };

  await exerciseDirectMentionsEditor(summary);
  await exerciseSidebar(summary);
  collectCoverageTargets(summary);

  return summary;
}

export default exerciseAgentChatMentionsDeepCoverage;
