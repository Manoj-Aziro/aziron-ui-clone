import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  handleFilePreview: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_k, fallback) => fallback ?? _k }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/document/DocumentViewer', () => ({
  default: ({ file }) => <div data-testid="document-viewer">{file?.name || 'Preview'}</div>,
}));

vi.mock('@/components/agent/utils', () => ({
  MAX_FILES_PER_UPLOAD: 5,
  handleFilePreview: (...args) => mocks.handleFilePreview(...args),
}));

vi.mock('@/components/agent/CustomMentionsEditor', () => ({
  default: ({
    value,
    onChange,
    onKeyDown,
    mentionData,
    onVaultCreated,
    agentOptions,
    onAgentSelect,
  }) => (
    <div>
      <textarea
        data-testid="chat-editor"
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <span data-testid="chat-mention-count">{mentionData?.length ?? 0}</span>
      <span data-testid="chat-agent-count">{agentOptions?.length ?? 0}</span>
      <button type="button" onClick={() => onAgentSelect?.({ id: 'agent-from-chat' })}>
        chat-select-agent
      </button>
      <button type="button" onClick={() => onVaultCreated?.({ key: 'vault-from-chat' })}>
        chat-create-vault
      </button>
    </div>
  ),
}));

vi.mock('../chat-message', () => ({
  default: ({ message, isStreaming, onFileAttachmentClick }) => (
    <div data-testid="chat-message-row" data-model={message.model || ''}>
      {message.role}:{message.content}
      {message.model === 'flow-progress' && (
        <span data-testid="flow-progress-step-title">
          {message.metadata?.steps?.[0]?.title || ''}
        </span>
      )}
      <span data-testid="chat-message-streaming">{String(isStreaming)}</span>
      {message.fileAttachments?.[0] && (
        <button type="button" onClick={() => onFileAttachmentClick(message.fileAttachments[0])}>
          open-file-preview
        </button>
      )}
    </div>
  ),
}));

vi.mock('@/components/agent/ChatStatusAccordion', () => ({
  ChatStatusAccordion: ({ eventType, steps, isStreaming }) => (
    <div data-testid="chat-status-row">
      <span>{String(eventType)}</span>
      {(steps || []).map((step, index) => (
        <span key={step.id ?? index} data-content={step.content}>
          {[step.title, step.content].filter(Boolean).join(' ')}
        </span>
      ))}
      <span data-testid="chat-status-streaming">{String(isStreaming)}</span>
    </div>
  ),
}));

vi.mock('../model-selector', () => ({ default: () => <div>ModelSelector</div> }));
vi.mock('../database-selector', () => ({ default: () => <div>DatabaseSelector</div> }));
vi.mock('../tool-selector', () => ({ default: () => <div>ToolSelector</div> }));
vi.mock('../web-search-toggle', () => ({
  default: ({ enabled, onToggle }) => (
    <button type="button" onClick={() => onToggle(!enabled)}>
      WebSearchToggle:{String(enabled)}
    </button>
  ),
}));

vi.mock('@/components/LoadingMessage', () => ({
  default: ({ userMessageCount }) => <span>LoadingMessage:{userMessageCount}</span>,
}));

vi.mock('@/components/voice/VoiceMicButton', () => ({
  VoiceMicButton: ({ onClick }) => (
    <button type="button" onClick={onClick}>
      VoiceMicButton
    </button>
  ),
}));

vi.mock('@/components/voice/VoiceOrbImp', () => ({
  default: ({ stopVoiceInput }) => (
    <button type="button" onClick={stopVoiceInput}>
      VoiceOrbImp
    </button>
  ),
}));

import ChatView from '../chat-view';

