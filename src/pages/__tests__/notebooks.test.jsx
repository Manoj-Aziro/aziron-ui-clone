import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Notebooks from '../Notebooks';

const mocks = vi.hoisted(() => ({
  notebookId: undefined,
  navigate: vi.fn(),
  token: 'tok-1',
  listNotebooks: vi.fn(),
  toastError: vi.fn(),
  listProps: null,
  jupyterProps: null,
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ notebookId: mocks.notebookId }),
  useNavigate: () => mocks.navigate,
}));

vi.mock('sonner', () => ({
  toast: { error: (...args) => mocks.toastError(...args) },
}));

vi.mock('@/services/apiService', () => ({
  listNotebooks: (...args) => mocks.listNotebooks(...args),
}));

vi.mock('@/hooks/use-auth', () => ({
  useAuthToken: () => mocks.token,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick }) => <button onClick={onClick}>{children}</button>,
}));

vi.mock('@/components/notebooks/NotebookList', () => ({
  NotebookList: (props) => {
    mocks.listProps = props;
    return <div data-testid="notebook-list" data-count={props.notebooks.length} />;
  },
}));

vi.mock('@/components/notebooks/JupyterPanel', () => ({
  JupyterPanel: (props) => {
    mocks.jupyterProps = props;
    return <div data-testid="jupyter-panel" data-name={props.initialNotebook?.name ?? ''} />;
  },
}));

const NB_ROWS = [
  { id: '11111111-1111-1111-1111-111111111111', name: 'Analysis' },
  { id: '22222222-2222-2222-2222-222222222222', name: 'Training' },
  { id: '33333333-3333-3333-3333-333333333333', name: 'hidden_cell_1' },
];

describe('Notebooks page', () => {
  beforeEach(() => {
    mocks.notebookId = undefined;
    mocks.navigate.mockReset();
    mocks.toastError.mockReset();
    mocks.listProps = null;
    mocks.jupyterProps = null;
    mocks.listNotebooks.mockResolvedValue({ data: { notebooks: NB_ROWS } });
  });

  it('loads and filters notebooks, hiding _cell_ entries', async () => {
    render(<Notebooks />);

    await waitFor(() => {
      expect(mocks.listProps?.notebooks.length).toBe(2);
    });
    expect(screen.getByText('Notebooks')).toBeInTheDocument();
    expect(screen.getByTestId('jupyter-panel')).toBeInTheDocument();
  });

  it('shows an error toast when listing notebooks fails', async () => {
    mocks.listNotebooks.mockRejectedValue(new Error('nope'));

    render(<Notebooks />);

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to load notebooks');
    });
  });

  it('resolves a UUID param to a notebook row', async () => {
    mocks.notebookId = '22222222-2222-2222-2222-222222222222';

    render(<Notebooks />);

    await waitFor(() => {
      expect(mocks.jupyterProps?.initialNotebook?.name).toBe('Training');
    });
  });

  it('rewrites a legacy name param to the UUID url', async () => {
    mocks.notebookId = 'Analysis';

    render(<Notebooks />);

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith(
        '/notebooks/11111111-1111-1111-1111-111111111111',
        { replace: true }
      );
    });
  });

  it('navigates back to /notebooks when the param cannot be resolved', async () => {
    mocks.notebookId = 'does-not-exist';

    render(<Notebooks />);

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith('/notebooks', { replace: true });
    });
  });

  it('opens a notebook in jupyter via the list onSelect handler', async () => {
    render(<Notebooks />);

    await waitFor(() => expect(mocks.listProps).toBeTruthy());

    mocks.listProps.onSelect({ id: 'abc', name: 'Quick' });
    expect(mocks.navigate).toHaveBeenCalledWith('/notebooks/abc');
  });

  it('clears the editor when the open notebook is deleted', async () => {
    mocks.notebookId = '11111111-1111-1111-1111-111111111111';

    render(<Notebooks />);

    await waitFor(() =>
      expect(mocks.jupyterProps?.initialNotebook?.name).toBe('Analysis')
    );

    mocks.listProps.onDeleted('Analysis');
    expect(mocks.navigate).toHaveBeenCalledWith('/notebooks', { replace: true });

    // No-op path: deleting with a falsy name does nothing extra
    mocks.navigate.mockClear();
    mocks.listProps.onDeleted('');
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('refreshes notebooks when the refresh button is clicked', async () => {
    render(<Notebooks />);

    await waitFor(() => expect(mocks.listNotebooks).toHaveBeenCalledTimes(1));

    screen.getByText('Refresh').click();

    await waitFor(() => expect(mocks.listNotebooks).toHaveBeenCalledTimes(2));
  });

  it('accepts notebooks returned directly as an array on data', async () => {
    mocks.listNotebooks.mockResolvedValue({ data: NB_ROWS });

    render(<Notebooks />);

    await waitFor(() => {
      expect(mocks.listProps?.notebooks.length).toBe(2);
    });
  });

  it('falls back to an empty list when the response is not an array', async () => {
    mocks.listNotebooks.mockResolvedValue({ data: { notebooks: 'nope' } });

    render(<Notebooks />);

    await waitFor(() => {
      expect(mocks.listProps?.notebooks.length).toBe(0);
    });
  });

  it('toggles history open via the jupyter onHistoryOpenChange callback', async () => {
    render(<Notebooks />);

    await waitFor(() => expect(mocks.jupyterProps).toBeTruthy());

    const { act } = await import('@testing-library/react');
    act(() => {
      mocks.jupyterProps.onHistoryOpenChange(true);
    });

    expect(screen.getByTestId('jupyter-panel')).toBeInTheDocument();
  });

  it('opens a notebook via the list onEditInJupyter handler', async () => {
    render(<Notebooks />);

    await waitFor(() => expect(mocks.listProps).toBeTruthy());

    mocks.listProps.onEditInJupyter({ name: 'NoIdNotebook' });
    expect(mocks.navigate).toHaveBeenCalledWith('/notebooks/NoIdNotebook');
  });

  it('clears editor when deleted name matches the route param but not the open notebook', async () => {
    mocks.notebookId = 'Training';

    render(<Notebooks />);

    await waitFor(() => expect(mocks.listProps).toBeTruthy());

    mocks.navigate.mockClear();
    mocks.listProps.onDeleted('Training');
    expect(mocks.navigate).toHaveBeenCalledWith('/notebooks', { replace: true });
  });
});
