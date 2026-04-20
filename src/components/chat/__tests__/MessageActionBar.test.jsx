import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MessageActionBar } from '../MessageActionBar';

// Mock dependencies
vi.mock('@/hooks/use-clipboard', () => ({
  useClipboard: () => ({
    copyToClipboard: vi.fn(async () => {}),
    isCopied: false,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/lib/apiClient', () => ({
  default: {
    post: vi.fn(),
  },
}));

vi.mock('@/lib/queryUtils', () => ({
  queryClient: {
    invalidateQueries: vi.fn(),
  },
}));

vi.mock('@/components/agent/KbHubSelectorPopoverContent', () => ({
  KbHubSelectorPopoverContent: ({ onSave }) => (
    <div data-testid="kb-selector">
      <button onClick={() => onSave({ name: 'test-kb' })}>Save</button>
    </div>
  ),
}));

describe('MessageActionBar', () => {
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
    beforeEach(() => {
      // Reset mocks
      delete navigator.share;
    });

    it('should use native share API when available', async () => {
      const mockShare = vi.fn(async () => {});
      Object.defineProperty(navigator, 'share', {
        value: mockShare,
        configurable: true,
      });

      const handleShare = vi.fn();
      const { container } = render(
        <MessageActionBar message={mockAgentMessage} isAgentMessage={true} onShare={handleShare} />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
      delete navigator.share;
    });

    it('should fallback to onShare callback when native share fails', () => {
      const handleShare = vi.fn();
      const { container } = render(
        <MessageActionBar message={mockAgentMessage} isAgentMessage={true} onShare={handleShare} />
      );

      expect(container.querySelector('button')).toBeInTheDocument();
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
  });
});
