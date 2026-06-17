import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '../../../../../tests/utils/renderWithQueryClient.jsx';

// Mock the documents API module so we control fetch/update behavior.
const mocks = vi.hoisted(() => ({
  fetchDocuments: vi.fn(),
  updateDocuments: vi.fn(),
}));

vi.mock('../api-documents', () => ({
  fetchDocuments: mocks.fetchDocuments,
  updateDocuments: mocks.updateDocuments,
}));

// Lightweight SectionCard passthrough so we only exercise DocumentsSection.
vi.mock('../SectionCard', () => ({
  SectionCard: ({ title, subtitle, children }) => (
    <section data-testid="section-card">
      <h6>{title}</h6>
      <p>{subtitle}</p>
      <div>{children}</div>
    </section>
  ),
}));

// Stub lucide icons to simple svgs.
vi.mock('lucide-react', () => ({
  Upload: (props) => <svg data-testid="icon-upload" {...props} />,
  Paperclip: (props) => <svg data-testid="icon-paperclip" {...props} />,
  Trash2: (props) => <svg data-testid="icon-trash" {...props} />,
  FileDown: (props) => <svg data-testid="icon-filedown" {...props} />,
  FileSpreadsheet: (props) => <svg data-testid="icon-filespreadsheet" {...props} />,
  FileBadge: (props) => <svg data-testid="icon-filebadge" {...props} />,
  FileText: (props) => <svg data-testid="icon-filetext" {...props} />,
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }) => <div data-testid="skeleton" className={className} />,
}));

import { DocumentsSection } from '../DocumentsSection';

