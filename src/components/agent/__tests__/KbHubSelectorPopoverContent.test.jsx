import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

describe('KbHubSelectorPopoverContent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hookState.knowledgeHub = [];
    mocks.hookState.isLoading = false;
    mocks.hookState.error = null;
    mocks.apiPost.mockResolvedValue({ data: { data: { id: 'hub-new', collection: 'my_hub' } } });
  });

  it('renders loading and error states from hook', () => {
    mocks.hookState.isLoading = true;
    const { rerender, container } = render(
      <KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled={false} />
    );
    expect(container.querySelector('.animate-spin')).toBeInTheDocument();

    mocks.hookState.isLoading = false;
    mocks.hookState.error = 'load failed';
    rerender(
      <KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled={false} />
    );
    expect(screen.getByText('load failed')).toBeInTheDocument();
  });

  it('renders empty states for no hubs and no search matches', () => {
    render(
      <KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled={false} />
    );
    expect(screen.getByText('No knowledge hubs available')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Search Knowledge Hub...'), {
      target: { value: 'abc' },
    });
    expect(screen.getByText('No hubs match your search')).toBeInTheDocument();
  });

  it('filters and selects hubs', () => {
    const onSelectHub = vi.fn();
    mocks.hookState.knowledgeHub = [
      { id: 'h1', name: 'Finance Hub', collections: [{ name: 'finance_docs' }] },
      { id: 'h2', name: 'HR Hub', collections: [{ name: 'hr_docs' }, { name: 'policies' }] },
    ];

    render(
      <KbHubSelectorPopoverContent selectedHubId="h2" onSelectHub={onSelectHub} disabled={false} />
    );

    fireEvent.change(screen.getByPlaceholderText('Search Knowledge Hub...'), {
      target: { value: 'finance' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Finance Hub/i }));
    expect(onSelectHub).toHaveBeenCalledWith(
      'h1',
      expect.objectContaining({ id: 'h1', name: 'Finance Hub' })
    );
  });

  it('creates a hub successfully and selects it', async () => {
    const onSelectHub = vi.fn();

    render(
      <KbHubSelectorPopoverContent
        selectedHubId={null}
        onSelectHub={onSelectHub}
        disabled={false}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Create new knowledge hub/i }));

    const input = screen.getByPlaceholderText('Hub name...');
    fireEvent.change(input, { target: { value: 'My Hub !!' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => {
      expect(mocks.apiPost).toHaveBeenCalledWith(
        '/api/v1/vectordb',
        expect.objectContaining({
          name: 'My Hub !!',
          collection: 'my_hub',
        })
      );
      expect(mocks.invalidateQueries).toHaveBeenCalled();
      expect(mocks.toastSuccess).toHaveBeenCalled();
      expect(onSelectHub).toHaveBeenCalledWith(
        'hub-new',
        expect.objectContaining({ name: 'My Hub !!' })
      );
    });
  });

  it('supports selecting optimistic created hub with explicit collections', async () => {
    const onSelectHub = vi.fn();
    mocks.apiPost.mockResolvedValueOnce({
      data: {
        data: {
          id: 'hub-collections',
          collection: 'ignored_collection',
          collections: [{ name: 'primary_collection' }],
        },
      },
    });

    render(
      <KbHubSelectorPopoverContent
        selectedHubId={null}
        onSelectHub={onSelectHub}
        disabled={false}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Create new knowledge hub/i }));
    fireEvent.change(screen.getByPlaceholderText('Hub name...'), {
      target: { value: 'Collections Hub' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create & select/i }));

    await waitFor(() => {
      expect(onSelectHub).toHaveBeenCalledWith(
        'hub-collections',
        expect.objectContaining({ collections: [{ name: 'primary_collection' }] })
      );
    });
  });

  it('handles create cancel and escape key reset', () => {
    render(
      <KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled={false} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Create new knowledge hub/i }));
    const input = screen.getByPlaceholderText('Hub name...');

    fireEvent.change(input, { target: { value: 'Temp Name' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.getByRole('button', { name: /Create new knowledge hub/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Create new knowledge hub/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: /Create new knowledge hub/i })).toBeInTheDocument();
  });

  it('shows create error toast on API failure', async () => {
    mocks.apiPost.mockRejectedValueOnce({ response: { data: { message: 'Hub create failed' } } });

    render(
      <KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled={false} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Create new knowledge hub/i }));
    fireEvent.change(screen.getByPlaceholderText('Hub name...'), { target: { value: 'My Hub' } });
    fireEvent.click(screen.getByRole('button', { name: /Create & select/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Hub create failed');
    });
  });

  it('ignores empty trimmed create name and handles missing id response', async () => {
    render(
      <KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled={false} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Create new knowledge hub/i }));
    const input = screen.getByPlaceholderText('Hub name...');

    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /Create & select/i }));
    expect(mocks.apiPost).not.toHaveBeenCalled();

    mocks.apiPost.mockResolvedValueOnce({ data: { data: { collection: 'no-id' } } });
    fireEvent.change(input, { target: { value: 'No Id Hub' } });
    fireEvent.click(screen.getByRole('button', { name: /Create & select/i }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to create knowledge hub');
    });
  });

  it('applies disabled state to hub actions', () => {
    mocks.hookState.knowledgeHub = [{ id: 'h1', name: 'Read Only', collections: [] }];
    render(<KbHubSelectorPopoverContent selectedHubId={null} onSelectHub={vi.fn()} disabled />);

    expect(screen.getByRole('button', { name: /Read Only/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Create new knowledge hub/i })).toBeDisabled();
  });
});
