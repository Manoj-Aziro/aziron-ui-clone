import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import CreateTicketDialog from '../CreateTicketDialog';

const mocks = vi.hoisted(() => ({
  pulseApi: {
    createTicket: vi.fn(),
  },
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: mocks.pulseApi,
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args) => mocks.toastError(...args),
    success: (...args) => mocks.toastSuccess(...args),
  },
}));

describe('CreateTicketDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.pulseApi.createTicket.mockResolvedValue({ id: 'ticket-1' });
  });

  it('renders the dialog with connections when open', () => {
    render(
      <CreateTicketDialog
        open
        onOpenChange={vi.fn()}
        connections={[{ id: 'c1', repo_full_name: 'org/repo', repo_url: 'https://x' }]}
        onCreated={vi.fn()}
      />
    );
    expect(screen.getByText('New ticket')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Title')).toBeInTheDocument();
  });

  it('renders nothing visible when closed', () => {
    render(<CreateTicketDialog open={false} onOpenChange={vi.fn()} connections={[]} />);
    expect(screen.queryByText('New ticket')).not.toBeInTheDocument();
  });

  it('shows a validation error when submitting without a title', async () => {
    render(<CreateTicketDialog open onOpenChange={vi.fn()} connections={[]} onCreated={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /create ticket/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Title is required');
    });
    expect(mocks.pulseApi.createTicket).not.toHaveBeenCalled();
  });

  it('creates a ticket and resets the form on success', async () => {
    const onCreated = vi.fn();
    render(
      <CreateTicketDialog
        open
        onOpenChange={vi.fn()}
        connections={[{ id: 'c1', repo_full_name: 'org/repo', repo_url: 'https://x' }]}
        onCreated={onCreated}
      />
    );
    fireEvent.change(screen.getByPlaceholderText('Title'), { target: { value: 'My bug' } });
    fireEvent.change(
      screen.getByPlaceholderText(/Describe the bug/),
      { target: { value: 'It broke' } }
    );
    fireEvent.click(screen.getByRole('button', { name: /create ticket/i }));

    await waitFor(() => {
      expect(mocks.pulseApi.createTicket).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'My bug', body: 'It broke' })
      );
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Ticket created');
    expect(onCreated).toHaveBeenCalled();
  });

  it('surfaces an error toast when creation fails', async () => {
    mocks.pulseApi.createTicket.mockRejectedValue(new Error('boom'));
    render(<CreateTicketDialog open onOpenChange={vi.fn()} connections={[]} onCreated={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText('Title'), { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: /create ticket/i }));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('boom');
    });
  });

  it('closes via the Cancel button', () => {
    const onOpenChange = vi.fn();
    render(<CreateTicketDialog open onOpenChange={onOpenChange} connections={[]} />);
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
