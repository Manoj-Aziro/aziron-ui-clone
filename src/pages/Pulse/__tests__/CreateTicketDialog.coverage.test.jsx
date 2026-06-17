import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import CreateTicketDialog from '../CreateTicketDialog';

const mocks = vi.hoisted(() => ({
  pulseApi: {
    createTicket: vi.fn(),
  },
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock('@/services/pulseApiService', () => ({ pulseApi: mocks.pulseApi }));

vi.mock('sonner', () => ({ toast: mocks.toast }));

// Passthrough stubs for the dialog primitives so children render inline
// without portal/visibility gating from Radix.
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, children }) =>
    open ? <div data-testid="dialog">{children}</div> : null,
  DialogContent: ({ children }) => <div data-testid="dialog-content">{children}</div>,
  DialogDescription: ({ children }) => <p>{children}</p>,
  DialogFooter: ({ children }) => <div>{children}</div>,
  DialogHeader: ({ children }) => <div>{children}</div>,
  DialogTitle: ({ children }) => <h2>{children}</h2>,
}));

// Drivable Select stub: each SelectItem becomes a button that fires the
// parent Select's onValueChange via event delegation.
vi.mock('@/components/ui/select', () => ({
  Select: ({ value, onValueChange, children }) => (
    <div
      data-testid="select"
      data-value={value || ''}
      onClick={(e) => {
        const v = e.target.getAttribute?.('data-select-value');
        if (v != null) onValueChange(v);
      }}
    >
      {children}
    </div>
  ),
  SelectContent: ({ children }) => <div>{children}</div>,
  SelectItem: ({ value, children }) => (
    <button type="button" data-testid={`item-${value}`} data-select-value={value}>
      {children}
    </button>
  ),
  SelectTrigger: ({ children }) => <div className="trigger">{children}</div>,
  SelectValue: ({ placeholder }) => (
    <span data-testid={`placeholder-${placeholder}`}>{placeholder}</span>
  ),
}));

const CONNECTIONS = [
  {
    id: 'conn-1',
    repo_full_name: 'acme/widgets',
    repo_url: 'https://github.com/acme/widgets',
  },
  {
    id: 'conn-2',
    repo_full_name: 'acme/gadgets',
    repo_url: 'https://github.com/acme/gadgets',
  },
];

function renderDialog(props = {}) {
  const onOpenChange = vi.fn();
  const onCreated = vi.fn();
  const utils = render(
    <CreateTicketDialog
      open
      onOpenChange={onOpenChange}
      connections={CONNECTIONS}
      onCreated={onCreated}
      {...props}
    />,
  );
  return { onOpenChange, onCreated, ...utils };
}

beforeEach(() => {
  mocks.pulseApi.createTicket.mockReset();
  mocks.toast.error.mockReset();
  mocks.toast.success.mockReset();
});

