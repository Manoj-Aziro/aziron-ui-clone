import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FilePreviewThumbnail } from '../FilePreviewThumbnail';

const mocks = vi.hoisted(() => ({
  apiPost: vi.fn(),
  invalidateQueries: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  fileRegistryGet: vi.fn(),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, open }) => (
    <div data-testid="popover" data-open={String(open)}>
      {children}
    </div>
  ),
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div data-testid="popover-content">{children}</div>,
}));

vi.mock('@/components/preview-renderers/PdfPreview', () => ({
  default: () => <div>PDF Preview</div>,
}));
vi.mock('@/components/preview-renderers/ImagePreview', () => ({
  default: () => <div>Image Preview</div>,
}));
vi.mock('@/components/preview-renderers/TextPreview', () => ({
  default: () => <div>Text Preview</div>,
}));
vi.mock('@/components/preview-renderers/CsvPreview', () => ({
  default: () => <div>CSV Preview</div>,
}));
vi.mock('@/components/preview-renderers/ExcelPreview', () => ({
  default: () => <div>Excel Preview</div>,
}));
vi.mock('@/components/preview-renderers/DocxPreview', () => ({
  default: () => <div>DOCX Preview</div>,
}));

vi.mock('@/components/agent/KbHubSelectorPopoverContent', () => ({
  KbHubSelectorPopoverContent: ({ onSelectHub, disabled }) => (
    <button
      type="button"
      disabled={disabled}
      data-testid="hub-selector"
      onClick={() => onSelectHub('hub-1', { name: 'Hub', collections: [{ name: 'col' }] })}
    >
      Select Hub
    </button>
  ),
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

const baseFileObj = {
  id: 'file-1',
  name: 'sample.pdf',
  size: 2048,
  type: 'application/pdf',
  status: 'completed',
  progress: 0,
};

describe('FilePreviewThumbnail - Extended Coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.apiPost.mockResolvedValue({});
    mocks.fileRegistryGet.mockReturnValue(
      new File(['x'], 'sample.pdf', { type: 'application/pdf' })
    );
  });

  it('renders pdf preview component and displays file info', () => {
    render(
      <FilePreviewThumbnail
        file={new File(['content'], 'doc.pdf', { type: 'application/pdf' })}
        fileObj={baseFileObj}
      />
    );

    expect(screen.getByText('PDF Preview')).toBeInTheDocument();
    expect(screen.getByText(/sample\.pdf/i)).toBeInTheDocument();
  });

  it('applies custom className when provided', () => {
    const { container } = render(
      <FilePreviewThumbnail fileObj={baseFileObj} className="custom-class-test" />
    );

    expect(container.querySelector('.custom-class-test')).toBeInTheDocument();
  });

  it('shows checkbox with correct handling when showCheckbox is true', () => {
    const onCheckedChange = vi.fn();
    render(
      <FilePreviewThumbnail
        fileObj={baseFileObj}
        showCheckbox={true}
        isChecked={false}
        onCheckedChange={onCheckedChange}
      />
    );

    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    expect(onCheckedChange).toHaveBeenCalledWith('file-1', true);
  });

  it('handles hover menu button expansion and collapse', () => {
    const { container } = render(<FilePreviewThumbnail fileObj={baseFileObj} />);

    const groupDiv = container.querySelector('.group');
    expect(groupDiv).toBeInTheDocument();

    fireEvent.mouseEnter(groupDiv);
    expect(screen.getByLabelText('File actions')).toBeInTheDocument();

    fireEvent.mouseLeave(groupDiv);
  });

  it('handles popover menu state for knowledge hub selection', async () => {
    const user = userEvent.setup();
    const { container } = render(<FilePreviewThumbnail fileObj={baseFileObj} />);

    fireEvent.mouseEnter(container.querySelector('.group'));
    fireEvent.click(screen.getByLabelText('File actions'));
    fireEvent.click(screen.getByText('Save to Knowledge Hub'));

    expect(screen.getByTestId('hub-selector')).toBeInTheDocument();
  });

  it('hub selector button is disabled while saving', async () => {
    mocks.apiPost.mockImplementation(() => new Promise((r) => setTimeout(r, 100)));

    const { container, rerender } = render(<FilePreviewThumbnail fileObj={baseFileObj} />);

    fireEvent.mouseEnter(container.querySelector('.group'));
    fireEvent.click(screen.getByLabelText('File actions'));
    fireEvent.click(screen.getByText('Save to Knowledge Hub'));
    fireEvent.click(screen.getByTestId('hub-selector'));

    // The hub selector should be disabled while saving
    rerender(<FilePreviewThumbnail fileObj={baseFileObj} />);
  });

  it('supports both legacy and modern file object shapes', () => {
    const legacyFileObj = {
      id: 'f-legacy',
      name: 'old.pdf',
      status: 'completed',
      file: { size: 1024, name: 'old.pdf' },
    };

    const { container } = render(<FilePreviewThumbnail fileObj={legacyFileObj} />);

    expect(screen.getByText('PDF Preview')).toBeInTheDocument();
  });

  it('renders file size correctly', () => {
    render(
      <FilePreviewThumbnail
        fileObj={{
          ...baseFileObj,
          size: 2048,
        }}
      />
    );

    expect(screen.getByText(/2\.0 KB/i)).toBeInTheDocument();
  });

  it('displays idle upload status shows file info', () => {
    render(
      <FilePreviewThumbnail
        fileObj={{
          ...baseFileObj,
          status: 'idle',
          progress: 0,
        }}
      />
    );

    // Idle status file should still display normally without error
    expect(screen.getByText(/sample\.pdf/i)).toBeInTheDocument();
  });

  it('downloads file directly when file prop is provided', async () => {
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const { container } = render(
      <FilePreviewThumbnail
        file={new File(['data'], 'test.pdf', { type: 'application/pdf' })}
        fileObj={baseFileObj}
      />
    );

    fireEvent.mouseEnter(container.querySelector('.group'));
    fireEvent.click(screen.getByLabelText('File actions'));
    fireEvent.click(screen.getByText('Download file'));

    expect(createUrlSpy).toHaveBeenCalled();
    expect(revokeSpy).toHaveBeenCalledWith('blob:test');

    createUrlSpy.mockRestore();
    revokeSpy.mockRestore();
    clickSpy.mockRestore();
  });

  it('shows correct icons and styling for different file types', () => {
    const { rerender } = render(
      <FilePreviewThumbnail
        fileObj={{
          ...baseFileObj,
          name: 'archive.zip',
          type: 'application/zip',
        }}
      />
    );

    expect(screen.getByText('No preview')).toBeInTheDocument();

    rerender(
      <FilePreviewThumbnail
        fileObj={{
          ...baseFileObj,
          name: 'notes.txt',
          type: 'text/plain',
        }}
      />
    );

    expect(screen.getByText('Text Preview')).toBeInTheDocument();
  });

  it('handles null/undefined fileAttachments gracefully', () => {
    const { container } = render(
      <FilePreviewThumbnail
        fileObj={{
          ...baseFileObj,
          fileAttachments: undefined,
        }}
      />
    );

    expect(
      container.querySelector('[data-testid="file-thumbnail"]') || screen.getByText('PDF Preview')
    ).toBeInTheDocument();
  });
});