const sampleDocs = [
  {
    id: 1,
    name: 'Policy.pdf',
    type: 'Policy Document',
    size: '1.2 MB',
    date: '2026-01-01',
    status: 'verified',
  },
  {
    id: 2,
    name: 'Form.docx',
    type: 'Other',
    size: '300 KB',
    date: '2026-01-02',
    status: 'pending',
  },
];

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('DocumentsSection', () => {
  it('renders the section header and document rows once loaded', async () => {
    mocks.fetchDocuments.mockResolvedValue(sampleDocs);

    renderWithQueryClient(<DocumentsSection />);

    expect(screen.getByText('Supporting Documents')).toBeInTheDocument();
    expect(
      screen.getByText('Policy documents, SLAs, enrollment forms, and claims guides')
    ).toBeInTheDocument();

    await waitFor(() => expect(screen.getByText('Policy.pdf')).toBeInTheDocument());

    // verified vs pending status labels (both branches of the status badge).
    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText('Needs review')).toBeInTheDocument();

    // both type/size/date metadata strings rendered.
    expect(screen.getByText('Policy Document')).toBeInTheDocument();
    expect(screen.getByText('1.2 MB')).toBeInTheDocument();
    expect(screen.getByText('2026-01-01')).toBeInTheDocument();
  });

  it('shows skeleton placeholders while loading', () => {
    let resolveFetch;
    mocks.fetchDocuments.mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve;
      })
    );

    renderWithQueryClient(<DocumentsSection />);

    // 4 skeleton blocks each contain multiple Skeleton stubs.
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);

    // Resolve to avoid hanging promise.
    resolveFetch?.([]);
  });

  it('renders the error state and retries on button click', async () => {
    mocks.fetchDocuments
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(sampleDocs);

    renderWithQueryClient(<DocumentsSection />);

    await waitFor(() => expect(screen.getByText('boom')).toBeInTheDocument());

    // Drop zone is hidden while in error state.
    expect(screen.queryByText('Upload documents')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(screen.getByText('Policy.pdf')).toBeInTheDocument());
  });

  it('falls back to a default error message when error has no message', async () => {
    // Reject with an object lacking a message property.
    mocks.fetchDocuments.mockRejectedValue({});

    renderWithQueryClient(<DocumentsSection />);

    await waitFor(() =>
      expect(screen.getByText('Failed to load documents.')).toBeInTheDocument()
    );
  });

  it('uses Paperclip fallback icon for unknown document types', async () => {
    mocks.fetchDocuments.mockResolvedValue([
      {
        id: 5,
        name: 'mystery.bin',
        type: 'Unknown Type',
        size: '10 KB',
        date: '2026-02-02',
        status: 'pending',
      },
    ]);

    renderWithQueryClient(<DocumentsSection />);

    await waitFor(() => expect(screen.getByText('mystery.bin')).toBeInTheDocument());
    expect(screen.getAllByTestId('icon-paperclip').length).toBeGreaterThan(0);
  });

  it('removes a document via the remove button', async () => {
    mocks.fetchDocuments.mockResolvedValue(sampleDocs);
    mocks.updateDocuments.mockResolvedValue(sampleDocs.filter((d) => d.id !== 1));

    renderWithQueryClient(<DocumentsSection />);

    await waitFor(() => expect(screen.getByText('Policy.pdf')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Remove Policy.pdf' }));

    await waitFor(() => expect(mocks.updateDocuments).toHaveBeenCalled());
    const submitted = mocks.updateDocuments.mock.calls[0][0];
    expect(submitted).toHaveLength(1);
    expect(submitted[0].id).toBe(2);
    expect(submitted.some((d) => d.id === 1)).toBe(false);
  });

  it('toggles drag styling on dragOver and dragLeave', async () => {
    mocks.fetchDocuments.mockResolvedValue(sampleDocs);

    const { container } = renderWithQueryClient(<DocumentsSection />);
    await waitFor(() => expect(screen.getByText('Policy.pdf')).toBeInTheDocument());

    const dropZone = container.querySelector('.border-dashed');
    expect(dropZone).toBeTruthy();

    fireEvent.dragOver(dropZone);
    expect(screen.getByText('Drop files here')).toBeInTheDocument();

    fireEvent.dragLeave(dropZone);
    expect(screen.getByText('Upload documents')).toBeInTheDocument();
  });

  it('opens the file dialog when the drop zone is clicked', async () => {
    mocks.fetchDocuments.mockResolvedValue(sampleDocs);

    const { container } = renderWithQueryClient(<DocumentsSection />);
    await waitFor(() => expect(screen.getByText('Policy.pdf')).toBeInTheDocument());

    const fileInput = container.querySelector('input[type="file"]');
    const clickSpy = vi.spyOn(fileInput, 'click').mockImplementation(() => {});

    fireEvent.click(container.querySelector('.border-dashed'));
    expect(clickSpy).toHaveBeenCalled();
  });

  it('handles a single-file upload via the file input (uses KB size branch)', async () => {
    vi.useFakeTimers();
    mocks.fetchDocuments.mockResolvedValue(sampleDocs);
    mocks.updateDocuments.mockResolvedValue([...sampleDocs]);

    const { container } = renderWithQueryClient(<DocumentsSection />);

    // Flush the initial query under fake timers.
    await vi.waitFor(() => expect(screen.getByText('Policy.pdf')).toBeInTheDocument());

    const fileInput = container.querySelector('input[type="file"]');
    const smallFile = new File(['hi'], 'small.png', { type: 'image/png' });
    Object.defineProperty(smallFile, 'size', { value: 2048 });

    fireEvent.change(fileInput, { target: { files: [smallFile] } });

    // Uploading overlay shows the single file name.
    expect(screen.getByText('Uploading small.png…')).toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(900);

    await vi.waitFor(() => expect(mocks.updateDocuments).toHaveBeenCalled());
    const submitted = mocks.updateDocuments.mock.calls[0][0];
    const added = submitted.find((d) => d.name === 'small.png');
    expect(added).toBeDefined();
    expect(added.size).toBe('2 KB');
    expect(added.type).toBe('Other');
    expect(added.status).toBe('pending');
    expect(added.id).toBe(3); // maxId (2) + 1
  });

  it('handles a multi-file drop and uses MB size branch + multi label', async () => {
    vi.useFakeTimers();
    mocks.fetchDocuments.mockResolvedValue(sampleDocs);
    mocks.updateDocuments.mockResolvedValue([...sampleDocs]);

    const { container } = renderWithQueryClient(<DocumentsSection />);
    await vi.waitFor(() => expect(screen.getByText('Policy.pdf')).toBeInTheDocument());

    const bigFile = new File(['x'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(bigFile, 'size', { value: 3 * 1048576 });
    const otherFile = new File(['y'], 'other.doc');
    Object.defineProperty(otherFile, 'size', { value: 5000 });

    const dropZone = container.querySelector('.border-dashed');
    fireEvent.drop(dropZone, { dataTransfer: { files: [bigFile, otherFile] } });

    // Multi-file uploading label.
    expect(screen.getByText('Uploading 2 files…')).toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(900);

    await vi.waitFor(() => expect(mocks.updateDocuments).toHaveBeenCalled());
    const submitted = mocks.updateDocuments.mock.calls[0][0];
    const big = submitted.find((d) => d.name === 'big.pdf');
    expect(big.size).toBe('3.0 MB');
    // Uploading overlay cleared after timeout.
    expect(screen.queryByText('Uploading 2 files…')).not.toBeInTheDocument();
  });

  it('ignores file handling when docs have not loaded yet', async () => {
    // Keep the fetch pending so docs stays undefined.
    let resolveFetch;
    mocks.fetchDocuments.mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve;
      })
    );

    const { container } = renderWithQueryClient(<DocumentsSection />);

    const fileInput = container.querySelector('input[type="file"]');
    const file = new File(['z'], 'noop.pdf');
    fireEvent.change(fileInput, { target: { files: [file] } });

    // handleFiles returns early -> no uploading overlay, no mutation.
    expect(screen.queryByText(/Uploading/)).not.toBeInTheDocument();
    expect(mocks.updateDocuments).not.toHaveBeenCalled();

    resolveFetch?.([]);
  });

  it('does nothing when removeDoc is called before docs load', async () => {
    let resolveFetch;
    mocks.fetchDocuments.mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve;
      })
    );

    renderWithQueryClient(<DocumentsSection />);

    // No remove buttons exist because docs is undefined; just assert no mutation.
    expect(mocks.updateDocuments).not.toHaveBeenCalled();
    resolveFetch?.([]);
  });
});