describe('CreateTicketDialog', () => {
  it('renders nothing when closed', () => {
    const { container } = render(
      <CreateTicketDialog open={false} onOpenChange={vi.fn()} />,
    );
    expect(container.querySelector('[data-testid="dialog"]')).toBeNull();
  });

  it('renders the form, header text, and all select placeholders when open', () => {
    renderDialog();
    expect(screen.getByText('New ticket')).toBeInTheDocument();
    expect(
      screen.getByText('Bind a repo so the autonomous agent has the context to fix it.'),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Title')).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(
        "Describe the bug / incident — this becomes the agent's task.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('placeholder-Repository (required to launch a fix)'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('placeholder-Priority')).toBeInTheDocument();
    expect(screen.getByTestId('placeholder-Type')).toBeInTheDocument();
    expect(screen.getByTestId('placeholder-Model')).toBeInTheDocument();
  });

  it('renders connection, priority, type, and cloud-model options', () => {
    renderDialog();
    expect(screen.getByTestId('item-conn-1')).toHaveTextContent('acme/widgets');
    expect(screen.getByTestId('item-conn-2')).toHaveTextContent('acme/gadgets');
    ['low', 'medium', 'high', 'critical'].forEach((p) =>
      expect(screen.getByTestId(`item-${p}`)).toBeInTheDocument(),
    );
    ['bug', 'incident', 'task'].forEach((t) =>
      expect(screen.getByTestId(`item-${t}`)).toBeInTheDocument(),
    );
    ['claude-sonnet-4-6', 'claude-opus-4-1', 'gpt-5.4', 'gpt-4.1', 'grok-4'].forEach(
      (m) => expect(screen.getByTestId(`item-${m}`)).toBeInTheDocument(),
    );
  });

  it('blocks submit and shows an error when the title is blank/whitespace', async () => {
    const { onCreated } = renderDialog();
    const title = screen.getByPlaceholderText('Title');
    fireEvent.change(title, { target: { value: '   ' } });

    fireEvent.submit(title.closest('form'));

    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith('Title is required'),
    );
    expect(mocks.pulseApi.createTicket).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('submits a minimal ticket (title only, no selections) and trims values', async () => {
    mocks.pulseApi.createTicket.mockResolvedValue({});
    const { onCreated } = renderDialog();

    fireEvent.change(screen.getByPlaceholderText('Title'), {
      target: { value: '  Fix the crash  ' },
    });

    fireEvent.click(screen.getByText('Create ticket'));

    await waitFor(() => expect(mocks.pulseApi.createTicket).toHaveBeenCalledTimes(1));
    expect(mocks.pulseApi.createTicket).toHaveBeenCalledWith({
      title: 'Fix the crash',
      body: undefined,
      git_connection_id: undefined,
      repo_full_name: undefined,
      repo_url: undefined,
      priority: undefined,
      issue_type: undefined,
      llm_model: undefined,
    });
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith('Ticket created'),
    );
    expect(onCreated).toHaveBeenCalledTimes(1);
    expect(screen.getByPlaceholderText('Title')).toHaveValue('');
  });

  it('submits with all fields populated including a selected connection', async () => {
    mocks.pulseApi.createTicket.mockResolvedValue({});
    renderDialog();

    fireEvent.change(screen.getByPlaceholderText('Title'), {
      target: { value: 'Login broken' },
    });
    fireEvent.change(
      screen.getByPlaceholderText(
        "Describe the bug / incident — this becomes the agent's task.",
      ),
      { target: { value: '  users cannot log in  ' } },
    );

    fireEvent.click(screen.getByTestId('item-conn-2'));
    fireEvent.click(screen.getByTestId('item-high'));
    fireEvent.click(screen.getByTestId('item-incident'));
    fireEvent.click(screen.getByTestId('item-grok-4'));

    fireEvent.click(screen.getByText('Create ticket'));

    await waitFor(() => expect(mocks.pulseApi.createTicket).toHaveBeenCalledTimes(1));
    expect(mocks.pulseApi.createTicket).toHaveBeenCalledWith({
      title: 'Login broken',
      body: 'users cannot log in',
      git_connection_id: 'conn-2',
      repo_full_name: 'acme/gadgets',
      repo_url: 'https://github.com/acme/gadgets',
      priority: 'high',
      issue_type: 'incident',
      llm_model: 'grok-4',
    });
  });

  it('shows the API error message when createTicket rejects with one', async () => {
    mocks.pulseApi.createTicket.mockRejectedValue(new Error('boom from server'));
    const { onCreated } = renderDialog();

    fireEvent.change(screen.getByPlaceholderText('Title'), {
      target: { value: 'Title here' },
    });
    fireEvent.click(screen.getByText('Create ticket'));

    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith('boom from server'),
    );
    expect(mocks.toast.success).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText('Title')).toHaveValue('Title here');
  });

  it('falls back to a generic error message when the error has no message', async () => {
    mocks.pulseApi.createTicket.mockRejectedValue({});
    renderDialog();

    fireEvent.change(screen.getByPlaceholderText('Title'), {
      target: { value: 'Another title' },
    });
    fireEvent.click(screen.getByText('Create ticket'));

    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith('Failed to create ticket'),
    );
  });

  it('disables the submit button and shows the saving label while in flight', async () => {
    let resolveCreate;
    mocks.pulseApi.createTicket.mockReturnValue(
      new Promise((resolve) => {
        resolveCreate = resolve;
      }),
    );
    renderDialog();

    fireEvent.change(screen.getByPlaceholderText('Title'), {
      target: { value: 'In flight' },
    });
    fireEvent.click(screen.getByText('Create ticket'));

    const savingBtn = await screen.findByText('Creating…');
    expect(savingBtn).toBeDisabled();

    resolveCreate({});
    await waitFor(() => expect(screen.getByText('Create ticket')).toBeEnabled());
  });

  it('calls onOpenChange(false) when Cancel is clicked', () => {
    const { onOpenChange } = renderDialog();
    fireEvent.click(screen.getByText('Cancel'));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('defaults connections to [] so it renders without a connections prop', () => {
    render(<CreateTicketDialog open onOpenChange={vi.fn()} />);
    expect(
      screen.getByTestId('placeholder-Repository (required to launch a fix)'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('item-conn-1')).toBeNull();
  });

  it('does not throw when onCreated is omitted on a successful submit', async () => {
    mocks.pulseApi.createTicket.mockResolvedValue({});
    render(<CreateTicketDialog open onOpenChange={vi.fn()} connections={CONNECTIONS} />);

    fireEvent.change(screen.getByPlaceholderText('Title'), {
      target: { value: 'No callback' },
    });
    fireEvent.click(screen.getByText('Create ticket'));

    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith('Ticket created'),
    );
  });
});
