import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import FileStatusRows from '../FileStatusRows';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  selectorState: {
    fileStatusMap: {},
    isFetchingFileStatuses: false,
  },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ kHub: mocks.selectorState }),
}));

// Slice actions/thunks -> identifiable plain objects so we can assert dispatch args.
vi.mock('@/redux/slices/kHubSlice', () => ({
  fetchFileStatuses: (hubId) => ({ type: 'kHub/fetchFileStatuses', payload: hubId }),
  setViewerFile: (file) => ({ type: 'kHub/setViewerFile', payload: file }),
}));

vi.mock('../../utils', () => ({
  convertBytesToMB: (bytes) => (bytes ? `${(bytes / 1024 / 1024).toFixed(2)} MB` : null),
}));

// Render rows inside a real table body so TableRow/TableCell (tr/td) are valid DOM.
function renderInTable(ui) {
  return render(
    <table>
      <tbody>{ui}</tbody>
    </table>
  );
}

describe('FileStatusRows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mocks.selectorState = {
      fileStatusMap: {},
      isFetchingFileStatuses: false,
    };
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('triggers an initial fetch on mount', () => {
    renderInTable(<FileStatusRows hub={{ id: 'hub-1' }} />);

    expect(mocks.dispatch).toHaveBeenCalledWith({
      type: 'kHub/fetchFileStatuses',
      payload: 'hub-1',
    });
  });

  it('renders the loading state while fetching with no files', () => {
    mocks.selectorState.isFetchingFileStatuses = true;
    mocks.selectorState.fileStatusMap = {};

    renderInTable(<FileStatusRows hub={{ id: 'hub-1' }} />);

    expect(screen.getByText(/Loading files/i)).toBeInTheDocument();
  });

  it('renders the empty state when not fetching and no files exist', () => {
    mocks.selectorState.isFetchingFileStatuses = false;
    mocks.selectorState.fileStatusMap = { 'hub-1': [] };

    renderInTable(<FileStatusRows hub={{ id: 'hub-1' }} />);

    expect(screen.getByText(/No files ingested yet/i)).toBeInTheDocument();
  });

  it('renders file rows with name, size, chunk progress and status', () => {
    mocks.selectorState.fileStatusMap = {
      'hub-1': [
        {
          id: 'f-1',
          file_name: 'report.pdf',
          status: 'completed',
          file_size: 2 * 1024 * 1024,
          processed_chunks: 3,
          total_chunks: 10,
        },
      ],
    };

    renderInTable(<FileStatusRows hub={{ id: 'hub-1' }} />);

    expect(screen.getByText('report.pdf')).toBeInTheDocument();
    // StatusBadge maps 'completed' -> 'Ready'.
    expect(screen.getByText('Ready')).toBeInTheDocument();
    expect(screen.getByText('2.00 MB')).toBeInTheDocument();
    expect(screen.getByText('3/10 chunks')).toBeInTheDocument();
  });

  it('falls back to placeholders for missing name, size and chunk info', () => {
    mocks.selectorState.fileStatusMap = {
      'hub-1': [
        {
          id: 'f-2',
          file_name: '',
          status: 'completed',
          file_size: 0,
          processed_chunks: null,
          total_chunks: null,
        },
      ],
    };

    renderInTable(<FileStatusRows hub={{ id: 'hub-1' }} />);

    expect(screen.getByText('Untitled')).toBeInTheDocument();
    // size '—' and chunks '—' both render as the em dash placeholder.
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2);
  });

  it('dispatches setViewerFile (with vector_db_id) when a row is clicked', () => {
    const file = {
      id: 'f-3',
      file_name: 'doc.txt',
      status: 'completed',
      file_size: 1024,
      processed_chunks: 1,
      total_chunks: 1,
    };
    mocks.selectorState.fileStatusMap = { 'hub-1': [file] };

    renderInTable(<FileStatusRows hub={{ id: 'hub-1' }} />);

    fireEvent.click(screen.getByRole('row'));

    expect(mocks.dispatch).toHaveBeenCalledWith({
      type: 'kHub/setViewerFile',
      payload: { ...file, vector_db_id: 'hub-1' },
    });
  });

  it('polls every 3s while files are still active and clears on unmount', () => {
    const setIntervalSpy = vi.spyOn(window, 'setInterval');
    const clearIntervalSpy = vi.spyOn(window, 'clearInterval');

    mocks.selectorState.fileStatusMap = {
      'hub-1': [{ id: 'f-4', status: 'processing', file_name: 'p.pdf' }],
    };

    const { unmount } = renderInTable(<FileStatusRows hub={{ id: 'hub-1' }} />);

    // Initial fetch dispatched once.
    const initialCalls = mocks.dispatch.mock.calls.length;
    expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 3000);

    // Advance time -> polling fetch fires.
    vi.advanceTimersByTime(3000);
    expect(mocks.dispatch.mock.calls.length).toBeGreaterThan(initialCalls);

    unmount();
    expect(clearIntervalSpy).toHaveBeenCalled();
  });

  it('does not start polling when no files are active', () => {
    const setIntervalSpy = vi.spyOn(window, 'setInterval');

    mocks.selectorState.fileStatusMap = {
      'hub-1': [{ id: 'f-5', status: 'completed', file_name: 'done.pdf' }],
    };

    renderInTable(<FileStatusRows hub={{ id: 'hub-1' }} />);

    expect(setIntervalSpy).not.toHaveBeenCalled();
  });

  it('treats pending/uploaded/queued_for_extraction files as active for polling', () => {
    const setIntervalSpy = vi.spyOn(window, 'setInterval');

    mocks.selectorState.fileStatusMap = {
      'hub-1': [
        { id: 'a', status: 'pending', file_name: 'a' },
        { id: 'b', status: 'uploaded', file_name: 'b' },
        { id: 'c', status: 'queued_for_extraction', file_name: 'c' },
      ],
    };

    renderInTable(<FileStatusRows hub={{ id: 'hub-1' }} />);

    expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 3000);
  });

  it('handles a hub id with no entry in fileStatusMap (defaults to empty array)', () => {
    mocks.selectorState.isFetchingFileStatuses = false;
    mocks.selectorState.fileStatusMap = { 'other-hub': [{ id: 'x', status: 'completed' }] };

    renderInTable(<FileStatusRows hub={{ id: 'hub-1' }} />);

    expect(screen.getByText(/No files ingested yet/i)).toBeInTheDocument();
  });
});
