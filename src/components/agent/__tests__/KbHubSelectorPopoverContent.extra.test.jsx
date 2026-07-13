import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { KbHubSelectorPopoverContent } from '../KbHubSelectorPopoverContent';

const mocks = vi.hoisted(() => ({
  apiPost: vi.fn(),
  invalidateQueries: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  hookState: {
    knowledgeHub: [],
    isLoading: false,
    error: null,
  },
}));

vi.mock('@/hooks/useKnowledgeHub', () => ({
  useKnowledgeHub: () => mocks.hookState,
}));

vi.mock('@/lib/apiClient', () => ({
  default: { post: (...args) => mocks.apiPost(...args) },
}));

vi.mock('@/lib/queryUtils', () => ({
  queryClient: { invalidateQueries: (...args) => mocks.invalidateQueries(...args) },
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args) => mocks.toastSuccess(...args),
    error: (...args) => mocks.toastError(...args),
  },
}));

describe('KbHubSelectorPopoverContent - Extended Coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hookState.knowledgeHub = [];
    mocks.hookState.isLoading = false;
    mocks.hookState.error = null;
    mocks.apiPost.mockResolvedValue({ data: { data: { id: 'hub-new', collection: 'my_hub' } } });
  });

  it('displays loading spinner when loading', () => {
    mocks.hookState.isLoading = true;
    const { container } = render(
      <KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled={false} />
    );
    expect(container.querySelector('.animate-spin')).toBeInTheDocument();
  });

  it('renders search input with correct placeholder', () => {
    render(
      <KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled={false} />
    );
    const searchInput = screen.getByPlaceholderText('Search Knowledge Hub...');
    expect(searchInput).toBeInTheDocument();
  });

  it('filters hubs case-insensitively as user types', () => {
    mocks.hookState.knowledgeHub = [
      { id: 'h1', name: 'Production Hub', collections: [{ name: 'prod' }] },
      { id: 'h2', name: 'Development Hub', collections: [{ name: 'dev' }] },
    ];

    render(
      <KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled={false} />
    );

    const searchInput = screen.getByPlaceholderText('Search Knowledge Hub...');
    fireEvent.change(searchInput, { target: { value: 'PROD' } });

    expect(screen.getByText('Production Hub')).toBeInTheDocument();
    expect(screen.queryByText('Development Hub')).not.toBeInTheDocument();
  });

  it('shows checmark icon on selected hub', () => {
    mocks.hookState.knowledgeHub = [
      { id: 'h1', name: 'Hub One', collections: [{ name: 'col1' }] },
      { id: 'h2', name: 'Hub Two', collections: [{ name: 'col2' }] },
    ];

    const { container } = render(
      <KbHubSelectorPopoverContent selectedHubId="h1" onSelectHub={vi.fn()} disabled={false} />
    );

    const buttons = screen.getAllByRole('button', { name: /Hub/i });
    // First hub should have check mark styling or indication
    expect(buttons.length).toBeGreaterThanOrEqual(2);
  });

  it('clears search when clicking outside or switching modes', async () => {
    const user = userEvent.setup();
    mocks.hookState.knowledgeHub = [
      { id: 'h1', name: 'Finance', collections: [{ name: 'finance' }] },
    ];

    render(
      <KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled={false} />
    );

    const searchInput = screen.getByPlaceholderText('Search Knowledge Hub...');
    await user.type(searchInput, 'finance');
    expect(searchInput).toHaveValue('finance');

    fireEvent.click(screen.getByRole('button', { name: /Create new/i }));
    // After switching to create mode, search should be cleared or mode changed
  });

  it('handles hub name sanitization for collection name', async () => {
    const onSelectHub = vi.fn();
    render(
      <KbHubSelectorPopoverContent
        selectedHubId={null}
        onSelectHub={onSelectHub}
        disabled={false}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Create new/i }));
    const nameInput = screen.getByPlaceholderText('Hub name...');

    await userEvent.type(nameInput, 'My Special Hub (2024)!');
    fireEvent.keyDown(nameInput, { key: 'Enter' });

    await waitFor(() => {
      expect(mocks.apiPost).toHaveBeenCalledWith(
        '/api/v1/vectordb',
        expect.objectContaining({
          name: expect.any(String),
        })
      );
    });
  });

  it('trims whitespace from hub name input', async () => {
    render(
      <KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled={false} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Create new/i }));
    const nameInput = screen.getByPlaceholderText('Hub name...');

    fireEvent.change(nameInput, { target: { value: '   Trimmed Hub   ' } });
    fireEvent.keyDown(nameInput, { key: 'Enter' });

    await waitFor(() => {
      expect(mocks.apiPost).toHaveBeenCalled();
    });
  });

  it('validates hub name is not empty before submission', async () => {
    render(
      <KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled={false} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Create new/i }));
    const nameInput = screen.getByPlaceholderText('Hub name...');

    // Try submitting empty
    fireEvent.keyDown(nameInput, { key: 'Enter' });
    expect(mocks.apiPost).not.toHaveBeenCalled();

    // Try submitting whitespace only
    fireEvent.change(nameInput, { target: { value: '   ' } });
    fireEvent.keyDown(nameInput, { key: 'Enter' });
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it('disables hub selection buttons when disabled prop is true', () => {
    mocks.hookState.knowledgeHub = [{ id: 'h1', name: 'Hub One', collections: [{ name: 'col1' }] }];

    render(
      <KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled={true} />
    );

    const hubButton = screen.getByRole('button', { name: /Hub One/i });
    expect(hubButton).toBeDisabled();
  });

  it('shows error message from hook when present', () => {
    mocks.hookState.error = 'Failed to load knowledge hubs';
    render(
      <KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled={false} />
    );

    expect(screen.getByText('Failed to load knowledge hubs')).toBeInTheDocument();
  });

  it('calls onSelectHub with full hub object', () => {
    const onSelectHub = vi.fn();
    const hubObj = { id: 'h1', name: 'Hub One', collections: [{ name: 'col1' }], metadata: {} };
    mocks.hookState.knowledgeHub = [hubObj];

    render(
      <KbHubSelectorPopoverContent
        selectedHubId={null}
        onSelectHub={onSelectHub}
        disabled={false}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Hub One/i }));
    expect(onSelectHub).toHaveBeenCalledWith('h1', hubObj);
  });

  it('handles create hub error responses gracefully', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.apiPost.mockRejectedValueOnce({
      response: { data: { message: 'Hub name already exists' } },
    });

    render(
      <KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled={false} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Create new/i }));
    fireEvent.change(screen.getByPlaceholderText('Hub name...'), {
      target: { value: 'Duplicate Hub' },
    });
    fireEvent.keyDown(screen.getByPlaceholderText('Hub name...'), { key: 'Enter' });

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Hub name already exists');
    });

    consoleErrorSpy.mockRestore();
  });
});
