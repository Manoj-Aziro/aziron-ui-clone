import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  listNotebooks: vi.fn(),
  toastError: vi.fn(),
  useAuthToken: vi.fn(),
  useParams: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('@/services/apiService', () => ({
  listNotebooks: (...a) => mocks.listNotebooks(...a),
}));

vi.mock('sonner', () => ({
  toast: { error: (...a) => mocks.toastError(...a) },
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthToken: (...a) => mocks.useAuthToken(...a),
}));

vi.mock('react-router-dom', () => ({
  useParams: (...a) => mocks.useParams(...a),
  useNavigate: () => mocks.navigate,
}));

vi.mock('lucide-react', () => ({
  RefreshCw: (props) => <svg data-testid="icon-refresh" {...props} />,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, ...rest }) => (
    <button onClick={onClick} {...rest}>
      {children}
    </button>
  ),
}));

// Capture the props NotebookList receives so we can drive the callbacks.
let notebookListProps = null;
vi.mock('@/components/notebooks/NotebookList', () => ({
  NotebookList: (props) => {
    notebookListProps = props;
    return (
      <div data-testid="notebook-list">
        <span data-testid="nl-loading">{String(props.loading)}</span>
        <span data-testid="nl-selected">{props.selectedName ?? ''}</span>
        <span data-testid="nl-count">{props.notebooks.length}</span>
      </div>
    );
  },
}));

let jupyterPanelProps = null;
vi.mock('@/components/notebooks/JupyterPanel', () => ({
  JupyterPanel: (props) => {
    jupyterPanelProps = props;
    return (
      <div data-testid="jupyter-panel">
        <span data-testid="jp-token">{props.token ?? ''}</span>
        <span data-testid="jp-notebook">
          {props.initialNotebook?.id ?? props.initialNotebook?.name ?? 'none'}
        </span>
      </div>
    );
  },
}));

import Notebooks from '../Notebooks';

const UUID = '12345678-1234-1234-1234-1234567890ab';

const nb = (over = {}) => ({
  id: UUID,
  name: 'analysis.ipynb',
  size_bytes: 100,
  created_at: '2024-01-01',
  updated_at: '2024-01-02',
  ...over,
});

const resolveList = (rows) =>
  mocks.listNotebooks.mockResolvedValue({ data: { notebooks: rows } });

beforeEach(() => {
  notebookListProps = null;
  jupyterPanelProps = null;
  mocks.useAuthToken.mockReturnValue('tok-123');
  mocks.useParams.mockReturnValue({});
  mocks.listNotebooks.mockResolvedValue({ data: { notebooks: [] } });
});

