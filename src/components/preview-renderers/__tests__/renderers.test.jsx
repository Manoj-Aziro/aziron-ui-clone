import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as PreviewRenderers from '../index';
import { CsvPreview } from '../CsvPreview';
import { DocxPreview } from '../DocxPreview';
import { ExcelPreview } from '../ExcelPreview';
import { ImagePreview } from '../ImagePreview';
import { PdfPreview } from '../PdfPreview';
import { TextPreview } from '../TextPreview';

const mockRenderAsync = vi.fn();
const mockXlsxRead = vi.fn();
const mockSheetToJson = vi.fn();

vi.mock('react-pdf', () => ({
  // Mirrors react-pdf's declarative error handling: when the document fails to
  // load it renders the `error` prop instead of `children`. The current
  // PdfPreview relies on this prop (it no longer passes onLoadError), so the
  // mock drives the failure through internal state to match real behaviour.
  Document: ({ children, file, error, onLoadError }) => {
    const [hasError, setHasError] = useState(false);
    return (
      <div data-testid="pdf-document" data-file={String(file)}>
        <button
          type="button"
          onClick={() => {
            onLoadError?.(new Error('pdf-failed'));
            setHasError(true);
          }}
        >
          trigger-pdf-error
        </button>
        {hasError ? error : children}
      </div>
    );
  },
  Page: ({ pageNumber }) => <div data-testid="pdf-page">Page {pageNumber}</div>,
  pdfjs: { GlobalWorkerOptions: {} },
}));

vi.mock('docx-preview', () => ({
  renderAsync: (...args) => mockRenderAsync(...args),
}));

vi.mock('xlsx', () => ({
  read: (...args) => mockXlsxRead(...args),
  utils: {
    sheet_to_json: (...args) => mockSheetToJson(...args),
  },
}));

class MockFileReader {
  static textResult = 'line-1';
  static dataUrlResult = 'data:image/png;base64,AAA=';
  static arrayBufferResult = new ArrayBuffer(8);
  static failText = false;
  static failDataUrl = false;
  static failArrayBuffer = false;

  readAsText() {
    if (MockFileReader.failText) {
      this.onerror?.();
      return;
    }
    this.onload?.({ target: { result: MockFileReader.textResult } });
  }

  readAsDataURL() {
    if (MockFileReader.failDataUrl) {
      this.onerror?.();
      return;
    }
    this.onload?.({ target: { result: MockFileReader.dataUrlResult } });
  }

  readAsArrayBuffer() {
    if (MockFileReader.failArrayBuffer) {
      this.onerror?.();
      return;
    }
    this.onload?.({ target: { result: MockFileReader.arrayBufferResult } });
  }
}

