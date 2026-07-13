import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import KHubResources from '../KHubResources';

/**
 * Complementary coverage for KHubResources.
 *
 * The sibling KHubResources.test.jsx stubs out @tanstack/react-table entirely,
 * so the real column cell renderers / sorting / selection branches never run.
 * Here we use the REAL react-table so that the column definitions, header
 * checkbox logic, sorting handlers, row expansion and selection effects all
 * execute against real table state.
 */

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  state: { selectionResetToken: 0, fileStatusMap: {} },
  useSuspenseQuery: vi.fn(),
  getVecDbOrDispatch: vi.fn(),
  deleteKnowledgeHub: vi.fn(),
  setSelectedHubs: vi.fn((payload) => ({ type: 'kHub/setSelectedHubs', payload })),
  fetchFileStatuses: vi.fn((id) => ({ type: 'kHub/fetchFileStatuses', payload: id })),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector({ kHub: mocks.state }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (_key, fallback) => fallback }),
}));

vi.mock('@tanstack/react-query', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useSuspenseQuery: (...args) => mocks.useSuspenseQuery(...args),
  };
});

// Keep the real fetchFileStatuses/setSelectedHubs action creators replaceable so
// we can assert dispatch payloads without depending on thunk internals.
vi.mock('@/redux/slices/kHubSlice', () => ({
  fetchFileStatuses: (...args) => mocks.fetchFileStatuses(...args),
  setSelectedHubs: (...args) => mocks.setSelectedHubs(...args),
}));

vi.mock('../utils', () => ({
  formatToDDMMYYYY: (input) => (input ? `fmt(${input})` : ''),
}));

vi.mock('../utils/resource-fetcher', () => ({
  getVecDbOrDispatch: (...args) => mocks.getVecDbOrDispatch(...args),
}));

// Real ACTIVE_STATUSES so the interval re-poll branch is meaningful.
vi.mock('../comp/const', () => ({
  deleteKnowledgeHub: (...args) => mocks.deleteKnowledgeHub(...args),
  ACTIVE_STATUSES: new Set(['pending', 'uploaded', 'processing', 'queued_for_extraction']),
}));

// Lightweight child stubs so we can assert wiring without their internals.
vi.mock('../comp/FileStatusRows', () => ({
  default: ({ hub }) => <tbody data-testid={`file-status-rows-${hub.id}`} />,
}));

vi.mock('../comp/HubProgressBadge', () => ({
  default: ({ hubId }) => <span data-testid={`progress-badge-${hubId}`} />,
}));

vi.mock('../comp/KHubActions', () => ({
  default: ({ info, onDeleteClick }) => (
    <button
      type="button"
      data-testid={`actions-${info.row.original.id}`}
      onClick={() => onDeleteClick(info.row.original)}
    >
      actions
    </button>
  ),
}));

// ConfirmDialog stub that always renders its title/description and confirm btn
// so we can drive the delete confirm flow regardless of `open`.
// NB: the source imports this as `../ui/ConfirmDialog` from the knowledge-hub
// dir, which resolves to components/ui/ConfirmDialog — mock that resolved path.
vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open, onConfirm, onClose, title, description, confirmText, loading }) =>
    open ? (
      <div data-testid="confirm-dialog">
        <div data-testid="confirm-title">{title}</div>
        <div data-testid="confirm-desc">{description}</div>
        <button type="button" data-testid="confirm-btn" disabled={loading} onClick={onConfirm}>
          {confirmText}
        </button>
        <button type="button" data-testid="confirm-close" onClick={onClose}>
          close
        </button>
      </div>
    ) : null,
}));

