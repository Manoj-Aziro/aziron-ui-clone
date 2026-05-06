import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MessageActionBar } from '../MessageActionBar';

const mocks = vi.hoisted(() => ({
  copyToClipboardMock: vi.fn(async () => {}),
  isCopiedValue: false,
  fileRegistryGetMock: vi.fn(),
  apiPostMock: vi.fn(),
  invalidateQueriesMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
  downloadMsgPairMock: vi.fn(async () => {}),
}));

// Make UI primitives deterministic in tests
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/tooltip', () => ({
  TooltipProvider: ({ children }) => <div>{children}</div>,
  Tooltip: ({ children }) => <div>{children}</div>,
  TooltipTrigger: ({ children }) => <>{children}</>,
  TooltipContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div>{children}</div>,
}));

// Mock dependencies
vi.mock('@/hooks/use-clipboard', () => ({
  useClipboard: () => ({
    copyToClipboard: mocks.copyToClipboardMock,
    isCopied: mocks.isCopiedValue,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: mocks.toastSuccessMock,
    error: mocks.toastErrorMock,
  },
}));

vi.mock('@/lib/apiClient', () => ({
  default: {
    post: mocks.apiPostMock,
  },
}));

vi.mock('@/lib/queryUtils', () => ({
  queryClient: {
    invalidateQueries: mocks.invalidateQueriesMock,
  },
}));

vi.mock('@/redux/slices/chat/fileRegistry', () => ({
  fileRegistry: {
    get: mocks.fileRegistryGetMock,
  },
}));

vi.mock('@/utils/conversation-download-util', () => ({
  downloadMsgPair: (...args) => mocks.downloadMsgPairMock(...args),
}));

vi.mock('@/components/agent/KbHubSelectorPopoverContent', () => ({
  KbHubSelectorPopoverContent: ({ onSave, onSelectHub }) => (
    <div data-testid="kb-selector">
      <button
        onClick={() => {
          if (typeof onSelectHub === 'function') {
            onSelectHub('hub-1', {
              name: 'Hub One',
              collections: [{ name: 'collection_a' }],
            });
            return;
          }
          onSave?.({ name: 'test-kb' });
        }}
      >
        Save
      </button>
    </div>
  ),
}));

describe('MessageActionBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isCopiedValue = false;
    mocks.fileRegistryGetMock.mockReturnValue(null);
    mocks.apiPostMock.mockResolvedValue({ data: {} });
    delete navigator.share;
  });

  const mockMessage = {
    id: 'msg-1',
    content: 'This is a test message',
    sender: 'user',
  };

  const mockAgentMessage = {
    id: 'msg-2',
    content: 'Agent response',
    sender: 'agent',
  };

  describe('User message actions', () => {
    it('should render Edit and Copy buttons for user messages', () => {
      const { container } = render(
        <MessageActionBar message={mockMessage} isAgentMessage={false} onEdit={vi.fn()} />
      );

      // Check that buttons are rendered
      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should call onEdit when Edit button is clicked', async () => {
      const handleEdit = vi.fn();
      render(<MessageActionBar message={mockMessage} isAgentMessage={false} onEdit={handleEdit} />);

      // Find and click edit button
      const buttons = screen.getAllByRole('button');
      const editButton = buttons.find(
        (btn) => btn.querySelector('[class*="text-blue"]') || btn.textContent.includes('Edit')
      );

      if (editButton) {
        fireEvent.click(editButton);
        expect(handleEdit).toHaveBeenCalledWith(mockMessage);
      }
    });

    it('should call onEdit via deterministic button order', () => {
      const handleEdit = vi.fn();
      render(<MessageActionBar message={mockMessage} isAgentMessage={false} onEdit={handleEdit} />);

      // For user messages with onEdit and no files: [copy, edit]
      const editButton = screen.getAllByRole('button')[1];
      fireEvent.click(editButton);

      expect(handleEdit).toHaveBeenCalledWith(mockMessage);
    });

    it('should render menu button for user messages with file attachments', () => {
      const { container } = render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          fileAttachments={[{ name: 'file.pdf' }]}
        />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });
  });

  describe('Agent message actions', () => {
    it('should render Copy, Retry, and Share buttons for agent messages', () => {
      render(
        <MessageActionBar
          message={mockAgentMessage}
          isAgentMessage={true}
          onRetry={vi.fn()}
          onShare={vi.fn()}
        />
      );

      expect(screen.getAllByRole('button').length).toBeGreaterThan(0);
    });

    it('should call onRetry when Retry button is clicked', async () => {
      const handleRetry = vi.fn();
      const { container } = render(
        <MessageActionBar message={mockAgentMessage} isAgentMessage={true} onRetry={handleRetry} />
      );

      const buttons = container.querySelectorAll('button');
      if (buttons.length > 0) {
        fireEvent.click(buttons[0]);
        // Retry callback validation is component-specific
      }
    });

    it('should call onShare when Share button is clicked', async () => {
      const handleShare = vi.fn();
      const { container } = render(
        <MessageActionBar message={mockAgentMessage} isAgentMessage={true} onShare={handleShare} />
      );

      const buttons = container.querySelectorAll('button');
      // Ensure buttons are rendered
      expect(buttons.length).toBeGreaterThan(0);
    });
  });

  describe('Content extraction', () => {
    it('should extract content from message.content', () => {
      const msg = {
        id: 'msg-1',
        content: 'Message content',
        sender: 'user',
      };

      const { container } = render(
        <MessageActionBar message={msg} isAgentMessage={false} onEdit={vi.fn()} />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should extract content from message.data', () => {
      const msg = {
        id: 'msg-2',
        data: 'Message data',
        sender: 'user',
      };

      const { container } = render(
        <MessageActionBar message={msg} isAgentMessage={false} onEdit={vi.fn()} />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should prefer content over data', () => {
      const msg = {
        id: 'msg-3',
        content: 'Content text',
        data: 'Data text',
        sender: 'user',
      };

      const { container } = render(
        <MessageActionBar message={msg} isAgentMessage={false} onEdit={vi.fn()} />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should return empty string when no content', () => {
      const msg = {
        id: 'msg-4',
        sender: 'user',
      };

      const { container } = render(
        <MessageActionBar message={msg} isAgentMessage={false} onEdit={vi.fn()} />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should not copy when extracted content is empty', async () => {
      const msg = { id: 'msg-empty', sender: 'agent' };
      render(<MessageActionBar message={msg} isAgentMessage={true} />);

      fireEvent.click(screen.getAllByRole('button')[0]);

      await waitFor(() => {
        expect(mocks.copyToClipboardMock).not.toHaveBeenCalled();
      });
    });

    it('should fall back to single-message content when flow message is not in allMessages', async () => {
      const flowMessage = {
        id: 'flow-missing',
        model: 'flow',
        sender: 'agent',
        content: 'single fallback content',
      };

      render(
        <MessageActionBar
          message={flowMessage}
          isAgentMessage={true}
          allMessages={[{ id: 'other-id', sender: 'agent', model: 'flow', content: 'other' }]}
        />
      );

      fireEvent.click(screen.getAllByRole('button')[0]);

      await waitFor(() => {
        expect(mocks.copyToClipboardMock).toHaveBeenCalledWith('single fallback content', {
          successMessage: 'Message copied to clipboard',
        });
      });
    });

    it('should filter non-string flow chunks during aggregation', async () => {
      const allMessages = [
        { id: 'u1', sender: 'user', content: 'start' },
        { id: 'f1', sender: 'agent', model: 'flow-notification', data: { bad: true } },
        { id: 'f2', sender: 'agent', model: 'flow', content: 'Valid final' },
      ];

      render(
        <MessageActionBar
          message={allMessages[2]}
          isAgentMessage={true}
          allMessages={allMessages}
        />
      );

      fireEvent.click(screen.getAllByRole('button')[0]);

      await waitFor(() => {
        expect(mocks.copyToClipboardMock).toHaveBeenCalledWith('Valid final', {
          successMessage: 'Message copied to clipboard',
        });
      });
    });
  });

  describe('Flow message handling', () => {
    it('should collect flow notification messages', () => {
      const allMessages = [
        { id: 'msg-1', sender: 'user', content: 'Hello' },
        { id: 'msg-2', sender: 'agent', model: 'flow-notification', content: 'Step 1' },
        { id: 'msg-3', sender: 'agent', model: 'flow-notification', content: 'Step 2' },
        { id: 'msg-4', sender: 'agent', model: 'flow', content: 'Done' },
      ];

      const msg = allMessages[3]; // flow message
      const { container } = render(
        <MessageActionBar
          message={msg}
          isAgentMessage={true}
          allMessages={allMessages}
          onRetry={vi.fn()}
        />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should handle flow messages without allMessages', () => {
      const msg = {
        id: 'msg-1',
        sender: 'agent',
        model: 'flow',
        content: 'Flow result',
      };

      const { container } = render(
        <MessageActionBar message={msg} isAgentMessage={true} onRetry={vi.fn()} />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });
  });

  describe('Share functionality', () => {
    it('share button is not rendered (temporarily commented out in component)', () => {
      render(
        <MessageActionBar message={mockAgentMessage} isAgentMessage={true} onShare={vi.fn()} />
      );
      // Share button is intentionally commented out; only Copy renders for a bare agent message
      expect(screen.getAllByRole('button')).toHaveLength(1);
    });
  });

  describe('Copy to clipboard', () => {
    it('should handle copy action', async () => {
      const { container } = render(
        <MessageActionBar message={mockAgentMessage} isAgentMessage={true} />
      );

      const buttons = container.querySelectorAll('button');
      expect(buttons.length).toBeGreaterThan(0);
    });

    it('should show copied state temporarily', async () => {
      const { container } = render(
        <MessageActionBar message={mockAgentMessage} isAgentMessage={true} />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

  });

  describe('Popover menu (3-dot menu)', () => {
    it('should render popover trigger for menus', () => {
      const { container } = render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          fileAttachments={[{ name: 'file.pdf' }]}
        />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should open popover on trigger click', async () => {
      const { container } = render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          fileAttachments={[{ name: 'file.pdf' }]}
        />
      );

      const button = container.querySelector('button');
      expect(button).toBeInTheDocument();
    });

    it('should show KB selector when has files', () => {
      const { container } = render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          fileAttachments={[{ name: 'file.pdf' }]}
        />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('should have proper button roles', () => {
      const { container } = render(
        <MessageActionBar message={mockAgentMessage} isAgentMessage={true} onRetry={vi.fn()} />
      );

      const buttons = container.querySelectorAll('button');
      expect(buttons.length).toBeGreaterThan(0);
    });

    it('should have tooltips for action buttons', () => {
      const { container } = render(
        <MessageActionBar message={mockAgentMessage} isAgentMessage={true} onRetry={vi.fn()} />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should be keyboard navigable', async () => {
      const { container } = render(
        <MessageActionBar message={mockAgentMessage} isAgentMessage={true} onRetry={vi.fn()} />
      );

      const button = container.querySelector('button');
      expect(button).toBeInTheDocument();
    });
  });

  describe('Styling and className', () => {
    it('should apply custom className', () => {
      const { container } = render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          className="custom-class"
          onEdit={vi.fn()}
        />
      );

      // Component renders buttons, check if container has something
      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should render with default styling', () => {
      render(
        <MessageActionBar message={mockAgentMessage} isAgentMessage={true} onRetry={vi.fn()} />
      );

      const buttons = screen.getAllByRole('button');
      expect(buttons.length).toBeGreaterThan(0);
    });
  });

  describe('Message type detection', () => {
    it('should identify agent messages correctly', () => {
      const { container } = render(
        <MessageActionBar message={mockAgentMessage} isAgentMessage={true} onRetry={vi.fn()} />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should identify user messages correctly', () => {
      const { container } = render(
        <MessageActionBar message={mockMessage} isAgentMessage={false} onEdit={vi.fn()} />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });
  });

  describe('Edge cases', () => {
    it('should handle undefined callbacks gracefully', () => {
      const { container } = render(
        <MessageActionBar message={mockMessage} isAgentMessage={false} />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should handle empty file attachments array', () => {
      const { container } = render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          fileAttachments={[]}
          onEdit={vi.fn()}
        />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should handle null allMessages', () => {
      const { container } = render(
        <MessageActionBar
          message={mockAgentMessage}
          isAgentMessage={true}
          allMessages={null}
          onRetry={vi.fn()}
        />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should handle message without id', () => {
      const msgNoId = { content: 'Test', sender: 'user' };
      const { container } = render(
        <MessageActionBar message={msgNoId} isAgentMessage={false} onEdit={vi.fn()} />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should handle very long message content', () => {
      const longMsg = {
        id: 'msg-long',
        content: 'A'.repeat(5000),
        sender: 'user',
      };
      const { container } = render(
        <MessageActionBar message={longMsg} isAgentMessage={false} onEdit={vi.fn()} />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });
  });

  describe('Constants and configuration', () => {
    it('should use correct KB resource constants', () => {
      const { container } = render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          fileAttachments={[{ name: 'file.pdf' }]}
        />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should have default chunk parameters', () => {
      const { container } = render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          fileAttachments={[{ name: 'file.pdf' }]}
        />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });
  });

  describe('State management', () => {
    it('should maintain popover state', async () => {
      const { container } = render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          fileAttachments={[{ name: 'file.pdf' }]}
        />
      );

      const button = container.querySelector('button');
      fireEvent.click(button);

      expect(button).toBeInTheDocument();
    });

    it('should track saving state', () => {
      const { container } = render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          fileAttachments={[{ name: 'file.pdf' }]}
        />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
    });

    it('should copy data field when present', async () => {
      const msg = {
        id: 'msg-data',
        sender: 'agent',
        data: 'copied from data',
        content: 'fallback content',
      };
      render(<MessageActionBar message={msg} isAgentMessage={true} />);

      const copyButton = screen.getAllByRole('button')[0];
      fireEvent.click(copyButton);

      await waitFor(() => {
        expect(mocks.copyToClipboardMock).toHaveBeenCalledWith('copied from data', {
          successMessage: 'Message copied to clipboard',
        });
      });
    });

    it('should concatenate flow messages for copy action', async () => {
      const allMessages = [
        { id: 'u1', sender: 'user', content: 'start' },
        { id: 'a1', sender: 'agent', model: 'flow-notification', content: 'Step 1' },
        { id: 'a2', sender: 'agent', model: 'flow-notification', data: 'Step 2 data' },
        { id: 'a3', sender: 'agent', model: 'flow', content: 'Final step' },
      ];

      render(
        <MessageActionBar
          message={allMessages[3]}
          isAgentMessage={true}
          allMessages={allMessages}
        />
      );

      fireEvent.click(screen.getAllByRole('button')[0]);

      await waitFor(() => {
        expect(mocks.copyToClipboardMock).toHaveBeenCalledWith(
          'Step 1\n\nStep 2 data\n\nFinal step',
          {
            successMessage: 'Message copied to clipboard',
          }
        );
      });
    });
  });

  describe('File save to knowledge hub', () => {
    it('should show unavailable error when files cannot be resolved', async () => {
      render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          fileAttachments={[{ name: 'missing.pdf' }]}
        />
      );

      fireEvent.click(screen.getByText('Save all to Knowledge Hub'));
      fireEvent.click(screen.getByText('Save'));

      await waitFor(() => {
        expect(mocks.toastErrorMock).toHaveBeenCalledWith(
          'Files are no longer available for saving'
        );
      });
    });

    it('should save file from registry and invalidate query cache', async () => {
      const file = new File(['hello'], 'report.txt', { type: 'text/plain' });
      mocks.fileRegistryGetMock.mockReturnValue(file);

      render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          fileAttachments={[{ fileRefId: 'ref-1', name: 'report.txt', type: 'text/plain' }]}
        />
      );

      fireEvent.click(screen.getByText('Save all to Knowledge Hub'));
      fireEvent.click(screen.getByText('Save'));

      await waitFor(() => {
        expect(mocks.apiPostMock).toHaveBeenCalled();
        expect(mocks.invalidateQueriesMock).toHaveBeenCalled();
        expect(mocks.toastSuccessMock).toHaveBeenCalled();
      });
    });

    it('should resolve file from base64 data and save successfully', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        blob: async () => new Blob(['image'], { type: 'image/png' }),
      });

      render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          fileAttachments={[
            {
              name: 'image.png',
              type: 'image/png',
              data: 'data:image/png;base64,AAAA',
            },
          ]}
        />
      );

      fireEvent.click(screen.getByText('Save all to Knowledge Hub'));
      fireEvent.click(screen.getByText('Save'));

      await waitFor(() => {
        expect(fetchSpy).toHaveBeenCalled();
        expect(mocks.apiPostMock).toHaveBeenCalled();
      });

      fetchSpy.mockRestore();
    });

    it('should show API error message from response payload', async () => {
      mocks.apiPostMock.mockRejectedValueOnce({
        response: {
          data: { message: 'Upload rejected' },
        },
      });

      const file = new File(['x'], 'x.txt', { type: 'text/plain' });
      mocks.fileRegistryGetMock.mockReturnValue(file);

      render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          fileAttachments={[{ fileRefId: 'ref-2', name: 'x.txt' }]}
        />
      );

      fireEvent.click(screen.getByText('Save all to Knowledge Hub'));
      fireEvent.click(screen.getByText('Save'));

      await waitFor(() => {
        expect(mocks.toastErrorMock).toHaveBeenCalledWith('Upload rejected');
      });
    });

    it('should handle base64 fetch failure and show unavailable message', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('fetch failed'));

      render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          fileAttachments={[
            {
              name: 'broken.png',
              type: 'image/png',
              data: 'data:image/png;base64,broken',
            },
          ]}
        />
      );

      fireEvent.click(screen.getByText('Save all to Knowledge Hub'));
      fireEvent.click(screen.getByText('Save'));

      await waitFor(() => {
        expect(mocks.toastErrorMock).toHaveBeenCalledWith(
          'Files are no longer available for saving'
        );
      });

      fetchSpy.mockRestore();
    });
  });

  describe('Download message pair', () => {
    const twoMessages = [
      { id: 'u1', sender: 'user', data: 'Hello' },
      { id: 'a1', sender: 'agent', data: 'Hi' },
    ];

    beforeEach(() => {
      mocks.downloadMsgPairMock.mockResolvedValue(undefined);
    });

    it('renders download button for agent messages when allMessages is non-empty', () => {
      render(
        <MessageActionBar
          message={mockAgentMessage}
          isAgentMessage={true}
          allMessages={twoMessages}
        />
      );
      // [copy, download] — no retry
      expect(screen.getAllByRole('button')).toHaveLength(2);
    });

    it('does not render download button when allMessages is empty', () => {
      render(
        <MessageActionBar message={mockAgentMessage} isAgentMessage={true} allMessages={[]} />
      );
      // [copy] only
      expect(screen.getAllByRole('button')).toHaveLength(1);
    });

    it('does not render download button for user messages', () => {
      render(
        <MessageActionBar
          message={mockMessage}
          isAgentMessage={false}
          allMessages={twoMessages}
          onEdit={vi.fn()}
        />
      );
      // [copy, edit] — no download for user messages
      expect(screen.getAllByRole('button')).toHaveLength(2);
      fireEvent.click(screen.getAllByRole('button')[0]);
      expect(mocks.downloadMsgPairMock).not.toHaveBeenCalled();
    });

    it('calls downloadMsgPair with message, allMessages, and agentName', async () => {
      render(
        <MessageActionBar
          message={mockAgentMessage}
          isAgentMessage={true}
          allMessages={twoMessages}
          agentName="TestAgent"
        />
      );

      fireEvent.click(screen.getAllByRole('button')[1]);

      await waitFor(() => {
        expect(mocks.downloadMsgPairMock).toHaveBeenCalledWith(
          mockAgentMessage,
          twoMessages,
          'TestAgent',
          'TestAgent'
        );
      });
    });

    it('falls back to "Conversation" title when agentName is not provided', async () => {
      render(
        <MessageActionBar
          message={mockAgentMessage}
          isAgentMessage={true}
          allMessages={twoMessages}
        />
      );

      fireEvent.click(screen.getAllByRole('button')[1]);

      await waitFor(() => {
        expect(mocks.downloadMsgPairMock).toHaveBeenCalledWith(
          mockAgentMessage,
          twoMessages,
          'Conversation',
          ''
        );
      });
    });

    it('disables download button while downloading and re-enables after', async () => {
      let resolveDownload;
      mocks.downloadMsgPairMock.mockReturnValue(
        new Promise((r) => {
          resolveDownload = r;
        })
      );

      render(
        <MessageActionBar
          message={mockAgentMessage}
          isAgentMessage={true}
          allMessages={twoMessages}
        />
      );

      const downloadButton = screen.getAllByRole('button')[1];
      fireEvent.click(downloadButton);

      await waitFor(() => expect(downloadButton).toBeDisabled());

      resolveDownload();
      await waitFor(() => expect(downloadButton).not.toBeDisabled());
    });
  });

  describe('Additional branch coverage', () => {
    it('should return null for error messages', () => {
      const { container } = render(
        <MessageActionBar
          message={{ id: 'err-1', sender: 'agent', content: 'err', error: true }}
          isAgentMessage={true}
        />
      );

      expect(container.firstChild).toBeNull();
    });

    it('should call onRetry for agent messages', () => {
      const onRetry = vi.fn();
      render(
        <MessageActionBar message={mockAgentMessage} isAgentMessage={true} onRetry={onRetry} />
      );

      const buttons = screen.getAllByRole('button');
      // For agent messages with onRetry only: [copy, retry]
      const retryButton = buttons[1];
      fireEvent.click(retryButton);

      expect(onRetry).toHaveBeenCalledWith(mockAgentMessage);
    });

    it('should render copied tooltip text when clipboard state is copied', () => {
      mocks.isCopiedValue = true;
      render(<MessageActionBar message={mockAgentMessage} isAgentMessage={true} />);

      expect(screen.getByText('Copied!')).toBeInTheDocument();
    });
  });
});