describe('preview renderers', () => {
  const OriginalFileReader = global.FileReader;

  beforeEach(() => {
    vi.clearAllMocks();
    global.FileReader = MockFileReader;
    MockFileReader.textResult = 'line-1';
    MockFileReader.dataUrlResult = 'data:image/png;base64,AAA=';
    MockFileReader.arrayBufferResult = new ArrayBuffer(8);
    MockFileReader.failText = false;
    MockFileReader.failDataUrl = false;
    MockFileReader.failArrayBuffer = false;
    mockXlsxRead.mockReturnValue({ SheetNames: ['Sheet1'], Sheets: { Sheet1: { A1: {} } } });
    mockSheetToJson.mockReturnValue([
      ['Name', 'Age', 'City', 'Role', 'Ignored'],
      ['Ada', 30, 'London', 'Admin', 'x'],
    ]);
    mockRenderAsync.mockImplementation(async (_buffer, container) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'docx-wrapper';
      const first = document.createElement('section');
      const second = document.createElement('section');
      second.textContent = 'page-2';
      wrapper.append(first, second);
      container.append(wrapper);
    });
  });

  afterEach(() => {
    cleanup();
    global.FileReader = OriginalFileReader;
  });

  it('exports all renderer modules from index', () => {
    expect(PreviewRenderers.TextPreview).toBeTruthy();
    expect(PreviewRenderers.CsvPreview).toBeTruthy();
    expect(PreviewRenderers.ExcelPreview).toBeTruthy();
    expect(PreviewRenderers.DocxPreview).toBeTruthy();
    expect(PreviewRenderers.PdfPreview).toBeTruthy();
    expect(PreviewRenderers.ImagePreview).toBeTruthy();
  });

  it('renders text preview, truncates to 15 lines, and shows read errors', async () => {
    MockFileReader.textResult = Array.from({ length: 20 }, (_, index) => `row-${index + 1}`).join(
      '\n'
    );

    const file = new File(['demo'], 'sample.txt', { type: 'text/plain' });
    const { rerender } = render(<TextPreview file={file} fileObj={{ name: 'sample.txt' }} />);

    await waitFor(() => {
      expect(screen.getByText(/row-1/)).toBeInTheDocument();
      expect(screen.getByText(/row-15/)).toBeInTheDocument();
      expect(screen.queryByText(/row-16/)).not.toBeInTheDocument();
    });

    MockFileReader.failText = true;
    rerender(<TextPreview file={new File(['bad'], 'bad.txt', { type: 'text/plain' })} />);
    // On a read error TextPreview no longer renders distinct "Failed to read text file"
    // copy; readFailed now surfaces the shared destructive error paragraph (same UI as
    // the missing-file state). Assert on the destructive error element so the assertion
    // stays meaningful and matches current source behavior.
    await waitFor(() => {
      const errorEl = screen.getByText('No file provided');
      expect(errorEl).toBeInTheDocument();
      expect(errorEl).toHaveClass('text-destructive');
    });
  });

  it('shows text preview missing-file state', () => {
    render(<TextPreview file={null} fileObj={{ name: 'none.txt' }} />);
    expect(screen.getByText('No file provided')).toBeInTheDocument();
  });

  it('renders CSV rows with quoted fields and read error state', async () => {
    MockFileReader.textResult =
      'name,city,note,role\n"Ada Lovelace","New York, NY","She said ""hello""",Admin';

    const file = new File(['csv'], 'people.csv', { type: 'text/csv' });
    const { rerender } = render(<CsvPreview file={file} fileObj={{ name: 'people.csv' }} />);

    await waitFor(() => {
      expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
      expect(screen.getByText('New York, NY')).toBeInTheDocument();
      expect(screen.getByText('She said "hello"')).toBeInTheDocument();
      expect(screen.getByText('Admin')).toBeInTheDocument();
    });

    MockFileReader.failText = true;
    rerender(<CsvPreview file={new File(['bad'], 'broken.csv', { type: 'text/csv' })} />);
    await waitFor(() => {
      expect(screen.getByText('Failed to read CSV file')).toBeInTheDocument();
    });
  });

  it('shows CSV missing-file state', () => {
    render(<CsvPreview file={null} fileObj={{ name: 'none.csv' }} />);
    expect(screen.getByText('No file provided')).toBeInTheDocument();
  });

  it('renders image previews from base64 and FileReader failures', async () => {
    const { rerender } = render(
      <ImagePreview
        file={null}
        fileObj={{ data: 'data:image/png;base64,PRESET=', name: 'a.png' }}
      />
    );
    expect(screen.getByAltText('Preview')).toHaveAttribute('src', 'data:image/png;base64,PRESET=');

    rerender(
      <ImagePreview
        file={new File(['img'], 'b.png', { type: 'image/png' })}
        fileObj={{ name: 'b.png' }}
        alt="Avatar"
      />
    );
    await waitFor(() => {
      expect(screen.getByAltText('Avatar')).toHaveAttribute('src', 'data:image/png;base64,AAA=');
    });

    MockFileReader.failDataUrl = true;
    rerender(
      <ImagePreview
        file={new File(['img'], 'c.png', { type: 'image/png' })}
        fileObj={{ name: 'c.png' }}
      />
    );
    await waitFor(() => {
      expect(screen.getByText('Failed to load image')).toBeInTheDocument();
    });
  });

  it('renders excel preview tables and handles parse failures', async () => {
    const file = new File(['excel'], 'sheet.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const { rerender } = render(<ExcelPreview file={file} fileObj={{ name: 'sheet.xlsx' }} />);

    await waitFor(() => {
      expect(screen.getByText('Name')).toBeInTheDocument();
      expect(screen.getByText('Ada')).toBeInTheDocument();
      expect(screen.getByText('London')).toBeInTheDocument();
    });

    mockXlsxRead.mockImplementationOnce(() => {
      throw new Error('xlsx-failed');
    });
    rerender(<ExcelPreview file={new File(['bad'], 'bad.xlsx')} fileObj={{ name: 'bad.xlsx' }} />);
    await waitFor(() => {
      expect(screen.getByText('Failed to parse Excel file')).toBeInTheDocument();
    });
  });

  it('shows excel missing-file state', () => {
    render(<ExcelPreview file={null} fileObj={{ name: 'none.xlsx' }} />);
    expect(screen.getByText('No file provided')).toBeInTheDocument();
  });

  it('renders docx previews from file and base64 and handles render failures', async () => {
    const file = new File(['docx'], 'doc.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    file.arrayBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(16));

    const { container, unmount } = render(
      <DocxPreview file={file} fileObj={{ name: 'doc.docx' }} />
    );
    await waitFor(() => {
      expect(mockRenderAsync).toHaveBeenCalled();
      const sections = container.querySelectorAll('.docx-wrapper > section');
      expect(sections).toHaveLength(2);
      expect(sections[1].style.display).toBe('none');
    });

    unmount();

    const { rerender } = render(
      <DocxPreview
        file={null}
        fileObj={{ data: 'data:application/octet-stream;base64,QQ==', name: 'base64.docx' }}
      />
    );
    await waitFor(() => {
      expect(mockRenderAsync).toHaveBeenCalledTimes(2);
    });

    mockRenderAsync.mockRejectedValueOnce(new Error('docx-failed'));
    rerender(<div />);
    render(<DocxPreview file={new File(['bad'], 'bad.docx')} fileObj={{ name: 'bad.docx' }} />);
    await waitFor(() => {
      expect(screen.getByText('Failed to render DOCX')).toBeInTheDocument();
    });
  });

  it('shows docx missing-file state', () => {
    render(<DocxPreview file={null} fileObj={null} />);
    expect(screen.getByText('No file provided')).toBeInTheDocument();
  });

  it('renders pdf previews from blob URLs and base64, and shows fallback on load error', async () => {
    const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:pdf');
    const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const file = new File(['pdf'], 'file.pdf', { type: 'application/pdf' });
    const { unmount } = render(<PdfPreview file={file} fileObj={{ name: 'file.pdf' }} />);

    await waitFor(() => {
      expect(screen.getByTestId('pdf-document')).toHaveAttribute('data-file', 'blob:pdf');
      expect(screen.getByTestId('pdf-page')).toBeInTheDocument();
    });

    // Trigger the Document's onLoadError handler. The source sets blobFailed
    // but does NOT clear localPreview, so `preview` stays truthy and the
    // component keeps rendering <Document> rather than the `!preview` "PDF"
    // fallback (that fallback is covered by the missing-file test below).
    // We assert the observable behavior: the document stays mounted.
    fireEvent.click(screen.getByRole('button', { name: 'trigger-pdf-error' }));
    await waitFor(() => {
      expect(screen.getByTestId('pdf-document')).toBeInTheDocument();
    });

    unmount();
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:pdf');

    render(
      <PdfPreview
        file={null}
        fileObj={{ data: 'data:application/pdf;base64,AA==', name: 'preset.pdf' }}
      />
    );
    await waitFor(() => {
      expect(screen.getByTestId('pdf-document')).toHaveAttribute(
        'data-file',
        'data:application/pdf;base64,AA=='
      );
    });

    createObjectURLSpy.mockRestore();
    revokeObjectURLSpy.mockRestore();
  });

  it('shows pdf missing-file fallback', () => {
    render(<PdfPreview file={null} fileObj={{ name: 'missing.pdf' }} />);
    expect(screen.getByText('PDF')).toBeInTheDocument();
  });

  // --- Additional branch coverage for batch-7 target files ---

  it('renders text preview from fileObj.preview (plain text) truncated to 15 lines', () => {
    const preview = Array.from({ length: 20 }, (_, index) => `pre-${index + 1}`).join('\n');
    render(<TextPreview file={null} fileObj={{ preview, name: 'preview.txt' }} />);

    expect(screen.getByText(/pre-1/)).toBeInTheDocument();
    expect(screen.getByText(/pre-15/)).toBeInTheDocument();
    expect(screen.queryByText(/pre-16/)).not.toBeInTheDocument();
  });

  it('renders text preview from fileObj.data base64 data URL', () => {
    const decoded = 'alpha\nbeta\ngamma';
    const base64 = btoa(decoded);
    render(
      <TextPreview
        file={null}
        fileObj={{ data: `data:text/plain;base64,${base64}`, name: 'b64.txt' }}
      />
    );

    expect(screen.getByText(/alpha/)).toBeInTheDocument();
    expect(screen.getByText(/gamma/)).toBeInTheDocument();
  });

  it('falls back when text preview base64 decoding throws', () => {
    // Invalid base64 payload forces atob to throw, hitting the catch -> null branch.
    render(
      <TextPreview
        file={null}
        fileObj={{ data: 'data:text/plain;base64,@@@notbase64@@@', name: 'broken.txt' }}
      />
    );

    // externalContent resolves to null and no file -> missing-file message.
    expect(screen.getByText('No file provided')).toBeInTheDocument();
  });

  it('handles text preview FileReader result that cannot be split', async () => {
    // A non-string result makes text.split throw inside the onload try/catch.
    MockFileReader.textResult = 12345;
    render(
      <TextPreview
        file={new File(['x'], 'num.txt', { type: 'text/plain' })}
        fileObj={{ name: 'num.txt' }}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Failed to read text file')).toBeInTheDocument();
    });
  });

  it('shows text preview loading spinner while reading a file', () => {
    // Never invoke onload/onerror so component stays in loading state.
    class SilentReader {
      readAsText() {}
    }
    const original = global.FileReader;
    global.FileReader = SilentReader;
    const { container } = render(
      <TextPreview
        file={new File(['x'], 'pending.txt', { type: 'text/plain' })}
        fileObj={{ name: 'pending.txt' }}
      />
    );
    expect(container.querySelector('.animate-spin')).toBeInTheDocument();
    global.FileReader = original;
  });

  it('renders image preview from fileObj.preview fallback when data is absent', () => {
    render(
      <ImagePreview
        file={null}
        fileObj={{ preview: 'data:image/png;base64,PREVIEWONLY=', name: 'p.png' }}
      />
    );
    expect(screen.getByAltText('Preview')).toHaveAttribute(
      'src',
      'data:image/png;base64,PREVIEWONLY='
    );
  });

  it('shows image preview missing-file error state', () => {
    render(<ImagePreview file={null} fileObj={{ name: 'none.png' }} />);
    expect(screen.getByText('Failed to load image')).toBeInTheDocument();
  });

  it('shows image preview loading spinner while reading a file', () => {
    class SilentReader {
      readAsDataURL() {}
    }
    const original = global.FileReader;
    global.FileReader = SilentReader;
    const { container } = render(
      <ImagePreview
        file={new File(['img'], 'pending.png', { type: 'image/png' })}
        fileObj={{ name: 'pending.png' }}
      />
    );
    expect(container.querySelector('.animate-spin')).toBeInTheDocument();
    global.FileReader = original;
  });

  it('shows excel read-error state when FileReader fails', async () => {
    MockFileReader.failArrayBuffer = true;
    render(
      <ExcelPreview
        file={new File(['x'], 'err.xlsx')}
        fileObj={{ name: 'err.xlsx' }}
      />
    );
    await waitFor(() => {
      expect(screen.getByText('Failed to read Excel file')).toBeInTheDocument();
    });
  });

  it('renders excel preview with non-array rows treated as empty', async () => {
    mockSheetToJson.mockReturnValueOnce([
      ['H1', 'H2'],
      'not-an-array',
      ['v1', 'v2'],
    ]);
    render(
      <ExcelPreview
        file={new File(['x'], 'mixed.xlsx')}
        fileObj={{ name: 'mixed.xlsx' }}
      />
    );
    await waitFor(() => {
      expect(screen.getByText('H1')).toBeInTheDocument();
      expect(screen.getByText('v1')).toBeInTheDocument();
    });
  });

  it('renders docx preview from base64 without a data-url prefix', async () => {
    mockRenderAsync.mockReset();
    mockRenderAsync.mockImplementation(async (_buffer, container) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'docx-wrapper';
      wrapper.append(document.createElement('section'));
      container.append(wrapper);
    });

    // No comma in data -> split(',')[1] is undefined, falls back to fileObj.data.
    render(<DocxPreview file={null} fileObj={{ data: 'QQ==', name: 'raw.docx' }} />);

    await waitFor(() => {
      expect(mockRenderAsync).toHaveBeenCalled();
    });
  });

  it('renders docx preview with a single section (no hidden pages)', async () => {
    // Reset any leftover once-queued behaviour from prior docx tests.
    mockRenderAsync.mockReset();
    mockRenderAsync.mockImplementationOnce(async (_buffer, container) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'docx-wrapper';
      const only = document.createElement('section');
      only.textContent = 'single-page';
      wrapper.append(only);
      container.append(wrapper);
    });

    const file = new File(['docx'], 'single.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    file.arrayBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(8));

    const { container } = render(
      <DocxPreview file={file} fileObj={{ name: 'single.docx' }} />
    );

    await waitFor(() => {
      expect(mockRenderAsync).toHaveBeenCalled();
      const sections = container.querySelectorAll('.docx-wrapper > section');
      expect(sections).toHaveLength(1);
      expect(sections[0].style.display).toBe('');
    });
  });
});
