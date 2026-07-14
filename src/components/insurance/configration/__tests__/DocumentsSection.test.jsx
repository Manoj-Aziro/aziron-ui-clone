import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const rqMocks = vi.hoisted(() => ({
  query: { data: undefined, isLoading: false, isError: false, error: null, refetch: vi.fn() },
  mutate: vi.fn(),
  invalidateQueries: vi.fn(),
  queryData: undefined,
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: () => rqMocks.query,
  useMutation: ({ onSuccess }) => ({
    mutate: (...a) => {
      rqMocks.mutate(...a);
      onSuccess?.();
    },
    isPending: false,
  }),
  useQueryClient: () => ({
    invalidateQueries: rqMocks.invalidateQueries,
    getQueryData: () => rqMocks.queryData ?? rqMocks.query.data ?? [],
  }),
}));

vi.mock('@/lib/utils', () => ({
  cn: (...a) => a.filter(Boolean).join(' '),
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: (p) => <div data-testid="skeleton" {...p} />,
}));

vi.mock('../../common/data', () => ({
  DOC_ICONS: { Policy: () => <span data-testid="policy-icon" /> },
}));

vi.mock('../SectionCard', () => ({
  SectionCard: ({ title, children }) => (
    <section>
      <h2>{title}</h2>
      <div>{children}</div>
    </section>
  ),
}));

vi.mock('../api-documents', () => ({
  fetchDocuments: vi.fn(),
  updateDocuments: vi.fn(),
}));

vi.mock('lucide-react', () => ({
  Upload: () => <span data-testid="icon" />,
  Paperclip: () => <span data-testid="paperclip" />,
  Trash2: () => <span data-testid="icon" />,
}));

import { DocumentsSection } from '../DocumentsSection';

const DOCS = [
  {
    id: 1,
    name: 'Policy.pdf',
    type: 'Policy',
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

function setQuery(overrides) {
  rqMocks.query = { ...rqMocks.query, ...overrides };
}

describe('DocumentsSection', () => {
  beforeEach(() => {
    rqMocks.query = {
      data: undefined,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    };
    rqMocks.mutate = vi.fn();
    rqMocks.invalidateQueries = vi.fn();
    rqMocks.queryData = undefined;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders the title', () => {
    render(<DocumentsSection />);
    expect(screen.getByText('Supporting Documents')).toBeInTheDocument();
  });

  it('renders error state with retry', () => {
    setQuery({ isError: true, error: { message: 'docs fail' } });
    render(<DocumentsSection />);
    expect(screen.getByText('docs fail')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retry'));
    expect(rqMocks.query.refetch).toHaveBeenCalled();
  });

  it('renders loading skeletons', () => {
    setQuery({ isLoading: true });
    render(<DocumentsSection />);
    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0);
  });

  it('renders documents with verified and pending statuses', () => {
    setQuery({ data: DOCS });
    render(<DocumentsSection />);
    expect(screen.getByText('Policy.pdf')).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText('Needs review')).toBeInTheDocument();
    // mapped icon for Policy type, paperclip fallback for Other
    expect(screen.getByTestId('policy-icon')).toBeInTheDocument();
    expect(screen.getByTestId('paperclip')).toBeInTheDocument();
  });

  it('remove document calls mutate', () => {
    setQuery({ data: DOCS });
    render(<DocumentsSection />);
    fireEvent.click(screen.getByLabelText('Remove Policy.pdf'));
    expect(rqMocks.mutate).toHaveBeenCalled();
  });

  it('dragover sets dragging state then dragleave clears it', () => {
    setQuery({ data: DOCS });
    render(<DocumentsSection />);
    const dropzone = screen.getByText('Upload documents').closest('div').parentElement;
    fireEvent.dragOver(dropzone);
    expect(screen.getByText('Drop files here')).toBeInTheDocument();
    fireEvent.dragLeave(dropzone);
    expect(screen.getByText('Upload documents')).toBeInTheDocument();
  });

  it('file input change handles small files and triggers mutate after timeout', async () => {
    vi.useFakeTimers();
    setQuery({ data: DOCS });
    rqMocks.queryData = DOCS;
    const { container } = render(<DocumentsSection />);
    const input = container.querySelector('input[type="file"]');
    const file = new File(['x'], 'new.pdf', { type: 'application/pdf' });
    Object.defineProperty(file, 'size', { value: 5000 });
    act(() => {
      fireEvent.change(input, { target: { files: [file] } });
    });
    // uploading overlay should appear
    expect(screen.getByText(/Uploading/)).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(rqMocks.mutate).toHaveBeenCalled();
  });

  it('drop with multiple large files shows MB sizes and label', async () => {
    vi.useFakeTimers();
    setQuery({ data: DOCS });
    rqMocks.queryData = DOCS;
    render(<DocumentsSection />);
    const dropzone = screen.getByText('Upload documents').closest('div').parentElement;
    const f1 = new File(['a'], 'big1.pdf');
    const f2 = new File(['b'], 'big2.pdf');
    Object.defineProperty(f1, 'size', { value: 2 * 1048576 });
    Object.defineProperty(f2, 'size', { value: 3 * 1048576 });
    act(() => {
      fireEvent.drop(dropzone, { dataTransfer: { files: [f1, f2] } });
    });
    expect(screen.getByText(/Uploading 2 files/)).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(rqMocks.mutate).toHaveBeenCalled();
  });

  it('handleFiles is a no-op when no docs loaded', () => {
    setQuery({ data: undefined });
    const { container } = render(<DocumentsSection />);
    const input = container.querySelector('input[type="file"]');
    const file = new File(['x'], 'new.pdf');
    Object.defineProperty(file, 'size', { value: 5000 });
    fireEvent.change(input, { target: { files: [file] } });
    expect(rqMocks.mutate).not.toHaveBeenCalled();
  });

  it('removeDoc no-op when docs not loaded', () => {
    setQuery({ data: undefined });
    render(<DocumentsSection />);
    // No documents rendered, nothing to remove
    expect(screen.queryByLabelText(/Remove/)).not.toBeInTheDocument();
  });
});
