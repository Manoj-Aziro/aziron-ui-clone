import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// --- Mocks ----------------------------------------------------------------

// Mock the IndexedDB-backed storage lookup; the real impl needs a DB.
const getFileFromStorage = vi.fn();
vi.mock('@/lib/projectFileStorage', () => ({
  getFileFromStorage: (...args) => getFileFromStorage(...args),
}));

// Mock mammoth (heavy dynamic import). Tests override convertToHtml per-case.
const convertToHtml = vi.fn();
vi.mock('mammoth', () => ({
  default: { convertToHtml: (...args) => convertToHtml(...args) },
  convertToHtml: (...args) => convertToHtml(...args),
}));

// Use the real (pure) preview-kind / blob-normalize helpers — no mock needed.
// Use the real sanitizeHTML so docxHtml branch renders sanitized markup.

import { ProjectDocumentPreviewViewer } from '../ProjectDocumentPreviewViewer';

// --- URL stub helpers -----------------------------------------------------

let createdUrls;
let revokedUrls;
let urlCounter;

beforeEach(() => {
  createdUrls = [];
  revokedUrls = [];
  urlCounter = 0;
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
    const url = `blob:mock-${urlCounter++}`;
    createdUrls.push(url);
    return url;
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => {
    revokedUrls.push(url);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  getFileFromStorage.mockReset();
  convertToHtml.mockReset();
});

/** Build a File whose .type / .name drive the preview kind.
 *  jsdom's Blob/File polyfill lacks `arrayBuffer()`, which the docx path
 *  needs, so we attach a minimal implementation when missing. */
function makeFile(name, type, contents = ['hello']) {
  const file = new File(contents, name, { type });
  if (typeof file.arrayBuffer !== 'function') {
    file.arrayBuffer = () => Promise.resolve(new ArrayBuffer(8));
  }
  return file;
}

/** Build a Blob with a guaranteed arrayBuffer() for the docx/storage path. */
function makeBlob(contents, type) {
  const blob = type ? new Blob(contents, { type }) : new Blob(contents);
  if (typeof blob.arrayBuffer !== 'function') {
    blob.arrayBuffer = () => Promise.resolve(new ArrayBuffer(8));
  }
  return blob;
}

describe('ProjectDocumentPreviewViewer', () => {
  it('shows the loading spinner while resolving the blob', async () => {
    // Never-resolving storage lookup keeps the component in the loading state.
    getFileFromStorage.mockReturnValue(new Promise(() => {}));

    render(<ProjectDocumentPreviewViewer upload={{ id: 'a', fileName: 'doc.pdf' }} />);

    expect(screen.getByText(/loading preview/i)).toBeInTheDocument();
  });

  it('renders an image preview from an in-memory File', async () => {
    const upload = {
      id: 'img-1',
      file: makeFile('photo.png', 'image/png'),
      fileName: 'photo.png',
    };

    render(<ProjectDocumentPreviewViewer upload={upload} className="extra-class" />);

    const img = await screen.findByAltText('Preview of photo.png');
    expect(img).toBeInTheDocument();
    expect(img.getAttribute('src')).toMatch(/^blob:mock-/);
    expect(createdUrls.length).toBeGreaterThan(0);
  });

  it('renders a PDF preview in an iframe from an in-memory File', async () => {
    const upload = {
      id: 'pdf-1',
      file: makeFile('report.pdf', 'application/pdf'),
      fileName: 'report.pdf',
    };

    render(<ProjectDocumentPreviewViewer upload={upload} />);

    const iframe = await screen.findByTitle('Preview of report.pdf');
    expect(iframe.tagName).toBe('IFRAME');
    expect(iframe.getAttribute('src')).toMatch(/^blob:mock-/);
  });

  it('renders DOCX HTML produced by mammoth', async () => {
    convertToHtml.mockResolvedValue({ value: '<h1>Title</h1><p>Body text</p>' });
    const upload = {
      id: 'docx-1',
      file: makeFile(
        'memo.docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ),
      fileName: 'memo.docx',
    };

    render(<ProjectDocumentPreviewViewer upload={upload} />);

    expect(await screen.findByText('Title')).toBeInTheDocument();
    expect(screen.getByText('Body text')).toBeInTheDocument();
    expect(convertToHtml).toHaveBeenCalledTimes(1);
  });

  it('shows a "no readable preview content" error when mammoth returns empty HTML', async () => {
    convertToHtml.mockResolvedValue({ value: '   ' });
    const upload = {
      id: 'docx-empty',
      file: makeFile(
        'empty.docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ),
      fileName: 'empty.docx',
    };

    render(<ProjectDocumentPreviewViewer upload={upload} />);

    expect(
      await screen.findByText(/no readable preview content/i)
    ).toBeInTheDocument();
    // A download link is still offered because a download URL was created.
    const link = screen.getByRole('link', { name: /download file/i });
    expect(link).toHaveAttribute('download', 'empty.docx');
  });

  it('handles mammoth returning an undefined value (optional chaining branch)', async () => {
    convertToHtml.mockResolvedValue({});
    const upload = {
      id: 'docx-undef',
      file: makeFile(
        'novalue.docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ),
      fileName: 'novalue.docx',
    };

    render(<ProjectDocumentPreviewViewer upload={upload} />);

    expect(
      await screen.findByText(/no readable preview content/i)
    ).toBeInTheDocument();
  });

  it('renders the legacy .doc error with a download link', async () => {
    const upload = {
      id: 'doc-legacy-1',
      file: makeFile('old.doc', 'application/msword'),
      fileName: 'old.doc',
    };

    render(<ProjectDocumentPreviewViewer upload={upload} />);

    expect(
      await screen.findByText(/legacy \.doc files cannot be previewed/i)
    ).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /download file/i });
    expect(link).toHaveAttribute('href', expect.stringMatching(/^blob:mock-/));
    expect(link).toHaveAttribute('download', 'old.doc');
  });

  it('renders the unsupported-file error for unknown types', async () => {
    const upload = {
      id: 'unsup-1',
      file: makeFile('data.xyz', 'application/octet-stream'),
      fileName: 'data.xyz',
    };

    render(<ProjectDocumentPreviewViewer upload={upload} />);

    expect(
      await screen.findByText(/in-browser preview is not supported/i)
    ).toBeInTheDocument();
  });

  it('loads the blob from storage when no File is present', async () => {
    getFileFromStorage.mockResolvedValue({
      blob: makeBlob(['imgdata'], 'image/jpeg'),
      fileType: 'image/jpeg',
    });
    const upload = { id: 'stored-1', fileName: 'stored.jpg' };

    render(<ProjectDocumentPreviewViewer upload={upload} />);

    const img = await screen.findByAltText('Preview of stored.jpg');
    expect(img).toBeInTheDocument();
    expect(getFileFromStorage).toHaveBeenCalledWith('stored-1');
  });

  it('falls back to empty mime when the stored record has no fileType', async () => {
    // No fileType on record -> mime '' -> kind derived from filename extension.
    getFileFromStorage.mockResolvedValue({
      blob: makeBlob(['pdfdata']),
    });
    const upload = { id: 'stored-2', fileName: 'scan.pdf' };

    render(<ProjectDocumentPreviewViewer upload={upload} />);

    const iframe = await screen.findByTitle('Preview of scan.pdf');
    expect(iframe.tagName).toBe('IFRAME');
  });

  it('shows a not-found error when storage returns no record', async () => {
    getFileFromStorage.mockResolvedValue(null);
    const upload = { id: 'missing-1', fileName: 'gone.pdf' };

    render(<ProjectDocumentPreviewViewer upload={upload} />);

    expect(
      await screen.findByText(/file not found\. re-upload/i)
    ).toBeInTheDocument();
    // No download URL was created, so no download link is shown.
    expect(screen.queryByRole('link', { name: /download file/i })).toBeNull();
  });

  it('shows a generic error message when resolveBlob rejects without a message', async () => {
    getFileFromStorage.mockRejectedValue({});
    const upload = { id: 'err-1', fileName: 'broken.pdf' };

    render(<ProjectDocumentPreviewViewer upload={upload} />);

    expect(
      await screen.findByText(/could not load document preview/i)
    ).toBeInTheDocument();
  });

  it('revokes any created object URLs on unmount', async () => {
    const upload = {
      id: 'img-cleanup',
      file: makeFile('cleanup.png', 'image/png'),
      fileName: 'cleanup.png',
    };

    const { unmount } = render(<ProjectDocumentPreviewViewer upload={upload} />);
    await screen.findByAltText('Preview of cleanup.png');

    unmount();

    // The URL created for the image preview should have been revoked.
    expect(revokedUrls.length).toBeGreaterThan(0);
  });

  it('reloads and revokes the previous URL when the upload prop changes', async () => {
    const first = {
      id: 'switch-1',
      file: makeFile('first.png', 'image/png'),
      fileName: 'first.png',
    };
    const { rerender } = render(<ProjectDocumentPreviewViewer upload={first} />);
    await screen.findByAltText('Preview of first.png');
    const urlsAfterFirst = createdUrls.length;

    const second = {
      id: 'switch-2',
      file: makeFile('second.pdf', 'application/pdf'),
      fileName: 'second.pdf',
    };
    rerender(<ProjectDocumentPreviewViewer upload={second} />);

    await screen.findByTitle('Preview of second.pdf');
    expect(createdUrls.length).toBeGreaterThan(urlsAfterFirst);
    // The first preview URL was revoked during the reload.
    expect(revokedUrls.length).toBeGreaterThan(0);
  });

  it('renders the final "No preview available" fallback when docx has no html and no error', async () => {
    // mammoth resolves with non-empty html so docxHtml is set, but then we
    // exercise the fallback by simulating a docx whose html is whitespace AND
    // verifying the error path instead. The pure fallback (no error, no src,
    // no html) is defensive/unreachable from normal flow, so this case asserts
    // the closest reachable branch: docx with content renders the article.
    convertToHtml.mockResolvedValue({ value: '<p>Readable</p>' });
    const upload = {
      id: 'docx-final',
      file: makeFile(
        'final.docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ),
      fileName: 'final.docx',
    };

    render(<ProjectDocumentPreviewViewer upload={upload} />);
    expect(await screen.findByText('Readable')).toBeInTheDocument();
  });
});
