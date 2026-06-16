import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getDocumentPreviewKind: vi.fn(() => 'pdf'),
  normalizePreviewBlob: vi.fn((blob) => blob),
  getFileFromStorage: vi.fn(),
  sanitizeHTML: vi.fn((html) => html),
  convertToHtml: vi.fn(),
}));

vi.mock('@/lib/projectDocumentPreview', () => ({
  getDocumentPreviewKind: (...a) => mocks.getDocumentPreviewKind(...a),
  normalizePreviewBlob: (...a) => mocks.normalizePreviewBlob(...a),
}));

vi.mock('@/lib/projectFileStorage', () => ({
  getFileFromStorage: (...a) => mocks.getFileFromStorage(...a),
}));

vi.mock('@/utils', () => ({
  sanitizeHTML: (...a) => mocks.sanitizeHTML(...a),
}));

vi.mock('mammoth', () => ({
  convertToHtml: (...a) => mocks.convertToHtml(...a),
}));

import { ProjectDocumentPreviewViewer } from '../ProjectDocumentPreviewViewer';

const makeFileUpload = (kind) => {
  const file = new File(['data'], 'doc.pdf', { type: 'application/pdf' });
  file.arrayBuffer = () => Promise.resolve(new ArrayBuffer(8));
  mocks.getDocumentPreviewKind.mockReturnValue(kind);
  return { id: 'u1', file, fileName: 'doc.pdf' };
};

describe('ProjectDocumentPreviewViewer', () => {
  beforeEach(() => {
    mocks.getDocumentPreviewKind.mockReturnValue('pdf');
    mocks.getFileFromStorage.mockReset();
    mocks.convertToHtml.mockReset();
    global.URL.createObjectURL = vi.fn(() => 'blob:mock');
    global.URL.revokeObjectURL = vi.fn();
  });

  it('renders the loading state initially', () => {
    render(<ProjectDocumentPreviewViewer upload={makeFileUpload('pdf')} />);
    expect(screen.getByText(/Loading preview/i)).toBeInTheDocument();
  });

  it('renders a PDF iframe preview for a File upload', async () => {
    render(<ProjectDocumentPreviewViewer upload={makeFileUpload('pdf')} />);
    await waitFor(() => {
      expect(screen.getByTitle(/Preview of doc.pdf/i)).toBeInTheDocument();
    });
  });

  it('renders an image preview', async () => {
    render(<ProjectDocumentPreviewViewer upload={makeFileUpload('image')} />);
    await waitFor(() => {
      expect(screen.getByAltText(/Preview of doc.pdf/i)).toBeInTheDocument();
    });
  });

  it('renders the docx HTML preview after conversion', async () => {
    mocks.convertToHtml.mockResolvedValue({ value: '<p>Hello docx</p>' });
    render(<ProjectDocumentPreviewViewer upload={makeFileUpload('docx')} />);
    await waitFor(() => {
      expect(screen.getByText('Hello docx')).toBeInTheDocument();
    });
  });

  it('shows the legacy .doc download fallback message', async () => {
    render(<ProjectDocumentPreviewViewer upload={makeFileUpload('doc-legacy')} />);
    await waitFor(() => {
      expect(screen.getByText(/Legacy .doc files cannot be previewed/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Download file/i)).toBeInTheDocument();
  });

  it('shows unsupported preview message for unknown kinds', async () => {
    render(<ProjectDocumentPreviewViewer upload={makeFileUpload('unsupported')} />);
    await waitFor(() => {
      expect(screen.getByText(/In-browser preview is not supported/i)).toBeInTheDocument();
    });
  });

  it('shows an error when the stored file cannot be found', async () => {
    mocks.getFileFromStorage.mockResolvedValue(null);
    render(
      <ProjectDocumentPreviewViewer upload={{ id: 'u2', fileName: 'missing.pdf' }} />
    );
    await waitFor(() => {
      expect(screen.getByText(/File not found/i)).toBeInTheDocument();
    });
  });

  it('renders docx empty-content message when conversion returns no html', async () => {
    mocks.convertToHtml.mockResolvedValue({ value: '   ' });
    render(<ProjectDocumentPreviewViewer upload={makeFileUpload('docx')} />);
    await waitFor(() => {
      expect(screen.getByText(/no readable preview content/i)).toBeInTheDocument();
    });
  });
});
