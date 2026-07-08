import React from 'react';
import { createRoot } from 'react-dom/client';
import { Provider, useSelector } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import rootReducer from '/src/redux/reducer.js';
import { TooltipProvider } from '/src/components/ui/tooltip.jsx';
import StickToBottom from '/src/components/stick-to-bottom.jsx';
import ChatContainer from '/src/components/chat/ChatContainer.jsx';
import { ChatComposer } from '/src/components/chat/ChatComposer.jsx';
import { ChatFooter } from '/src/components/chat/ChatFooter.jsx';
import { UserMessageItem } from '/src/components/chat/UserMessageItem.jsx';
import { ResizableLayoutContext } from '/src/hooks/use-resizable-layout.js';

const PNG_1X1 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const MOCK_AGENT = {
  id: 'mock-chat-agent',
  name: 'Mock Chat Agent',
  quick_prompts: [],
  isFlow: true,
  is_owned_by_me: true,
  can_save_kb: true,
};

const waitFor = async (predicate, timeoutMs = 5000) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const value = predicate();
    if (value) return value;
    await new Promise((resolve) => window.setTimeout(resolve, 25));
  }
  throw new Error('Timed out waiting for mocked chat revamp exerciser');
};

const makeStore = (chatOverrides = {}) =>
  configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: {
        token: 'mock-token',
        refreshToken: 'mock-refresh',
        user: { id: 'mock-user', email: 'mock@example.com' },
        isAuthenticated: true,
      },
      chat: {
        activeAgentId: MOCK_AGENT.id,
        activeAgent: MOCK_AGENT,
        activeFlowId: null,
        webSearchEnabled: false,
        selectedDatabaseIds: [],
        chat: {
          messages: [],
          currentQuery: '',
          status: 'idle',
          error: null,
          conversationId: null,
          currentUploadMessageId: null,
          activeStream: null,
          streamCommand: null,
          uploadedFiles: [],
          fileUploadError: null,
          lastUploadedFilesSnapshot: [],
          voiceSummary: null,
          activeContextSourceId: null,
          selectedContextFiles: [],
          _historyLoaded: false,
          ...chatOverrides,
        },
      },
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false, immutableCheck: false }),
  });

function Providers({ store, children }) {
  const queryClient = React.useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { enabled: false, retry: false, staleTime: Infinity },
          mutations: { retry: false },
        },
      }),
    []
  );

  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={0}>
          <ResizableLayoutContext.Provider
            value={{
              closePan: () => {},
              isFullWidth: false,
              onToggle: () => {},
              setPreview: () => {},
            }}
          >
            {children}
          </ResizableLayoutContext.Provider>
        </TooltipProvider>
      </QueryClientProvider>
    </Provider>
  );
}

function MockConversationHarness() {
  const messages = useSelector((state) => state.chat.chat.messages);
  const status = useSelector((state) => state.chat.chat.status);

  return (
    <div style={{ height: 640, width: 900 }}>
      <StickToBottom>
        <div data-testid="mock-chat-messages" style={{ height: 420 }}>
          <ChatContainer
            messages={messages}
            status={status}
            agentName={MOCK_AGENT.name}
            showActions={false}
            messageWrapperClassName="max-w-3xl mx-auto"
          />
        </div>
        <ChatComposer
          editorExtraHeight={0}
          onFileSelect={() => {}}
          onValidationError={() => {}}
          onNewConversation={() => {}}
          onAfterSend={() => {}}
          isKbInvalid={false}
          voice={{
            isActive: false,
            isConnecting: false,
            isListening: false,
            isSpeaking: false,
            transcript: '',
            interimTranscript: '',
            noiseGateStatus: '',
          }}
        />
      </StickToBottom>
    </div>
  );
}

const render = (node, store = makeStore()) => {
  const host = document.createElement('div');
  host.dataset.testid = 'chat-revamp-mock-harness';
  document.body.appendChild(host);
  createRoot(host).render(
    <Providers store={store}>
      {node}
    </Providers>
  );
  return { host, store };
};

export async function exerciseOriginalAttachmentPreview() {
  const message = {
    id: 'mock-user-message-with-file',
    sender: 'user',
    data: 'preview my original file',
    fileAttachments: [
      {
        id: 'mock-file-1',
        name: 'e2e-original.png',
        type: 'image/png',
        size: 68,
        uploadStatus: 'completed',
        uploadProgress: 100,
        fileMetadataId: 'mock-file-meta',
        data: PNG_1X1,
      },
    ],
  };
  const { host, store } = render(
    <UserMessageItem message={message} showActions={false} allMessages={[message]} />
  );

  const thumbnail = await waitFor(() =>
    host.querySelector('[aria-label="Open attachment e2e-original.png"]')
  );
  thumbnail.click();

  const preview = await waitFor(
    () => store.getState().documentPreview.previewData?.originalFile
  );

  return {
    thumbnailLabel: thumbnail.getAttribute('aria-label') || '',
    previewName: preview.name,
    previewType: preview.type,
    showOriginal: store.getState().documentPreview.previewData?.showOriginal === true,
  };
}

export async function exerciseDropCountValidation() {
  const { host } = render(
    <div style={{ height: 520, width: 900 }}>
      <StickToBottom>
        <ChatFooter />
      </StickToBottom>
    </div>
  );

  const dropZone = await waitFor(() => host.querySelector('[aria-label="File upload drop zone"]'));
  const dataTransfer = new DataTransfer();
  for (let i = 0; i < 11; i += 1) {
    dataTransfer.items.add(new File(['mock'], `mock-drop-${i}.txt`, { type: 'text/plain' }));
  }

  const event = new DragEvent('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  dropZone.dispatchEvent(event);

  const error = await waitFor(() => host.querySelector('[data-testid="upload-error-message"]'));
  return { errorText: error.textContent || '' };
}

export async function exerciseNewConversationClearsMessages() {
  const seedMessage = {
    id: 'mock-seed-message',
    sender: 'user',
    data: 'ping-e2e-new-conv-seed',
  };
  const store = makeStore({
    messages: [seedMessage, { id: 'mock-agent-reply', sender: 'agent', data: 'seed response' }],
    conversationId: 'mock-conversation-1',
  });
  const { host } = render(<MockConversationHarness />, store);

  await waitFor(() => host.textContent?.includes('ping-e2e-new-conv-seed'));
  host.querySelector('[data-testid="agent-chat-new"]').click();
  await waitFor(
    () =>
      store.getState().chat.chat.messages.length === 0 &&
      !host.textContent?.includes('ping-e2e-new-conv-seed') &&
      host.textContent?.includes(`Start a conversation with ${MOCK_AGENT.name}`)
  );

  return {
    messageCount: store.getState().chat.chat.messages.length,
    seedVisible: host.textContent?.includes('ping-e2e-new-conv-seed') === true,
    emptyVisible: host.textContent?.includes(`Start a conversation with ${MOCK_AGENT.name}`) === true,
  };
}
