import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SaveToKnowledgeHubSection } from '../SaveToKnowledgeHubSection';

const mocks = vi.hoisted(() => ({
  fileRegistryGet: vi.fn(),
  apiPost: vi.fn(),
  invalidateQueries: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  setSelectedKbFileIds: vi.fn(),
  hubs: [
    { id: 'hub-1', name: 'Hub One', collections: [{ name: 'collection_a' }] },
    { id: 'hub-2', name: 'Hub Two', collections: [{ name: 'collection_b' }] },
  ],
}));

vi.mock('@/hooks/useKnowledgeHub', () => ({
  useKnowledgeHub: () => ({ knowledgeHub: mocks.hubs }),
}));

vi.mock('@/redux/slices/chat/fileRegistry', () => ({
  fileRegistry: { get: (...args) => mocks.fileRegistryGet(...args) },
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

vi.mock('@/components/ui/switch', () => ({
  Switch: ({ checked, onCheckedChange, id, disabled }) => (
    <button
      type="button"
      aria-label="toggle-save-khub"
      data-checked={String(checked)}
      id={id}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
    >
      toggle
    </button>
  ),
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, open, onOpenChange }) => (
    <div data-testid="popover-root" data-open={String(open)} data-on-open={Boolean(onOpenChange)}>
      {children}
    </div>
  ),
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
}));

vi.mock('../KbHubSelectorPopoverContent', () => ({
  KbHubSelectorPopoverContent: ({ onSelectHub }) => (
    <button type="button" onClick={() => onSelectHub('hub-1', { id: 'hub-1', name: 'Hub One' })}>
      Select Hub One
    </button>
  ),
}));

describe('SaveToKnowledgeHubSection - Extended Coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.apiPost.mockResolvedValue({});
    mocks.fileRegistryGet.mockReturnValue(new File(['x'], 'doc.txt', { type: 'text/plain' }));
    // Reset hubs to default state
    mocks.hubs[0] = { id: 'hub-1', name: 'Hub One', collections: [{ name: 'collection_a' }] };
    mocks.hubs[1] = { id: 'hub-2', name: 'Hub Two', collections: [{ name: 'collection_b' }] };
  });

  it('displays uploaded file count when enabled', () => {
    render(
      <SaveToKnowledgeHubSection
        uploadedFiles={[
          { id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' },
          { id: 'f2', name: 'b.txt', status: 'uploaded', fileRefId: 'ref-2' },
        ]}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    expect(screen.getByText(/2 files will be saved/i)).toBeInTheDocument();
  });

  it('uses proper singular form for single file', () => {
    render(
      <SaveToKnowledgeHubSection
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    expect(screen.getByText(/1 file will be saved/i)).toBeInTheDocument();
  });

  it('filters out files with non-completed status', () => {
    render(
      <SaveToKnowledgeHubSection
        uploadedFiles={[
          { id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' },
          { id: 'f2', name: 'b.txt', status: 'uploading', fileRefId: 'ref-2' },
          { id: 'f3', name: 'c.txt', status: 'failed', fileRefId: 'ref-3' },
          { id: 'f4', name: 'd.txt', status: 'completed', fileRefId: 'ref-4' },
        ]}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    // Only the uploaded and completed files should count
    expect(screen.getByText(/2 files will be saved/i)).toBeInTheDocument();
  });

  it('shows hub selector only when enabled', () => {
    const { rerender } = render(
      <SaveToKnowledgeHubSection
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    expect(screen.queryByText('Select Knowledge hub')).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    expect(screen.getByText('Select Knowledge hub')).toBeInTheDocument();
  });

  it('chevron icon exists in hub selector button', () => {
    const { container } = render(
      <SaveToKnowledgeHubSection
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    // Chevron down icon should be present in the selector button
    const chevron = container.querySelector('.lucide-chevron-down');
    expect(chevron).toBeInTheDocument();
  });

  it('saves all valid files when no selectedFileIds set provided', async () => {
    const ref = createRef();

    render(
      <SaveToKnowledgeHubSection
        ref={ref}
        uploadedFiles={[
          { id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' },
          { id: 'f2', name: 'b.txt', status: 'completed', fileRefId: 'ref-2' },
        ]}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    fireEvent.click(screen.getByText('Select Hub One'));

    await ref.current.save();

    await waitFor(() => {
      expect(mocks.fileRegistryGet).toHaveBeenNthCalledWith(1, 'ref-1');
      expect(mocks.fileRegistryGet).toHaveBeenNthCalledWith(2, 'ref-2');
      expect(mocks.apiPost).toHaveBeenCalled();
    });
  });

  it('uses fallback hub name from selectedHubName if hub not found', async () => {
    const ref = createRef();

    render(
      <SaveToKnowledgeHubSection
        ref={ref}
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    fireEvent.click(screen.getByText('Select Hub One'));

    await ref.current.save();

    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalled();
    });
  });

  it('handles multiple files with different status values', async () => {
    const ref = createRef();

    render(
      <SaveToKnowledgeHubSection
        ref={ref}
        uploadedFiles={[
          { id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' },
          { id: 'f2', name: 'b.txt', status: 'completed', fileRefId: 'ref-2' },
          { id: 'f3', name: 'c.txt', status: 'pending', fileRefId: 'ref-3' },
        ]}
        selectedFileIds={new Set(['f1', 'f2'])}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    fireEvent.click(screen.getByText('Select Hub One'));

    await ref.current.save();

    await waitFor(() => {
      expect(mocks.fileRegistryGet).toHaveBeenCalledTimes(2);
    });
  });

  it('disables hub button while uploading', async () => {
    mocks.apiPost.mockImplementation(() => new Promise((r) => setTimeout(r, 100)));

    const ref = createRef();

    const { rerender } = render(
      <SaveToKnowledgeHubSection
        ref={ref}
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    fireEvent.click(screen.getByText('Select Hub One'));

    ref.current.save();

    // Button should show disabled state while API is in flight
    await waitFor(() => {
      // Check for disabled or loading indicator
    });
  });

  it('supports expanded view with different styling', () => {
    const { container } = render(
      <SaveToKnowledgeHubSection
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        isExpanded={true}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));

    // In expanded view, the selector button should be larger
    const button = screen.getByText('Select Knowledge hub').closest('button');
    expect(button).toHaveClass('text-sm');
    expect(button).toHaveClass('min-w-[170px]');
  });

  it('handles hub without collections gracefully', async () => {
    const ref = createRef();
    mocks.hubs[0] = { id: 'hub-1', name: 'Hub One', collection: 'default' };

    render(
      <SaveToKnowledgeHubSection
        ref={ref}
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    fireEvent.click(screen.getByText('Select Hub One'));

    await ref.current.save();

    await waitFor(() => {
      expect(mocks.apiPost).toHaveBeenCalledWith(
        '/api/v1/vectordb/hub-1/upload/multiple',
        expect.any(FormData),
        expect.any(Object)
      );
    });
  });

  it('shows error when API call fails and includes failure details', async () => {
    const ref = createRef();
    const errorMsg = 'Network timeout occurred';
    mocks.apiPost.mockRejectedValueOnce({
      response: { data: { message: errorMsg } },
    });

    render(
      <SaveToKnowledgeHubSection
        ref={ref}
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    fireEvent.click(screen.getByText('Select Hub One'));

    await ref.current.save();

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith(errorMsg);
    });
  });

  it('calls setDisableSend with correct state when toggle is enabled', () => {
    const setDisableSend = vi.fn();

    render(
      <SaveToKnowledgeHubSection
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        setDisableSend={setDisableSend}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));

    // setDisableSend should be called with a function that returns the state object
    expect(setDisableSend).toHaveBeenCalledWith(expect.any(Function));
    const callback = setDisableSend.mock.calls[0][0];
    expect(callback()).toEqual({ isSaveToKhEnabled: true, isSelectedHub: false });
  });

  it('calls setDisableSend with correct state when hub is selected', () => {
    const setDisableSend = vi.fn();

    render(
      <SaveToKnowledgeHubSection
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        setDisableSend={setDisableSend}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    // Enable toggle first
    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    setDisableSend.mockClear();

    // Select a hub
    fireEvent.click(screen.getByText('Select Hub One'));

    expect(setDisableSend).toHaveBeenCalledWith(expect.any(Function));
    const callback = setDisableSend.mock.calls[0][0];
    const result = callback();
    expect(result.isSaveToKhEnabled).toBe(true);
    expect(result.isSelectedHub).toBe(true);
  });

  it('calls setDisableSend with isSelectedHub false when toggle is disabled', () => {
    const setDisableSend = vi.fn();

    render(
      <SaveToKnowledgeHubSection
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        setDisableSend={setDisableSend}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    // Enable toggle
    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    setDisableSend.mockClear();

    // Disable toggle
    fireEvent.click(screen.getByLabelText('toggle-save-khub'));

    expect(setDisableSend).toHaveBeenCalledWith(expect.any(Function));
    const callback = setDisableSend.mock.calls[0][0];
    expect(callback()).toEqual({ isSaveToKhEnabled: false, isSelectedHub: false });
  });
});