describe('Notebooks page', () => {
  it('renders header, refresh button and panels, and fetches notebooks on mount', async () => {
    resolveList([nb({ name: 'a.ipynb', id: 'id-a' })]);
    render(<Notebooks />);

    expect(screen.getByText('Notebooks')).toBeInTheDocument();
    expect(screen.getByTestId('jupyter-panel')).toBeInTheDocument();
    expect(screen.getByTestId('jp-token')).toHaveTextContent('tok-123');

    await waitFor(() => expect(mocks.listNotebooks).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId('nl-count')).toHaveTextContent('1'));
  });

  it('filters out notebooks whose name includes _cell_', async () => {
    resolveList([
      nb({ name: 'keep.ipynb', id: 'id-keep' }),
      nb({ name: 'foo_cell_1.ipynb', id: 'id-cell' }),
      nb({ name: 'also-keep.ipynb', id: 'id-keep2' }),
    ]);
    render(<Notebooks />);

    await waitFor(() => expect(screen.getByTestId('nl-count')).toHaveTextContent('2'));
  });

  it('handles res.data being an array directly', async () => {
    mocks.listNotebooks.mockResolvedValue({ data: [nb({ id: 'arr-1', name: 'arr.ipynb' })] });
    render(<Notebooks />);
    await waitFor(() => expect(screen.getByTestId('nl-count')).toHaveTextContent('1'));
  });

  it('handles non-array data shape by defaulting to empty list', async () => {
    mocks.listNotebooks.mockResolvedValue({ data: { notebooks: 'not-an-array' } });
    render(<Notebooks />);
    await waitFor(() => expect(mocks.listNotebooks).toHaveBeenCalled());
    expect(screen.getByTestId('nl-count')).toHaveTextContent('0');
  });

  it('shows error toast when fetch fails', async () => {
    mocks.listNotebooks.mockRejectedValue(new Error('boom'));
    render(<Notebooks />);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Failed to load notebooks'));
    expect(screen.getByTestId('nl-count')).toHaveTextContent('0');
  });

  it('refreshes notebooks when the Refresh button is clicked', async () => {
    resolveList([nb({ id: 'r-1', name: 'r.ipynb' })]);
    render(<Notebooks />);
    await waitFor(() => expect(mocks.listNotebooks).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByText('Refresh'));
    await waitFor(() => expect(mocks.listNotebooks).toHaveBeenCalledTimes(2));
  });

  it('resolves a UUID param to a notebook and opens it (no rewrite when id matches)', async () => {
    mocks.useParams.mockReturnValue({ notebookId: UUID });
    resolveList([nb()]);
    render(<Notebooks />);

    await waitFor(() => expect(screen.getByTestId('jp-notebook')).toHaveTextContent(UUID));
    expect(screen.getByTestId('nl-selected')).toHaveTextContent('analysis.ipynb');
    // id already matches param -> no navigate rewrite
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('resolves a legacy name param and rewrites URL to the UUID form', async () => {
    mocks.useParams.mockReturnValue({ notebookId: 'analysis.ipynb' });
    resolveList([nb()]);
    render(<Notebooks />);

    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith(`/notebooks/${UUID}`, { replace: true })
    );
    expect(screen.getByTestId('jp-notebook')).toHaveTextContent(UUID);
  });

  it('navigates to empty state when the param does not resolve to any notebook', async () => {
    mocks.useParams.mockReturnValue({ notebookId: 'does-not-exist' });
    resolveList([nb()]);
    render(<Notebooks />);

    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith('/notebooks', { replace: true })
    );
    expect(screen.getByTestId('jp-notebook')).toHaveTextContent('none');
  });

  it('clears the open notebook when there is no param', async () => {
    mocks.useParams.mockReturnValue({});
    resolveList([nb()]);
    render(<Notebooks />);

    await waitFor(() => expect(mocks.listNotebooks).toHaveBeenCalled());
    expect(screen.getByTestId('jp-notebook')).toHaveTextContent('none');
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('does not resolve while the notebook list is still empty', async () => {
    mocks.useParams.mockReturnValue({ notebookId: UUID });
    // returns empty list -> resolution effect bails on notebooks.length === 0
    resolveList([]);
    render(<Notebooks />);

    await waitFor(() => expect(mocks.listNotebooks).toHaveBeenCalled());
    expect(screen.getByTestId('jp-notebook')).toHaveTextContent('none');
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('opens a notebook via the list onSelect callback (id present)', async () => {
    resolveList([nb({ id: 'sel-1', name: 'sel.ipynb' })]);
    render(<Notebooks />);
    // Wait until the fetch + resolution effect have fully settled (count rendered)
    // so the resolution effect cannot later override our onSelect state update.
    await waitFor(() => expect(screen.getByTestId('nl-count')).toHaveTextContent('1'));

    act(() => notebookListProps.onSelect({ id: 'sel-1', name: 'sel.ipynb' }));

    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/notebooks/sel-1'));
    expect(screen.getByTestId('jp-notebook')).toHaveTextContent('sel-1');
  });

  it('opens a notebook via onSelect falling back to name when id is missing', async () => {
    resolveList([nb({ id: 'x', name: 'x.ipynb' })]);
    render(<Notebooks />);
    await waitFor(() => expect(screen.getByTestId('nl-count')).toHaveTextContent('1'));

    act(() => notebookListProps.onSelect({ name: 'noid.ipynb' }));

    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/notebooks/noid.ipynb'));
  });

  it('clears editor and navigates home when the open notebook is deleted', async () => {
    mocks.useParams.mockReturnValue({ notebookId: UUID });
    resolveList([nb()]);
    render(<Notebooks />);
    await waitFor(() => expect(screen.getByTestId('jp-notebook')).toHaveTextContent(UUID));

    mocks.navigate.mockClear();
    act(() => notebookListProps.onDeleted('analysis.ipynb'));

    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith('/notebooks', { replace: true })
    );
    expect(screen.getByTestId('jp-notebook')).toHaveTextContent('none');
  });

  it('ignores delete when no name provided', async () => {
    resolveList([nb()]);
    render(<Notebooks />);
    await waitFor(() => expect(notebookListProps).not.toBeNull());

    mocks.navigate.mockClear();
    act(() => notebookListProps.onDeleted(undefined));
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('ignores delete of a notebook that is not currently open', async () => {
    resolveList([nb({ id: 'open-1', name: 'open.ipynb' })]);
    render(<Notebooks />);
    await waitFor(() => expect(screen.getByTestId('nl-count')).toHaveTextContent('1'));

    // Open one notebook
    act(() => notebookListProps.onSelect({ id: 'open-1', name: 'open.ipynb' }));
    await waitFor(() => expect(screen.getByTestId('jp-notebook')).toHaveTextContent('open-1'));

    mocks.navigate.mockClear();
    act(() => notebookListProps.onDeleted('some-other.ipynb'));
    expect(mocks.navigate).not.toHaveBeenCalled();
    // still open
    expect(screen.getByTestId('jp-notebook')).toHaveTextContent('open-1');
  });

  it('toggles the history container layout via onHistoryOpenChange', async () => {
    resolveList([nb()]);
    const { container } = render(<Notebooks />);
    await waitFor(() => expect(jupyterPanelProps).not.toBeNull());

    // Initially the history container is hidden.
    expect(container.querySelector('.hidden')).toBeTruthy();

    act(() => jupyterPanelProps.onHistoryOpenChange(true));
    await waitFor(() => expect(container.querySelector('.border-t')).toBeTruthy());
  });
});