const baseProps = {
  conversation: {
    id: 'c-1',
    status: 'idle',
    messages: [
      { id: 'm-user', role: 'user', content: 'hello' },
      { id: 'm-assistant', role: 'assistant', content: 'response' },
    ],
  },
  inputValue: '',
  onInputChange: vi.fn(),
  onSubmit: vi.fn((e) => e?.preventDefault?.()),
  isSubmitting: false,
  onStopMessage: vi.fn(),
  selectedModel: '',
  onSelectModel: vi.fn(),
  modelSections: [],
  isModelLoading: false,
  selectedTool: '',
  onSelectTool: vi.fn(),
  webSearchEnabled: false,
  onToggleWebSearch: vi.fn(),
  toolCategories: [],
  isToolLoading: false,
  selectedDatabase: '',
  onSelectDatabase: vi.fn(),
  databaseOptions: [],
  isDatabaseLoading: false,
  vaultVariables: [{ key: 'vault_chat_1' }],
  agentOptions: [{ id: 'agent-1', name: 'Agent One' }],
  isAgentLoading: false,
  onAgentSelect: vi.fn(),
  onVaultCreated: vi.fn(),
  onEditMessage: vi.fn(),
  onRetryMessage: vi.fn(),
  onShareMessage: vi.fn(),
  onResendMessage: vi.fn(),
  isVoiceActive: false,
  onVoiceActivate: vi.fn(),
  onVoiceDeactivate: vi.fn(),
  isVoiceListening: false,
  isVoiceSpeaking: false,
  voiceTranscript: '',
  voiceInterimTranscript: '',
};