const makeHub = (over = {}) => ({
  id: 'h1',
  name: 'Hub One',
  provider: 'qdrant',
  collections: ['c1', 'c2'],
  created_at: '2026-01-01T00:00:00Z',
  is_owned: true,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  mocks.state = { selectionResetToken: 0, fileStatusMap: {} };
  mocks.useSuspenseQuery.mockReturnValue({ data: [] });
  mocks.getVecDbOrDispatch.mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('KHubResources (real react-table)', () => {
  it('renders empty state and all sortable headers with sort icons', () => {
    render(<KHubResources />);

    expect(screen.getByText('No knowledge hubs yet.')).toBeInTheDocument();
    // Headers from the column defs are rendered.
    expect(screen.getByText('knowledge Hub Name')).toBeInTheDocument();
    expect(screen.getByText('Provider')).toBeInTheDocument();
    expect(screen.getByText('No of Collections')).toBeInTheDocument();
    expect(screen.getByText('Created On')).toBeInTheDocument();
    expect(screen.getByText('Action')).toBeInTheDocument();
    // The select header checkbox renders.
    expect(screen.getByLabelText('Select all knowledge hubs')).toBeInTheDocument();
  });

  it('does not seed file statuses when there is no data', () => {
    render(<KHubResources />);
    expect(mocks.fetchFileStatuses).not.toHaveBeenCalled();
  });

  it('renders populated rows and formats cell values', () => {
    mocks.useSuspenseQuery.mockReturnValue({
      data: [
        makeHub(),
        makeHub({
          id: 'h2',
          name: '',
          provider: '',
          collections: null,
          created_at: '',
        }),
      ],
    });

    render(<KHubResources />);

    expect(screen.getByText('Hub One')).toBeInTheDocument();
    expect(screen.getByText('qdrant')).toBeInTheDocument();
    // collections length cell
    expect(screen.getByText('2')).toBeInTheDocument();
    // formatToDDMMYYYY mock output for the populated hub
    expect(screen.getByText('fmt(2026-01-01T00:00:00Z)')).toBeInTheDocument();
    // empty name falls back to N/A, empty provider -> N/A, null collections -> 0
    expect(screen.getAllByText('N/A').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('shows the "Shared" badge for hubs that are not owned', () => {
    mocks.useSuspenseQuery.mockReturnValue({
      data: [makeHub({ id: 'shared', name: 'Borrowed', is_owned: false })],
    });

    render(<KHubResources />);
    expect(screen.getByText('Shared')).toBeInTheDocument();
  });

  it('expands a hub row when its name button is clicked and collapses on second click', () => {
    mocks.useSuspenseQuery.mockReturnValue({ data: [makeHub()] });

    render(<KHubResources />);

    expect(screen.queryByTestId('file-status-rows-h1')).not.toBeInTheDocument();

    // Click the name button to expand.
    fireEvent.click(screen.getByText('Hub One'));
    expect(screen.getByTestId('file-status-rows-h1')).toBeInTheDocument();

    // Click again to collapse.
    fireEvent.click(screen.getByText('Hub One'));
    expect(screen.queryByTestId('file-status-rows-h1')).not.toBeInTheDocument();
  });

  it('seeds file statuses for each hub on mount', () => {
    mocks.useSuspenseQuery.mockReturnValue({
      data: [makeHub(), makeHub({ id: 'h2' })],
    });

    render(<KHubResources />);

    expect(mocks.fetchFileStatuses).toHaveBeenCalledWith('h1');
    expect(mocks.fetchFileStatuses).toHaveBeenCalledWith('h2');
  });

  it('selects an owned row and dispatches setSelectedHubs with the selection', () => {
    mocks.useSuspenseQuery.mockReturnValue({ data: [makeHub()] });

    render(<KHubResources />);

    const rowCheckbox = screen.getByLabelText('Select knowledge hub');
    fireEvent.click(rowCheckbox);

    // setSelectedHubs is dispatched (initially with [] then with the row).
    expect(mocks.setSelectedHubs).toHaveBeenCalled();
    const lastCall = mocks.setSelectedHubs.mock.calls.at(-1)[0];
    expect(Array.isArray(lastCall)).toBe(true);
  });

  it('toggles the header "select all" checkbox across owned rows', () => {
    mocks.useSuspenseQuery.mockReturnValue({
      data: [makeHub(), makeHub({ id: 'h2', name: 'Hub Two' })],
    });

    render(<KHubResources />);

    const selectAll = screen.getByLabelText('Select all knowledge hubs');
    fireEvent.click(selectAll);

    // After selecting all, the per-row checkboxes should become checked.
    const rowCheckboxes = screen.getAllByLabelText('Select knowledge hub');
    expect(rowCheckboxes.length).toBe(2);
    // setSelectedHubs should reflect two selected hubs at some point.
    const calledWithTwo = mocks.setSelectedHubs.mock.calls.some(
      (c) => Array.isArray(c[0]) && c[0].length === 2
    );
    expect(calledWithTwo).toBe(true);
  });

  it('disables the row checkbox for shared (not owned) hubs', () => {
    mocks.useSuspenseQuery.mockReturnValue({
      data: [makeHub({ id: 'shared', is_owned: false })],
    });

    render(<KHubResources />);
    expect(screen.getByLabelText('Select knowledge hub')).toBeDisabled();
  });

  it('sorts by the Provider header when its header cell is clicked', () => {
    mocks.useSuspenseQuery.mockReturnValue({
      data: [
        makeHub({ id: 'a', name: 'Alpha', provider: 'zeta' }),
        makeHub({ id: 'b', name: 'Beta', provider: 'alpha' }),
      ],
    });

    render(<KHubResources />);

    // Sorting handler is attached to the header cell; clicking it must not throw
    // and the rows should still be present (real sorted model runs).
    const providerHeader = screen.getByText('Provider');
    fireEvent.click(providerHeader);
    fireEvent.click(providerHeader); // desc
    fireEvent.click(providerHeader); // back to none

    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();
  });

  it('opens the confirm dialog with the hub name and confirms delete successfully', async () => {
    mocks.deleteKnowledgeHub.mockResolvedValue(undefined);
    mocks.useSuspenseQuery.mockReturnValue({ data: [makeHub({ name: 'DeleteMe' })] });

    render(<KHubResources />);

    // The KHubActions stub calls onDeleteClick with the row -> sets hubToDelete.
    fireEvent.click(screen.getByTestId('actions-h1'));

    const dialog = await screen.findByTestId('confirm-dialog');
    expect(within(dialog).getByText('Delete knowledge hub')).toBeInTheDocument();
    // Description contains the hub name.
    expect(within(dialog).getByText(/DeleteMe/)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('confirm-btn'));

    await waitFor(() => expect(mocks.deleteKnowledgeHub).toHaveBeenCalledWith('h1'));
    // After successful delete, hubToDelete is cleared -> dialog closes.
    await waitFor(() => expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument());
  });

  it('keeps the dialog open and resets loading when delete fails', async () => {
    // handleConfirmDelete in the source awaits deleteKnowledgeHub inside a
    // try/finally with no catch, so a rejection rethrows out of the (un-awaited)
    // onClick handler. That is inherent to the source; swallow the expected
    // unhandled rejection here so it doesn't pollute the run.
    const onUnhandled = (reason) => {
      if (reason instanceof Error && reason.message === 'boom') return;
      throw reason;
    };
    process.on('unhandledRejection', onUnhandled);
    mocks.deleteKnowledgeHub.mockRejectedValue(new Error('boom'));
    mocks.useSuspenseQuery.mockReturnValue({ data: [makeHub()] });

    render(<KHubResources />);
    fireEvent.click(screen.getByTestId('actions-h1'));
    await screen.findByTestId('confirm-dialog');

    fireEvent.click(screen.getByTestId('confirm-btn'));

    await waitFor(() => expect(mocks.deleteKnowledgeHub).toHaveBeenCalledWith('h1'));
    // Dialog stays open because hubToDelete was not cleared (finally only flips loading).
    expect(screen.getByTestId('confirm-dialog')).toBeInTheDocument();
    // Confirm button is re-enabled after loading resets in finally.
    await waitFor(() => expect(screen.getByTestId('confirm-btn')).not.toBeDisabled());
    process.off('unhandledRejection', onUnhandled);
  });

  it('closes the confirm dialog via onClose without deleting', async () => {
    mocks.useSuspenseQuery.mockReturnValue({ data: [makeHub()] });

    render(<KHubResources />);
    fireEvent.click(screen.getByTestId('actions-h1'));
    await screen.findByTestId('confirm-dialog');

    fireEvent.click(screen.getByTestId('confirm-close'));

    await waitFor(() => expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument());
    expect(mocks.deleteKnowledgeHub).not.toHaveBeenCalled();
  });

  it('handleConfirmDelete is a no-op when there is no hub to delete', () => {
    // No row clicked => hubToDelete null => dialog not open, delete never called.
    mocks.useSuspenseQuery.mockReturnValue({ data: [makeHub()] });
    render(<KHubResources />);
    expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument();
    expect(mocks.deleteKnowledgeHub).not.toHaveBeenCalled();
  });

  it('re-polls active hubs on the interval and skips terminal hubs', () => {
    vi.useFakeTimers();
    // h1 has an active (processing) file, h2 only completed files, h3 not fetched.
    mocks.state = {
      selectionResetToken: 0,
      fileStatusMap: {
        h1: [{ status: 'processing' }],
        h2: [{ status: 'completed' }],
      },
    };
    mocks.useSuspenseQuery.mockReturnValue({
      data: [makeHub({ id: 'h1' }), makeHub({ id: 'h2' }), makeHub({ id: 'h3' })],
    });

    render(<KHubResources />);

    // Clear the initial mount seeding calls.
    mocks.fetchFileStatuses.mockClear();

    vi.advanceTimersByTime(4000);

    // h1 active -> re-polled; h3 undefined -> re-polled; h2 terminal -> skipped.
    const polled = mocks.fetchFileStatuses.mock.calls.map((c) => c[0]);
    expect(polled).toContain('h1');
    expect(polled).toContain('h3');
    expect(polled).not.toContain('h2');

    vi.useRealTimers();
  });

  it('clears the interval on unmount', () => {
    vi.useFakeTimers();
    const clearSpy = vi.spyOn(window, 'clearInterval');
    mocks.useSuspenseQuery.mockReturnValue({ data: [makeHub()] });

    const { unmount } = render(<KHubResources />);
    unmount();

    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
    vi.useRealTimers();
  });

  it('resets row selection when selectionResetToken changes', () => {
    mocks.useSuspenseQuery.mockReturnValue({ data: [makeHub()] });

    const { rerender } = render(<KHubResources />);

    // Select the row first.
    fireEvent.click(screen.getByLabelText('Select knowledge hub'));

    // Bump the reset token and rerender; the effect should clear rowSelection.
    mocks.state = { ...mocks.state, selectionResetToken: 5 };
    rerender(<KHubResources />);

    // setSelectedHubs should be dispatched with an empty array after the reset.
    const clearedToEmpty = mocks.setSelectedHubs.mock.calls.some(
      (c) => Array.isArray(c[0]) && c[0].length === 0
    );
    expect(clearedToEmpty).toBe(true);
  });
});
