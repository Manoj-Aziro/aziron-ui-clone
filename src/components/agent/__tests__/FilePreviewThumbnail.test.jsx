import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  Popover: ({ children }) => <div>{children}</div>,
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div>{children}</div>,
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
  KbHubSelectorPopoverContent: ({ onSelectHub }) => (
    <button
      type="button"
      onClick={() => onSelectHub('hub-1', { name: 'Hub One', collections: [{ name: 'col1' }] })}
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
  status: 'completed',
  progress: 0,
};

describe('FilePreviewThumbnail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.apiPost.mockResolvedValue({});
    mocks.fileRegistryGet.mockReturnValue(
      new File(['x'], 'sample.pdf', { type: 'application/pdf' })
    );
  });

  it('renders media/text preview components based on inferred preview type', () => {
    const { rerender } = render(
      <FilePreviewThumbnail
        file={new File(['x'], 'image.png', { type: 'image/png' })}
        fileObj={{ ...baseFileObj, name: 'image.png', type: 'image/png' }}
      />
    );
    expect(screen.getByText('Image Preview')).toBeInTheDocument();

    rerender(
      <FilePreviewThumbnail fileObj={{ ...baseFileObj, name: 'notes.txt', type: 'text/plain' }} />
    );
    expect(screen.getByText('Text Preview')).toBeInTheDocument();

    rerender(
      <FilePreviewThumbnail fileObj={{ ...baseFileObj, name: 'table.csv', type: 'text/csv' }} />
    );
    expect(screen.getByText('CSV Preview')).toBeInTheDocument();

    rerender(
      <FilePreviewThumbnail
        fileObj={{
          ...baseFileObj,
          name: 'sheet.xlsx',
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }}
      />
    );
    expect(screen.getByText('Excel Preview')).toBeInTheDocument();

    rerender(
      <FilePreviewThumbnail
        fileObj={{
          ...baseFileObj,
          name: 'document.docx',
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        }}
      />
    );
    expect(screen.getByText('DOCX Preview')).toBeInTheDocument();
  });

  it('shows fallback icon content for unsupported/doc files', () => {
    render(
      <FilePreviewThumbnail
        fileObj={{ ...baseFileObj, name: 'legacy.doc', type: 'application/msword' }}
      />
    );
    expect(screen.getByText('No preview')).toBeInTheDocument();
  });

  it('handles blank file metadata and non-doc fallback without "No preview" label', () => {
    const { rerender } = render(
      <FilePreviewThumbnail fileObj={{ ...baseFileObj, name: '', type: '' }} />
    );
    expect(screen.queryByText('No preview')).not.toBeInTheDocument();

    rerender(
      <FilePreviewThumbnail
        fileObj={{ ...baseFileObj, name: 'archive.bin', type: 'application/octet-stream' }}
      />
    );
    expect(screen.getByText('No preview')).toBeInTheDocument();
  });

  it('shows remove button on hover and triggers onRemove', () => {
    const onRemove = vi.fn();
    const { container } = render(
      <FilePreviewThumbnail fileObj={baseFileObj} onRemove={onRemove} />
    );

    fireEvent.mouseEnter(container.querySelector('.group'));
    fireEvent.click(screen.getByRole('button', { name: 'Remove file' }));
    fireEvent.mouseLeave(container.querySelector('.group'));

    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('renders upload and error status indicators/overlays', () => {
    const { container, rerender } = render(
      <FilePreviewThumbnail fileObj={{ ...baseFileObj, status: 'uploading', progress: 42 }} />
    );

    expect(container.querySelector('.text-blue-500')).toBeInTheDocument();
    expect(screen.getByText(/42%/)).toBeInTheDocument();

    rerender(
      <FilePreviewThumbnail
        fileObj={{ ...baseFileObj, status: 'error', error: 'Upload failed badly' }}
      />
    );
    expect(container.querySelector('.text-red-500')).toBeInTheDocument();
    expect(screen.getByText('Upload failed badly')).toBeInTheDocument();
  });

  it('supports checkbox select/deselect interactions', () => {
    const onCheckedChange = vi.fn();
    render(
      <FilePreviewThumbnail
        fileObj={baseFileObj}
        showCheckbox
        isChecked={false}
        onCheckedChange={onCheckedChange}
      />
    );

    fireEvent.click(screen.getByRole('checkbox', { name: /Select sample.pdf/i }));
    expect(onCheckedChange).toHaveBeenCalledWith('file-1', true);
  });

  it('renders checked checkbox state', () => {
    render(
      <FilePreviewThumbnail
        fileObj={baseFileObj}
        showCheckbox
        isChecked
        onCheckedChange={vi.fn()}
      />
    );
    expect(screen.getByRole('checkbox', { name: /Deselect sample.pdf/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });

  it('downloads using file reference when available', () => {
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:download-url');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const { container } = render(
      <FilePreviewThumbnail fileObj={{ ...baseFileObj, fileRefId: 'ref-1' }} />
    );
    fireEvent.mouseEnter(container.querySelector('.group'));
    fireEvent.click(screen.getByLabelText('File actions'));
    fireEvent.click(screen.getByText('Download file'));

    expect(mocks.fileRegistryGet).toHaveBeenCalledWith('ref-1');
    expect(createUrlSpy).toHaveBeenCalled();
    expect(revokeSpy).toHaveBeenCalledWith('blob:download-url');

    createUrlSpy.mockRestore();
    revokeSpy.mockRestore();
    clickSpy.mockRestore();
  });

  it('downloads using base64 data fallback and reports missing file errors', () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { rerender, container } = render(
      <FilePreviewThumbnail fileObj={{ ...baseFileObj, data: 'data:text/plain;base64,QQ==' }} />
    );

    fireEvent.mouseEnter(container.querySelector('.group'));
    fireEvent.click(screen.getByLabelText('File actions'));
    fireEvent.click(screen.getByText('Download file'));
    expect(clickSpy).toHaveBeenCalled();

    mocks.fileRegistryGet.mockReturnValue(null);
    rerender(
      <FilePreviewThumbnail fileObj={{ ...baseFileObj, fileRefId: 'missing-ref', data: '' }} />
    );
    fireEvent.mouseEnter(container.querySelector('.group'));
    fireEvent.click(screen.getByLabelText('File actions'));
    fireEvent.click(screen.getByText('Download file'));
    expect(mocks.toastError).toHaveBeenCalledWith('File is no longer available for download');

    clickSpy.mockRestore();
  });

  it('saves to knowledge hub and handles save failures/missing file refs', async () => {
    const { container, rerender } = render(
      <FilePreviewThumbnail fileObj={{ ...baseFileObj, fileRefId: 'ref-1' }} />
    );

    fireEvent.mouseEnter(container.querySelector('.group'));
    fireEvent.click(screen.getByLabelText('File actions'));
    fireEvent.click(screen.getByText('Save to Knowledge Hub'));
    fireEvent.click(screen.getByText('Select Hub'));

    await waitFor(() => {
      expect(mocks.apiPost).toHaveBeenCalled();
      expect(mocks.invalidateQueries).toHaveBeenCalled();
      expect(mocks.toastSuccess).toHaveBeenCalled();
    });

    mocks.apiPost.mockRejectedValueOnce({ response: { data: { message: 'save failed' } } });
    rerender(<FilePreviewThumbnail fileObj={{ ...baseFileObj, fileRefId: 'ref-2' }} />);
    fireEvent.mouseEnter(container.querySelector('.group'));
    fireEvent.click(screen.getByLabelText('File actions'));
    fireEvent.click(screen.getByText('Save to Knowledge Hub'));
    fireEvent.click(screen.getByText('Select Hub'));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('save failed');
    });

    mocks.fileRegistryGet.mockReturnValue(null);
    rerender(<FilePreviewThumbnail fileObj={{ ...baseFileObj, fileRefId: 'missing-ref' }} />);
    fireEvent.mouseEnter(container.querySelector('.group'));
    fireEvent.click(screen.getByLabelText('File actions'));
    fireEvent.click(screen.getByText('Save to Knowledge Hub'));
    fireEvent.click(screen.getByText('Select Hub'));
    expect(mocks.toastError).toHaveBeenCalledWith('File is no longer available for saving');
  });
});