describe('ChatView', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mocks.handleFilePreview.mockReset();
    mocks.toastError.mockReset();
    mocks.handleFilePreview.mockResolvedValue({
      success: true,
      data: {
        originalFile: {
          name: 'report.pdf',
          type: 'application/pdf',
          data: 'data:application/pdf;base64,JVBERi0=',
          size: 128,
        },
        convertedData: null,
        showOriginal: true,
      },
    });
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('renders regular messages and grouped stream event accordions in order', () => {
    const conversation = {
      id: 'c-2',
      status: 'idle',
      messages: [
        { id: 'u-1', role: 'user', content: 'start' },
        {
          id: 's-think',
          role: 'stream-event',
          content: 'thinking...',
          metadata: { eventType: 'thinking' },
        },
        {
          id: 's-start-a',
          role: 'stream-event',
          content: '',
          metadata: { eventType: 'tool_execution_start', tool_name: 'search' },
        },
        {
          id: 's-complete-a1',
          role: 'stream-event',
          content: '{"result":1}',
          metadata: { eventType: 'tool_execution_start', tool_name: 'search' },
        },
        {
          id: 's-complete-a2',
          role: 'stream-event',
          content: '```json\n{"result":2}\n```',
          metadata: { eventType: 'tool_execution_start', tool_name: 'search' },
        },
        {
          id: 's-complete-b',
          role: 'stream-event',
          content: 'raw tool output',
          metadata: { eventType: 'tool_execution_start', tool_name: 'browser' },
        },
        { id: 'a-1', role: 'assistant', content: 'done' },
      ],
    };

    render(<ChatView {...baseProps} conversation={conversation} />);

    expect(screen.getAllByTestId('chat-message-row').length).toBe(2);
    expect(screen.getAllByTestId('chat-status-row').length).toBe(1);
    expect(screen.getByText(/search executed/i)).toBeInTheDocument();
    expect(screen.getByText(/browser executed/i)).toBeInTheDocument();
    expect(screen.getByTestId('chat-mention-count')).toHaveTextContent('1');
    expect(screen.getByTestId('chat-agent-count')).toHaveTextContent('1');
  });

  it('handles enter submit, loading state and stop button behavior', () => {
    const onSubmit = vi.fn((e) => e?.preventDefault?.());
    const onStopMessage = vi.fn();
    const scrollSpy = vi.spyOn(Element.prototype, 'scrollIntoView');

    const { rerender } = render(
      <ChatView
        {...baseProps}
        onSubmit={onSubmit}
        onStopMessage={onStopMessage}
        inputValue="prompt"
        isSubmitting={false}
        conversation={{
          id: 'c-loading',
          status: 'loading',
          messages: [{ id: 'u-1', role: 'user', content: 'hello' }],
        }}
      />
    );

    fireEvent.keyDown(screen.getByTestId('chat-editor'), { key: 'Enter', shiftKey: false });
    expect(onSubmit).toHaveBeenCalled();

    fireEvent.keyDown(screen.getByTestId('chat-editor'), { key: 'Enter', shiftKey: true });
    expect(onSubmit).toHaveBeenCalledTimes(1);

    expect(screen.getByText('LoadingMessage:1')).toBeInTheDocument();
    expect(scrollSpy).toHaveBeenCalled();

    rerender(
      <ChatView
        {...baseProps}
        onSubmit={onSubmit}
        onStopMessage={onStopMessage}
        inputValue="prompt"
        isSubmitting
        conversation={{
          id: 'c-idle',
          status: 'idle',
          messages: [{ id: 'u-2', role: 'user', content: 'next' }],
        }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'chatStopMessage' }));
    expect(onStopMessage).toHaveBeenCalled();
  });

  it('toggles voice flows for activation and deactivation', () => {
    const onVoiceActivate = vi.fn();
    const onVoiceDeactivate = vi.fn();

    const { rerender } = render(
      <ChatView
        {...baseProps}
        isVoiceActive={false}
        onVoiceActivate={onVoiceActivate}
        onVoiceDeactivate={onVoiceDeactivate}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'VoiceMicButton' }));
    expect(onVoiceActivate).toHaveBeenCalled();

    rerender(
      <ChatView
        {...baseProps}
        isVoiceActive
        onVoiceActivate={onVoiceActivate}
        onVoiceDeactivate={onVoiceDeactivate}
      />
    );

    expect(screen.queryByTestId('chat-editor')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'End voice session' }));
    expect(onVoiceDeactivate).toHaveBeenCalled();
  });

  it('applies voice focus mode class while voice mode is active', () => {
    render(<ChatView {...baseProps} isVoiceActive vaultVariables={[]} />);

    const scrollArea = document.querySelector('[aria-hidden="true"]');
    expect(scrollArea).toHaveClass('blur-[3px]');
    expect(screen.queryByTestId('chat-editor')).not.toBeInTheDocument();
  });

  it('throttles loading autoscroll when updates occur too quickly', () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1000);
    const scrollSpy = vi.spyOn(Element.prototype, 'scrollIntoView');

    const { rerender } = render(
      <ChatView
        {...baseProps}
        conversation={{
          id: 'c-throttle',
          status: 'loading',
          messages: [{ id: 'u-1', role: 'user', content: 'hello' }],
        }}
      />
    );

    rerender(
      <ChatView
        {...baseProps}
        conversation={{
          id: 'c-throttle',
          status: 'loading',
          messages: [{ id: 'u-1', role: 'user', content: 'hello again' }],
        }}
      />
    );

    expect(scrollSpy).toHaveBeenCalledTimes(1);
    nowSpy.mockRestore();
  });

  it('handles stream blocks without thinking events and tool-name fallback', () => {
    render(
      <ChatView
        {...baseProps}
        conversation={{
          id: 'c-stream-edge',
          status: 'idle',
          messages: [
            {
              id: 'ev-1',
              role: 'stream-event',
              content: '{"single":true}',
              metadata: { eventType: 'tool_execution_start' },
            },
          ],
        }}
        vaultVariables={undefined}
      />
    );

    expect(screen.getAllByTestId('chat-status-row').length).toBe(1);
    expect(screen.getByText(/tool executed/i)).toBeInTheDocument();
    expect(screen.queryAllByTestId('chat-message-row').length).toBe(0);
  });

  it('opens sent file attachments in the dashboard document preview', async () => {
    const fileAttachment = {
      id: 'file-1',
      name: 'report.pdf',
      type: 'application/pdf',
      fileRefId: 'ref-1',
    };
    let resolvePreview;
    mocks.handleFilePreview.mockReturnValue(
      new Promise((resolve) => {
        resolvePreview = resolve;
      })
    );

    render(
      <ChatView
        {...baseProps}
        conversation={{
          id: 'c-files',
          status: 'idle',
          messages: [
            {
              id: 'u-file',
              role: 'user',
              content: 'see attached',
              fileAttachments: [fileAttachment],
            },
          ],
        }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'open-file-preview' }));

    expect(screen.getByTestId('dashboard-file-preview')).toBeInTheDocument();
    expect(screen.getByText('Opening your document...')).toBeInTheDocument();
    expect(screen.getByText('Preparing a crisp preview for you.')).toBeInTheDocument();

    await act(async () => {
      resolvePreview({
        success: true,
        data: {
          originalFile: {
            name: 'report.pdf',
            type: 'application/pdf',
            data: 'data:application/pdf;base64,JVBERi0=',
            size: 128,
          },
          convertedData: null,
          showOriginal: true,
        },
      });
    });

    await waitFor(() => {
      expect(mocks.handleFilePreview).toHaveBeenCalledWith(fileAttachment, expect.any(Boolean));
      expect(screen.getByTestId('dashboard-file-preview')).toBeInTheDocument();
    });
    expect(screen.getByTestId('dashboard-file-preview')).toHaveClass('border-r');
    expect(screen.getByTestId('dashboard-file-preview')).toHaveClass('md:relative');
    expect(screen.getByTestId('document-viewer')).toHaveTextContent('report.pdf');

    fireEvent.click(screen.getByRole('button', { name: 'Close file preview' }));

    expect(screen.queryByTestId('dashboard-file-preview')).not.toBeInTheDocument();
  });

  it('orders composer actions like agent chat with attachment next to send', () => {
    render(<ChatView {...baseProps} inputValue="ready to send" />);

    const voiceButton = screen.getByRole('button', { name: 'VoiceMicButton' });
    const voiceOptionsButton = screen.getByRole('button', { name: 'Voice options' });
    const attachButton = screen.getByRole('button', { name: 'Attach file' });
    const sendButton = screen.getByRole('button', { name: 'chatSendMessage' });

    expect(
      voiceButton.compareDocumentPosition(voiceOptionsButton) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      voiceOptionsButton.compareDocumentPosition(attachButton) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      attachButton.compareDocumentPosition(sendButton) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('groups tool executions into one block even when separated by a thinking event', () => {
    render(
      <ChatView
        {...baseProps}
        conversation={{
          id: 'c-boundaries',
          status: 'idle',
          messages: [
            {
              id: 'search-1',
              role: 'stream-event',
              content: '{"run":1}',
              metadata: { eventType: 'tool_execution_start', tool_name: 'search' },
            },
            {
              id: 'think-mid',
              role: 'stream-event',
              content: 'thinking in between',
              metadata: { eventType: 'thinking' },
            },
            {
              id: 'search-2',
              role: 'stream-event',
              content: '{"run":2}',
              metadata: { eventType: 'tool_execution_start', tool_name: 'search' },
            },
          ],
        }}
      />
    );

    expect(screen.getAllByTestId('chat-status-row').length).toBe(1);
    expect(screen.getAllByText(/search executed/i)).toHaveLength(1);
  });

  it('keeps compact JSON and raw outputs when a grouped tool run is mixed', () => {
    render(
      <ChatView
        {...baseProps}
        conversation={{
          id: 'c-mixed-output',
          status: 'idle',
          messages: [
            {
              id: 'search-mixed-1',
              role: 'stream-event',
              content: '{"result":1}',
              metadata: { eventType: 'tool_execution_start', tool_name: 'search' },
            },
            {
              id: 'search-mixed-2',
              role: 'stream-event',
              content: 'plain tool output',
              metadata: { eventType: 'tool_execution_start', tool_name: 'search' },
            },
          ],
        }}
      />
    );

    expect(screen.getByText(/\{"result":1\}/)).toBeInTheDocument();
    expect(screen.getByText(/plain tool output/)).toBeInTheDocument();
  });

  it('renders tool action JSON as compact ordinary text without a Markdown fence', () => {
    const compactAction =
      '{"action":"execute_tool","tool_name":"terraform_apply","parameters":{"confirm_deletes":false,"plan_id":"plan-1"}}';

    render(
      <ChatView
        {...baseProps}
        conversation={{
          id: 'c-compact-tool-action',
          status: 'idle',
          messages: [
            {
              id: 'terraform-start',
              role: 'stream-event',
              content: compactAction,
              metadata: {
                eventType: 'tool_execution_start',
                tool_name: 'terraform_apply',
              },
            },
          ],
        }}
      />
    );

    const step = screen.getByText(/terraform_apply executed/i);
    expect(step).toHaveAttribute('data-content', compactAction);
    expect(step.getAttribute('data-content')).not.toContain('\n');
    expect(step.getAttribute('data-content')).not.toContain('```');
  });

  it('passes flow progress messages through the shared message renderer', () => {
    render(
      <ChatView
        {...baseProps}
        conversation={{
          id: 'c-flow-progress',
          status: 'loading',
          messages: [
            { id: 'u-flow', role: 'user', content: 'Run RCA' },
            {
              id: 'flow-progress-exec-1',
              role: 'assistant',
              content: '',
              model: 'flow-progress',
              metadata: {
                executionId: 'exec-1',
                steps: [
                  {
                    id: 'evt-node-start',
                    title: 'Started: Analyze (Agent Call)',
                    status: 'running',
                  },
                ],
              },
            },
            {
              id: 'tool-1',
              role: 'stream-event',
              content: '{"ok":true}',
              metadata: { eventType: 'tool_execution_start', tool_name: 'flow' },
            },
            { id: 'a-final', role: 'assistant', content: 'Flow finished' },
          ],
        }}
      />
    );

    const messageRows = screen.getAllByTestId('chat-message-row');
    expect(messageRows).toHaveLength(3);
    expect(messageRows[1]).toHaveAttribute('data-model', 'flow-progress');
    expect(screen.getByTestId('flow-progress-step-title')).toHaveTextContent(
      'Started: Analyze (Agent Call)'
    );
    expect(screen.getByText(/flow executed/i)).toBeInTheDocument();
  });

  it('handles malformed fenced content and no-complete tool groups safely', () => {
    render(
      <ChatView
        {...baseProps}
        conversation={{
          id: 'c-malformed',
          status: 'idle',
          messages: [
            {
              id: 'think-1',
              role: 'stream-event',
              content: 'thinking...',
              metadata: { eventType: 'thinking' },
            },
            {
              id: 'start-only',
              role: 'stream-event',
              content: { text: 'non-string' },
              metadata: { eventType: 'tool_execution_start', tool_name: 'x' },
            },
          ],
        }}
        isVoiceSpeaking
        isVoiceListening={false}
      />
    );

    expect(screen.getAllByTestId('chat-status-row').length).toBe(1);
    expect(screen.getByRole('button', { name: 'chatSendMessage' })).toBeDisabled();
  });

  describe('Download conversation button', () => {
    it('does not render download button when onDownloadConversation is not provided', () => {
      render(<ChatView {...baseProps} />);

      expect(
        screen.queryByRole('button', { name: 'Download conversation' })
      ).not.toBeInTheDocument();
    });

    it('renders download button when onDownloadConversation is provided', () => {
      render(<ChatView {...baseProps} onDownloadConversation={vi.fn()} />);

      expect(screen.getByRole('button', { name: 'Download conversation' })).toBeInTheDocument();
    });

    it('calls onDownloadConversation when download button is clicked', async () => {
      const onDownload = vi.fn();
      render(<ChatView {...baseProps} onDownloadConversation={onDownload} />);

      fireEvent.click(screen.getByRole('button', { name: 'Download conversation' }));

      await waitFor(() => expect(onDownload).toHaveBeenCalledTimes(1));
    });

    it('disables download button when isDownloadingConversation is true', () => {
      render(
        <ChatView
          {...baseProps}
          onDownloadConversation={vi.fn()}
          isDownloadingConversation={true}
        />
      );

      expect(screen.getByRole('button', { name: 'Download conversation' })).toBeDisabled();
    });

    it('enables download button when isDownloadingConversation is false', () => {
      render(
        <ChatView
          {...baseProps}
          onDownloadConversation={vi.fn()}
          isDownloadingConversation={false}
        />
      );

      expect(screen.getByRole('button', { name: 'Download conversation' })).not.toBeDisabled();
    });
  });
});
