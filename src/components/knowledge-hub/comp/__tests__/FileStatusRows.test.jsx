import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import FileStatusRows from '../FileStatusRows';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: { fileStatusMap: {}, isFetchingFileStatuses: false },
  fetchFileStatuses: vi.fn((id) => ({ type: 'fetchFileStatuses', payload: id })),
  setViewerFile: vi.fn((f) => ({ type: 'setViewerFile', payload: f })),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ kHub: mocks.selectorState }),
}));

vi.mock('@/redux/slices/kHubSlice', () => ({
  fetchFileStatuses: (...args) => mocks.fetchFileStatuses(...args),
  setViewerFile: (...args) => mocks.setViewerFile(...args),
}));

vi.mock('../../utils', () => ({
  convertBytesToMB: (bytes) => (bytes ? `${bytes}B` : null),
}));

vi.mock('../StatusBadge', () => ({
  default: ({ status }) => <span data-testid="status-badge">{status}</span>,
}));

vi.mock('../../../ui/table', () => ({
  TableRow: ({ children, onClick }) => (
    <tr onClick={onClick} data-testid="row">
      {children}
    </tr>
  ),
  TableCell: ({ children }) => <td>{children}</td>,
}));

const HUB = { id: 'hub-1' };

describe('FileStatusRows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.selectorState = { fileStatusMap: {}, isFetchingFileStatuses: false };
  });

  it('fetches file statuses on mount', () => {
    render(
      <table>
        <tbody>
          <FileStatusRows hub={HUB} />
        </tbody>
      </table>
    );
    expect(mocks.fetchFileStatuses).toHaveBeenCalledWith('hub-1');
  });

  it('renders loading state while fetching with no files', () => {
    mocks.selectorState = { fileStatusMap: {}, isFetchingFileStatuses: true };
    render(
      <table>
        <tbody>
          <FileStatusRows hub={HUB} />
        </tbody>
      </table>
    );
    expect(screen.getByText(/Loading files/)).toBeInTheDocument();
  });

  it('renders empty state when no files ingested', () => {
    render(
      <table>
        <tbody>
          <FileStatusRows hub={HUB} />
        </tbody>
      </table>
    );
    expect(screen.getByText('No files ingested yet.')).toBeInTheDocument();
  });

  it('renders file rows and dispatches setViewerFile on row click', () => {
    mocks.selectorState = {
      isFetchingFileStatuses: false,
      fileStatusMap: {
        'hub-1': [
          {
            id: 'f1',
            file_name: 'doc.pdf',
            status: 'completed',
            file_size: 2048,
            processed_chunks: 3,
            total_chunks: 5,
          },
          {
            id: 'f2',
            file_name: '',
            status: 'processing',
            file_size: null,
            processed_chunks: null,
            total_chunks: null,
          },
        ],
      },
    };
    render(
      <table>
        <tbody>
          <FileStatusRows hub={HUB} />
        </tbody>
      </table>
    );
    expect(screen.getByText('doc.pdf')).toBeInTheDocument();
    expect(screen.getByText('Untitled')).toBeInTheDocument();
    expect(screen.getByText('3/5 chunks')).toBeInTheDocument();

    fireEvent.click(screen.getAllByTestId('row')[0]);
    expect(mocks.setViewerFile).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'f1', vector_db_id: 'hub-1' })
    );
  });

  it('starts a polling interval while files are active', () => {
    vi.useFakeTimers();
    const setIntervalSpy = vi.spyOn(window, 'setInterval');
    mocks.selectorState = {
      isFetchingFileStatuses: false,
      fileStatusMap: {
        'hub-1': [{ id: 'f1', file_name: 'a.pdf', status: 'pending', file_size: 10 }],
      },
    };
    render(
      <table>
        <tbody>
          <FileStatusRows hub={HUB} />
        </tbody>
      </table>
    );
    expect(setIntervalSpy).toHaveBeenCalled();
    setIntervalSpy.mockRestore();
    vi.useRealTimers();
  });
});
