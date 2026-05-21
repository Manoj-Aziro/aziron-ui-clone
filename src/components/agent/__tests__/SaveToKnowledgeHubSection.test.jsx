import { createRef } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SaveToKnowledgeHubSection } from '../SaveToKnowledgeHubSection';

const mocks = vi.hoisted(() => ({
  fileRegistryGet: vi.fn(),
  apiPost: vi.fn(),
  invalidateQueries: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  setSelectedKbFileIds: vi.fn(),
  hubs: [{ id: 'hub-1', name: 'Hub One', collections: [{ name: 'collection_a' }] }],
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

describe('SaveToKnowledgeHubSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.apiPost.mockResolvedValue({});
    mocks.fileRegistryGet.mockReturnValue(new File(['x'], 'doc.txt', { type: 'text/plain' }));
  });

  it('returns null when no uploaded files are provided', () => {
    const { container } = render(
      <SaveToKnowledgeHubSection uploadedFiles={[]} setDisableSend={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('toggles enabled state and notifies parent', () => {
    const onEnabledChange = vi.fn();
    render(
      <SaveToKnowledgeHubSection
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        onEnabledChange={onEnabledChange}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));

    expect(onEnabledChange).toHaveBeenCalledWith(true);
    expect(mocks.toastError).toHaveBeenCalledWith(
      'Please select at least one file to save to Knowledge Hub'
    );
    expect(screen.getByText('Select Knowledge hub')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    expect(onEnabledChange).toHaveBeenCalledWith(false);
  });

  it('saves selected files successfully via imperative ref', async () => {
    const onEnabledChange = vi.fn();
    const ref = createRef();

    render(
      <SaveToKnowledgeHubSection
        ref={ref}
        uploadedFiles={[
          { id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' },
          { id: 'f2', name: 'b.txt', status: 'completed', fileRefId: 'ref-2' },
        ]}
        selectedFileIds={new Set(['f2'])}
        onEnabledChange={onEnabledChange}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    fireEvent.click(screen.getByText('Select Hub One'));

    await ref.current.save();

    await waitFor(() => {
      expect(mocks.fileRegistryGet).toHaveBeenCalledWith('ref-2');
      expect(mocks.apiPost).toHaveBeenCalled();
      expect(mocks.invalidateQueries).toHaveBeenCalled();
      expect(mocks.toastSuccess).toHaveBeenCalled();
      expect(onEnabledChange).toHaveBeenCalledWith(false);
    });
  });

  it('exits save early when no file references can be resolved', async () => {
    const ref = createRef();
    mocks.fileRegistryGet.mockReturnValue(null);

    render(
      <SaveToKnowledgeHubSection
        ref={ref}
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'missing' }]}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    fireEvent.click(screen.getByText('Select Hub One'));
    await ref.current.save();

    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it('returns early when save is called before enabling or selecting a hub', async () => {
    const ref = createRef();

    render(
      <SaveToKnowledgeHubSection
        ref={ref}
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    await ref.current.save();
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it('wires popover open-change callback and supports expanded label', () => {
    render(
      <SaveToKnowledgeHubSection
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        isExpanded
        setDisableSend={vi.fn()}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    expect(screen.getByTestId('popover-root')).toHaveAttribute('data-on-open', 'true');
    expect(screen.getByText('Select Knowledge hub')).toBeInTheDocument();
  });

  it('shows API error toast when save fails', async () => {
    const ref = createRef();
    mocks.apiPost.mockRejectedValueOnce({ response: { data: { message: 'Upload failed' } } });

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
      expect(mocks.toastError).toHaveBeenCalledWith('Upload failed');
    });
  });

  it('calls setDisableSend with correct state when toggle is enabled', () => {
    const setDisableSend = vi.fn();

    render(
      <SaveToKnowledgeHubSection
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        setDisableSend={setDisableSend}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));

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

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    setDisableSend.mockClear();

    fireEvent.click(screen.getByText('Select Hub One'));

    expect(setDisableSend).toHaveBeenCalledWith(expect.any(Function));
    const callback = setDisableSend.mock.calls[0][0];
    const result = callback();
    expect(result.isSaveToKhEnabled).toBe(true);
    expect(result.isSelectedHub).toBe(true);
  });

  it('calls setDisableSend with false state when toggle is disabled', () => {
    const setDisableSend = vi.fn();

    render(
      <SaveToKnowledgeHubSection
        uploadedFiles={[{ id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' }]}
        setDisableSend={setDisableSend}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    setDisableSend.mockClear();

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));

    expect(setDisableSend).toHaveBeenCalledWith(expect.any(Function));
    const callback = setDisableSend.mock.calls[0][0];
    expect(callback()).toEqual({ isSaveToKhEnabled: false, isSelectedHub: false });
  });

  it('calls setSelectedKbFileIds with all file IDs when hub is selected', () => {
    render(
      <SaveToKnowledgeHubSection
        uploadedFiles={[
          { id: 'f1', name: 'a.txt', status: 'uploaded', fileRefId: 'ref-1' },
          { id: 'f2', name: 'b.txt', status: 'completed', fileRefId: 'ref-2' },
        ]}
        setSelectedKbFileIds={mocks.setSelectedKbFileIds}
        setDisableSend={vi.fn()}
      />
    );

    fireEvent.click(screen.getByLabelText('toggle-save-khub'));
    fireEvent.click(screen.getByText('Select Hub One'));

    expect(mocks.setSelectedKbFileIds).toHaveBeenCalledWith(expect.any(Function));

    // Verify the callback correctly adds file IDs to a Set
    const callback = mocks.setSelectedKbFileIds.mock.calls[0][0];
    const prevSet = new Set();
    const newSet = callback(prevSet);
    expect(newSet.has('f1')).toBe(true);
    expect(newSet.has('f2')).toBe(true);
  });
});
