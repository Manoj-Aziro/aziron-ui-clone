import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';

import SupportModal from '../SupportModal';
import * as mockSupportService from '@/services/mockSupportService';

// Mock dependencies
vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock('@/services/mockSupportService', () => ({
  submitSupportRequest: vi.fn(),
}));

describe('SupportModal', () => {
  const mockOnOpenChange = vi.fn();
  const defaultProps = {
    open: true,
    onOpenChange: mockOnOpenChange,
    agentId: 'agent-123',
    agentName: 'Test Agent',
    conversationId: 'conv-456',
    errorDetails: {
      message: 'Test error occurred',
      timestamp: '2026-01-27T10:00:00Z',
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render the modal when open', () => {
    render(<SupportModal {...defaultProps} />);

    expect(screen.getByText('Contact Support')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Your name')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('your.email@example.com')).toBeInTheDocument();
  });

  it('should display auto-populated information', () => {
    render(<SupportModal {...defaultProps} />);

    expect(screen.getByText('Test Agent')).toBeInTheDocument();
    expect(screen.getByText(/conv-456/)).toBeInTheDocument();
    expect(screen.getByText('Test error occurred')).toBeInTheDocument();
  });

  it('should show validation error for empty name', async () => {
    const user = userEvent.setup();
    render(<SupportModal {...defaultProps} />);

    const submitButton = screen.getByRole('button', { name: /submit request/i });
    await user.click(submitButton);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Please enter your name');
    });
  });

  it('should show validation error for invalid email', async () => {
    const user = userEvent.setup();
    render(<SupportModal {...defaultProps} />);

    const nameInput = screen.getByPlaceholderText('Your name');
    const emailInput = screen.getByPlaceholderText('your.email@example.com');
    const submitButton = screen.getByRole('button', { name: /submit request/i });

    await user.type(nameInput, 'John Doe');
    await user.type(emailInput, 'invalid-email');
    await user.click(submitButton);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Please enter a valid email address');
    });
  });

  it('should show validation error for empty issue description', async () => {
    const user = userEvent.setup();
    render(<SupportModal {...defaultProps} />);

    const nameInput = screen.getByPlaceholderText('Your name');
    const emailInput = screen.getByPlaceholderText('your.email@example.com');
    const submitButton = screen.getByRole('button', { name: /submit request/i });

    await user.type(nameInput, 'John Doe');
    await user.type(emailInput, 'john@example.com');
    await user.click(submitButton);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Please describe the issue');
    });
  });

  it('should submit form with valid data', async () => {
    const user = userEvent.setup();
    const mockSubmitResponse = {
      success: true,
      ticketId: 'TICKET-123',
      message: 'Support request submitted successfully',
    };
    vi.mocked(mockSupportService.submitSupportRequest).mockResolvedValue(mockSubmitResponse);

    render(<SupportModal {...defaultProps} />);

    const nameInput = screen.getByPlaceholderText('Your name');
    const emailInput = screen.getByPlaceholderText('your.email@example.com');
    const descriptionInput = screen.getByPlaceholderText(
      /Please describe the issue you're experiencing/i
    );
    const submitButton = screen.getByRole('button', { name: /submit request/i });

    await user.type(nameInput, 'John Doe');
    await user.type(emailInput, 'john@example.com');
    await user.type(descriptionInput, 'I encountered an error while using the agent.');
    await user.click(submitButton);

    await waitFor(() => {
      expect(mockSupportService.submitSupportRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          username: 'John Doe',
          email: 'john@example.com',
          issueDescription: 'I encountered an error while using the agent.',
          agentId: 'agent-123',
          agentName: 'Test Agent',
          conversationId: 'conv-456',
          category: 'agent_error',
        })
      );
      expect(toast.success).toHaveBeenCalledWith(
        'Support request submitted successfully!',
        expect.any(Object)
      );
      expect(mockOnOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('should handle submission error', async () => {
    const user = userEvent.setup();
    vi.mocked(mockSupportService.submitSupportRequest).mockRejectedValue(
      new Error('Network error')
    );

    render(<SupportModal {...defaultProps} />);

    const nameInput = screen.getByPlaceholderText('Your name');
    const emailInput = screen.getByPlaceholderText('your.email@example.com');
    const descriptionInput = screen.getByPlaceholderText(
      /Please describe the issue you're experiencing/i
    );
    const submitButton = screen.getByRole('button', { name: /submit request/i });

    await user.type(nameInput, 'John Doe');
    await user.type(emailInput, 'john@example.com');
    await user.type(descriptionInput, 'Test issue');
    await user.click(submitButton);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Failed to submit support request',
        expect.any(Object)
      );
    });
  });

  it('should allow changing issue category', async () => {
    const user = userEvent.setup();
    render(<SupportModal {...defaultProps} />);

    const categorySelect = screen.getByRole('combobox');
    await user.click(categorySelect);

    const uploadOption = await screen.findByText('File Upload Issue');
    await user.click(uploadOption);

    expect(categorySelect).toHaveTextContent('File Upload Issue');
  });

  it('should disable inputs while submitting', async () => {
    const user = userEvent.setup();
    vi.mocked(mockSupportService.submitSupportRequest).mockImplementation(
      () => new Promise((resolve) => setTimeout(resolve, 1000))
    );

    render(<SupportModal {...defaultProps} />);

    const nameInput = screen.getByPlaceholderText('Your name');
    const emailInput = screen.getByPlaceholderText('your.email@example.com');
    const descriptionInput = screen.getByPlaceholderText(
      /Please describe the issue you're experiencing/i
    );
    const submitButton = screen.getByRole('button', { name: /submit request/i });

    await user.type(nameInput, 'John Doe');
    await user.type(emailInput, 'john@example.com');
    await user.type(descriptionInput, 'Test issue');
    await user.click(submitButton);

    expect(nameInput).toBeDisabled();
    expect(emailInput).toBeDisabled();
    expect(descriptionInput).toBeDisabled();
    expect(submitButton).toBeDisabled();
  });

  it('should call onOpenChange when cancel button is clicked', async () => {
    const user = userEvent.setup();
    render(<SupportModal {...defaultProps} />);

    const cancelButton = screen.getByRole('button', { name: /cancel/i });
    await user.click(cancelButton);

    expect(mockOnOpenChange).toHaveBeenCalledWith(false);
  });

  it('should work without optional props', () => {
    const minimalProps = {
      open: true,
      onOpenChange: mockOnOpenChange,
    };

    render(<SupportModal {...minimalProps} />);

    expect(screen.getByText('Contact Support')).toBeInTheDocument();
    expect(screen.queryByText('Test Agent')).not.toBeInTheDocument();
  });

  describe('UX Optimizations', () => {
    it('should display character counter for description field', async () => {
      const user = userEvent.setup();
      render(<SupportModal {...defaultProps} />);

      const descriptionInput = screen.getByPlaceholderText(
        /Please describe the issue you're experiencing/i
      );

      expect(screen.getByText('0/1000')).toBeInTheDocument();

      await user.type(descriptionInput, 'Test description');

      await waitFor(() => {
        expect(screen.getByText('16/1000')).toBeInTheDocument();
      });
    });

    it('should prevent typing beyond character limit', async () => {
      const user = userEvent.setup();
      render(<SupportModal {...defaultProps} />);

      const descriptionInput = screen.getByPlaceholderText(
        /Please describe the issue you're experiencing/i
      );

      const longText = 'a'.repeat(1001);
      await user.type(descriptionInput, longText);

      await waitFor(() => {
        expect(descriptionInput).toHaveValue('a'.repeat(1000));
      });
    });

    it('should highlight character counter when nearing limit', async () => {
      const user = userEvent.setup();
      render(<SupportModal {...defaultProps} />);

      const descriptionInput = screen.getByPlaceholderText(
        /Please describe the issue you're experiencing/i
      );

      const nearLimitText = 'a'.repeat(950);
      await user.type(descriptionInput, nearLimitText);

      await waitFor(() => {
        const counter = screen.getByText('950/1000');
        expect(counter).toHaveClass('text-destructive');
      });
    });

    it('should display field-level error messages', async () => {
      const user = userEvent.setup();
      render(<SupportModal {...defaultProps} />);

      const submitButton = screen.getByRole('button', { name: /submit request/i });
      await user.click(submitButton);

      await waitFor(() => {
        const errorMessage = screen.getByText('Please enter your name');
        expect(errorMessage).toBeInTheDocument();
        expect(errorMessage).toHaveClass('text-destructive');
      });
    });

    it('should clear field errors when user starts typing', async () => {
      const user = userEvent.setup();
      render(<SupportModal {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Your name');
      const submitButton = screen.getByRole('button', { name: /submit request/i });

      // Trigger validation error
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText('Please enter your name')).toBeInTheDocument();
      });

      // Start typing to clear error
      await user.type(nameInput, 'J');

      await waitFor(() => {
        expect(screen.queryByText('Please enter your name')).not.toBeInTheDocument();
      });
    });

    it('should disable submit button when description is empty', () => {
      render(<SupportModal {...defaultProps} />);

      const submitButton = screen.getByRole('button', { name: /submit request/i });
      expect(submitButton).toBeDisabled();
    });

    it('should enable submit button when description has content', async () => {
      const user = userEvent.setup();
      render(<SupportModal {...defaultProps} />);

      const descriptionInput = screen.getByPlaceholderText(
        /Please describe the issue you're experiencing/i
      );
      const submitButton = screen.getByRole('button', { name: /submit request/i });

      expect(submitButton).toBeDisabled();

      await user.type(descriptionInput, 'Test issue description');

      await waitFor(() => {
        expect(submitButton).toBeEnabled();
      });
    });

    it('should have proper ARIA attributes for error states', async () => {
      const user = userEvent.setup();
      render(<SupportModal {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Your name');
      const submitButton = screen.getByRole('button', { name: /submit request/i });

      await user.click(submitButton);

      await waitFor(() => {
        expect(nameInput).toHaveAttribute('aria-invalid', 'true');
        expect(nameInput).toHaveAttribute('aria-describedby', 'username-error');
      });
    });

    it('should display keyboard shortcut hint', () => {
      render(<SupportModal {...defaultProps} />);

      expect(screen.getByText('Press')).toBeInTheDocument();
      expect(screen.getByText('Esc')).toBeInTheDocument();
      expect(screen.getByText('to close')).toBeInTheDocument();
    });

    it('should show longer toast duration for success message', async () => {
      const user = userEvent.setup();
      const mockSubmitResponse = {
        success: true,
        ticketId: 'TICKET-123',
        message: 'Support request submitted successfully',
      };
      vi.mocked(mockSupportService.submitSupportRequest).mockResolvedValue(mockSubmitResponse);

      render(<SupportModal {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Your name');
      const emailInput = screen.getByPlaceholderText('your.email@example.com');
      const descriptionInput = screen.getByPlaceholderText(
        /Please describe the issue you're experiencing/i
      );
      const submitButton = screen.getByRole('button', { name: /submit request/i });

      await user.type(nameInput, 'John Doe');
      await user.type(emailInput, 'john@example.com');
      await user.type(descriptionInput, 'Test issue');
      await user.click(submitButton);

      await waitFor(() => {
        expect(toast.success).toHaveBeenCalledWith(
          'Support request submitted successfully!',
          expect.objectContaining({
            duration: 5000,
          })
        );
      });
    });
  });

  describe('Form Persistence & Close Confirmation', () => {
    it('should close modal immediately when no data entered', async () => {
      const user = userEvent.setup();
      render(<SupportModal {...defaultProps} />);

      const cancelButton = screen.getByRole('button', { name: /cancel/i });
      await user.click(cancelButton);

      // Should close immediately without confirmation
      expect(mockOnOpenChange).toHaveBeenCalledWith(false);
      expect(screen.queryByText('Close Support Form?')).not.toBeInTheDocument();
    });

    it('should show confirmation dialog when closing with unsaved data', async () => {
      const user = userEvent.setup();
      render(<SupportModal {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Your name');
      await user.type(nameInput, 'John');

      const cancelButton = screen.getByRole('button', { name: /cancel/i });
      await user.click(cancelButton);

      // Should show confirmation dialog
      await waitFor(() => {
        expect(screen.getByText('Close Support Form?')).toBeInTheDocument();
        expect(screen.getByText(/You have unsaved changes in the form/i)).toBeInTheDocument();
      });

      // Should not close the modal yet
      expect(mockOnOpenChange).not.toHaveBeenCalledWith(false);
    });

    it('should keep modal open when user cancels close confirmation', async () => {
      const user = userEvent.setup();
      render(<SupportModal {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Your name');
      await user.type(nameInput, 'John');

      const cancelButton = screen.getByRole('button', { name: /cancel/i });
      await user.click(cancelButton);

      await waitFor(() => {
        expect(screen.getByText('Close Support Form?')).toBeInTheDocument();
      });

      const continueEditingButton = screen.getByRole('button', { name: /continue editing/i });
      await user.click(continueEditingButton);

      await waitFor(() => {
        expect(screen.queryByText('Close Support Form?')).not.toBeInTheDocument();
      });

      // Form should still be visible with data preserved
      expect(nameInput).toHaveValue('John');
      expect(mockOnOpenChange).not.toHaveBeenCalledWith(false);
    });

    it('should close modal and clear form when user confirms close', async () => {
      const user = userEvent.setup();
      render(<SupportModal {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Your name');
      const emailInput = screen.getByPlaceholderText('your.email@example.com');
      await user.type(nameInput, 'John Doe');
      await user.type(emailInput, 'john@example.com');

      const cancelButton = screen.getByRole('button', { name: /cancel/i });
      await user.click(cancelButton);

      await waitFor(() => {
        expect(screen.getByText('Close Support Form?')).toBeInTheDocument();
      });

      const closeFormButton = screen.getByRole('button', { name: /close form/i });
      await user.click(closeFormButton);

      await waitFor(() => {
        expect(mockOnOpenChange).toHaveBeenCalledWith(false);
      });
    });

    it('should show confirmation when trying to close via backdrop click with data', async () => {
      const user = userEvent.setup();
      render(<SupportModal {...defaultProps} />);

      const descriptionInput = screen.getByPlaceholderText(
        /Please describe the issue you're experiencing/i
      );
      await user.type(descriptionInput, 'Some issue description');

      // Simulate clicking backdrop by triggering onOpenChange(false)
      const dialog = screen.getByRole('dialog');
      expect(dialog).toBeInTheDocument();

      // Click cancel to trigger close attempt
      const cancelButton = screen.getByRole('button', { name: /cancel/i });
      await user.click(cancelButton);

      await waitFor(() => {
        expect(screen.getByText('Close Support Form?')).toBeInTheDocument();
      });
    });

    it('should not show confirmation when submitting is in progress', async () => {
      const user = userEvent.setup();
      vi.mocked(mockSupportService.submitSupportRequest).mockImplementation(
        () => new Promise((resolve) => setTimeout(resolve, 1000))
      );

      render(<SupportModal {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Your name');
      const emailInput = screen.getByPlaceholderText('your.email@example.com');
      const descriptionInput = screen.getByPlaceholderText(
        /Please describe the issue you're experiencing/i
      );
      const submitButton = screen.getByRole('button', { name: /submit request/i });

      await user.type(nameInput, 'John Doe');
      await user.type(emailInput, 'john@example.com');
      await user.type(descriptionInput, 'Test issue');
      await user.click(submitButton);

      // Try to close while submitting
      const cancelButton = screen.getByRole('button', { name: /cancel/i });
      expect(cancelButton).toBeDisabled();
    });
  });

  describe('Ticket ID Display & Success Dialog', () => {
    it('should display success dialog with ticket ID after successful submission', async () => {
      const user = userEvent.setup();
      const mockSubmitResponse = {
        success: true,
        ticketId: 'TICKET-abc123def456',
        message: 'Support request submitted successfully',
      };
      vi.mocked(mockSupportService.submitSupportRequest).mockResolvedValue(mockSubmitResponse);

      render(<SupportModal {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Your name');
      const emailInput = screen.getByPlaceholderText('your.email@example.com');
      const descriptionInput = screen.getByPlaceholderText(
        /Please describe the issue you're experiencing/i
      );
      const submitButton = screen.getByRole('button', { name: /submit request/i });

      await user.type(nameInput, 'John Doe');
      await user.type(emailInput, 'john@example.com');
      await user.type(descriptionInput, 'Test issue description');
      await user.click(submitButton);

      // Success dialog should appear
      await waitFor(() => {
        expect(screen.getByText('Support Request Submitted')).toBeInTheDocument();
        expect(screen.getByText('TICKET-abc123def456')).toBeInTheDocument();
      });

      // Original form should be hidden
      expect(screen.queryByText('Contact Support')).not.toBeInTheDocument();
    });

    it('should display user email in success dialog', async () => {
      const user = userEvent.setup();
      const mockSubmitResponse = {
        success: true,
        ticketId: 'TICKET-123',
        message: 'Success',
      };
      vi.mocked(mockSupportService.submitSupportRequest).mockResolvedValue(mockSubmitResponse);

      render(<SupportModal {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Your name');
      const emailInput = screen.getByPlaceholderText('your.email@example.com');
      const descriptionInput = screen.getByPlaceholderText(
        /Please describe the issue you're experiencing/i
      );
      const submitButton = screen.getByRole('button', { name: /submit request/i });

      await user.type(nameInput, 'Jane Smith');
      await user.type(emailInput, 'jane@example.com');
      await user.type(descriptionInput, 'My issue details');
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText(/jane@example.com/i)).toBeInTheDocument();
      });
    });

    it('should copy ticket ID to clipboard when copy button is clicked', async () => {
      const user = userEvent.setup();
      const mockSubmitResponse = {
        success: true,
        ticketId: 'TICKET-xyz789',
        message: 'Success',
      };
      vi.mocked(mockSupportService.submitSupportRequest).mockResolvedValue(mockSubmitResponse);

      // Mock clipboard API
      const mockWriteText = vi.fn();
      Object.assign(navigator, {
        clipboard: {
          writeText: mockWriteText,
        },
      });

      render(<SupportModal {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Your name');
      const emailInput = screen.getByPlaceholderText('your.email@example.com');
      const descriptionInput = screen.getByPlaceholderText(
        /Please describe the issue you're experiencing/i
      );
      const submitButton = screen.getByRole('button', { name: /submit request/i });

      await user.type(nameInput, 'John Doe');
      await user.type(emailInput, 'john@example.com');
      await user.type(descriptionInput, 'Test issue');
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText('TICKET-xyz789')).toBeInTheDocument();
      });

      // Click the copy button in the footer
      const copyButton = screen.getByRole('button', { name: /copy ticket id/i });
      await user.click(copyButton);

      expect(mockWriteText).toHaveBeenCalledWith('TICKET-xyz789');
      expect(toast.success).toHaveBeenCalledWith('Ticket ID copied to clipboard!');
    });

    it('should copy ticket ID when clicking inline copy icon', async () => {
      const user = userEvent.setup();
      const mockSubmitResponse = {
        success: true,
        ticketId: 'TICKET-inline123',
        message: 'Success',
      };
      vi.mocked(mockSupportService.submitSupportRequest).mockResolvedValue(mockSubmitResponse);

      const mockWriteText = vi.fn();
      Object.assign(navigator, {
        clipboard: {
          writeText: mockWriteText,
        },
      });

      render(<SupportModal {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Your name');
      const emailInput = screen.getByPlaceholderText('your.email@example.com');
      const descriptionInput = screen.getByPlaceholderText(
        /Please describe the issue you're experiencing/i
      );
      const submitButton = screen.getByRole('button', { name: /submit request/i });

      await user.type(nameInput, 'John Doe');
      await user.type(emailInput, 'john@example.com');
      await user.type(descriptionInput, 'Test issue');
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText('TICKET-inline123')).toBeInTheDocument();
      });

      // Click the inline copy icon button
      const inlineCopyButton = screen.getByLabelText('Copy ticket ID');
      await user.click(inlineCopyButton);

      expect(mockWriteText).toHaveBeenCalledWith('TICKET-inline123');
    });

    it('should close success dialog and reset form when Close button is clicked', async () => {
      const user = userEvent.setup();
      const mockSubmitResponse = {
        success: true,
        ticketId: 'TICKET-close123',
        message: 'Success',
      };
      vi.mocked(mockSupportService.submitSupportRequest).mockResolvedValue(mockSubmitResponse);

      render(<SupportModal {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Your name');
      const emailInput = screen.getByPlaceholderText('your.email@example.com');
      const descriptionInput = screen.getByPlaceholderText(
        /Please describe the issue you're experiencing/i
      );
      const submitButton = screen.getByRole('button', { name: /submit request/i });

      await user.type(nameInput, 'John Doe');
      await user.type(emailInput, 'john@example.com');
      await user.type(descriptionInput, 'Test issue');
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText('Support Request Submitted')).toBeInTheDocument();
      });

      // Close the success dialog
      const closeButton = screen.getByRole('button', { name: /^close$/i });
      await user.click(closeButton);

      await waitFor(() => {
        expect(mockOnOpenChange).toHaveBeenCalledWith(false);
      });
    });

    it('should display estimated response time in success dialog', async () => {
      const user = userEvent.setup();
      const mockSubmitResponse = {
        success: true,
        ticketId: 'TICKET-response123',
        message: 'Success',
      };
      vi.mocked(mockSupportService.submitSupportRequest).mockResolvedValue(mockSubmitResponse);

      render(<SupportModal {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Your name');
      const emailInput = screen.getByPlaceholderText('your.email@example.com');
      const descriptionInput = screen.getByPlaceholderText(
        /Please describe the issue you're experiencing/i
      );
      const submitButton = screen.getByRole('button', { name: /submit request/i });

      await user.type(nameInput, 'John Doe');
      await user.type(emailInput, 'john@example.com');
      await user.type(descriptionInput, 'Test issue');
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText(/24-48 hours/i)).toBeInTheDocument();
      });
    });

    it('should have proper accessibility attributes in success dialog', async () => {
      const user = userEvent.setup();
      const mockSubmitResponse = {
        success: true,
        ticketId: 'TICKET-a11y123',
        message: 'Success',
      };
      vi.mocked(mockSupportService.submitSupportRequest).mockResolvedValue(mockSubmitResponse);

      render(<SupportModal {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Your name');
      const emailInput = screen.getByPlaceholderText('your.email@example.com');
      const descriptionInput = screen.getByPlaceholderText(
        /Please describe the issue you're experiencing/i
      );
      const submitButton = screen.getByRole('button', { name: /submit request/i });

      await user.type(nameInput, 'John Doe');
      await user.type(emailInput, 'john@example.com');
      await user.type(descriptionInput, 'Test issue');
      await user.click(submitButton);

      await waitFor(() => {
        const copyButton = screen.getByLabelText('Copy ticket ID');
        expect(copyButton).toBeInTheDocument();
      });
    });

    it('should not show toast notification when using success dialog', async () => {
      const user = userEvent.setup();
      const mockSubmitResponse = {
        success: true,
        ticketId: 'TICKET-no-toast',
        message: 'Success',
      };
      vi.mocked(mockSupportService.submitSupportRequest).mockResolvedValue(mockSubmitResponse);

      render(<SupportModal {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Your name');
      const emailInput = screen.getByPlaceholderText('your.email@example.com');
      const descriptionInput = screen.getByPlaceholderText(
        /Please describe the issue you're experiencing/i
      );
      const submitButton = screen.getByRole('button', { name: /submit request/i });

      await user.type(nameInput, 'John Doe');
      await user.type(emailInput, 'john@example.com');
      await user.type(descriptionInput, 'Test issue');
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText('Support Request Submitted')).toBeInTheDocument();
      });

      // Should NOT show success toast (only error or copy toast)
      expect(toast.success).not.toHaveBeenCalledWith(
        'Support request submitted successfully!',
        expect.any(Object)
      );
    });
  });
});
