import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import CanvasProjects from '@/pages/Canvas/CanvasProjects';

// Shared mutable harness: lets each test control redux state, the value returned
// from dispatched thunks (via .unwrap), and assert dispatch/navigate/toast calls.
const H = {
  reduxState: { canvas: { projects: [], projectsLoading: false } },
  dispatchMock: vi.fn(),
  navigateMock: vi.fn(),
  // What `dispatch(thunk).unwrap()` resolves/rejects with.
  createUnwrap: async () => ({ id: 'new-1' }),
  deleteUnwrap: async () => undefined,
};

// react-redux: useSelector runs the selector against our fake state; useDispatch
// returns a spy whose return value carries an `.unwrap()` so the component's
// `dispatch(thunk).unwrap()` chain works.
vi.mock('react-redux', () => ({
  useSelector: (sel) => sel(H.reduxState),
  useDispatch: () => H.dispatchMock,
}));

// react-router-dom: only useNavigate is used.
vi.mock('react-router-dom', () => ({
  useNavigate: () => H.navigateMock,
}));

// sonner toast — assert success/error notifications.
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

// Stub the model picker (it has its own redux/select machinery not under test here).
vi.mock('@/components/canvas/ModelSelector', () => ({
  default: () => <div data-testid="model-selector" />,
}));

// Mock the slice action creators so dispatched actions are identifiable without
// pulling the real async thunk + apiClient machinery.
vi.mock('@/redux/slices/canvasSlice', () => ({
  fetchProjects: vi.fn(() => ({ type: 'canvas/fetchProjects' })),
  createProject: vi.fn((p) => ({ type: 'canvas/createProject', payload: p })),
  deleteProject: vi.fn((id) => ({ type: 'canvas/deleteProject', payload: id })),
}));

import { toast } from 'sonner';
import { fetchProjects, createProject, deleteProject } from '@/redux/slices/canvasSlice';

// Build a dispatch spy where the resolved action object exposes `.unwrap()`.
// We dispatch by `action.type` to decide which unwrap impl to use.
function makeDispatch() {
  return vi.fn((action) => {
    if (action?.type === 'canvas/createProject') {
      return { unwrap: () => H.createUnwrap() };
    }
    if (action?.type === 'canvas/deleteProject') {
      return { unwrap: () => H.deleteUnwrap() };
    }
    // fetchProjects (and anything else) — plain dispatch, no unwrap needed.
    return action;
  });
}

beforeEach(() => {
  H.reduxState = { canvas: { projects: [], projectsLoading: false } };
  H.dispatchMock = makeDispatch();
  H.navigateMock = vi.fn();
  H.createUnwrap = async () => ({ id: 'new-1' });
  H.deleteUnwrap = async () => undefined;
  vi.clearAllMocks();
});

describe('CanvasProjects', () => {
  it('fetches projects on mount and renders the app header + hero', () => {
    render(<CanvasProjects />);

    expect(fetchProjects).toHaveBeenCalledTimes(1);
    expect(H.dispatchMock).toHaveBeenCalledWith({ type: 'canvas/fetchProjects' });
    expect(screen.getByText('Aziron Canvas')).toBeInTheDocument();
    expect(screen.getByText('Describe the dashboard you want')).toBeInTheDocument();
    expect(screen.getByTestId('model-selector')).toBeInTheDocument();
  });

  it('renders the empty state when there are no projects', () => {
    render(<CanvasProjects />);
    expect(screen.getByText('No dashboards yet')).toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('renders skeleton placeholders while loading', () => {
    H.reduxState = { canvas: { projects: [], projectsLoading: true } };
    const { container } = render(<CanvasProjects />);
    expect(screen.queryByText('No dashboards yet')).not.toBeInTheDocument();
    const skeletons = container.querySelectorAll('.h-40.rounded-2xl');
    expect(skeletons.length).toBe(3);
  });

  it('renders project cards with name, prompt, status badge and count badge', () => {
    H.reduxState = {
      canvas: {
        projects: [
          { id: 'a', name: 'Sales', prompt: 'revenue', status: 'ready' },
          { id: 'b', name: '', prompt: 'tickets', status: 'generating' },
        ],
        projectsLoading: false,
      },
    };
    render(<CanvasProjects />);

    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Sales')).toBeInTheDocument();
    expect(screen.getByText('Untitled dashboard')).toBeInTheDocument();
    expect(screen.getByText('revenue')).toBeInTheDocument();
    expect(screen.getByText('ready')).toBeInTheDocument();
    expect(screen.getByText('generating')).toBeInTheDocument();
  });

  it('falls back to draft tone styling for an unknown status', () => {
    H.reduxState = {
      canvas: {
        projects: [{ id: 'a', name: 'X', prompt: 'p', status: 'weird-status' }],
        projectsLoading: false,
      },
    };
    render(<CanvasProjects />);
    const badge = screen.getByText('weird-status');
    expect(badge.className).toContain('bg-slate-100');
  });

  it('navigates to the project route when a card is opened', () => {
    H.reduxState = {
      canvas: {
        projects: [{ id: 'proj-9', name: 'Open me', prompt: 'p', status: 'ready' }],
        projectsLoading: false,
      },
    };
    render(<CanvasProjects />);

    fireEvent.click(screen.getByText('Open me'));
    expect(H.navigateMock).toHaveBeenCalledWith('/canvas/proj-9');
  });

  it('typing then clicking Generate dispatches createProject and navigates on success', async () => {
    const user = userEvent.setup();
    H.createUnwrap = async () => ({ id: 'created-42' });
    render(<CanvasProjects />);

    const textarea = screen.getByPlaceholderText(/A sales dashboard with monthly revenue/i);
    await user.type(textarea, 'Build me a KPI board');

    const generateBtn = screen.getByRole('button', { name: /Generate dashboard/i });
    expect(generateBtn).not.toBeDisabled();
    await user.click(generateBtn);

    await waitFor(() => {
      expect(createProject).toHaveBeenCalledWith('Build me a KPI board');
      expect(H.navigateMock).toHaveBeenCalledWith('/canvas/created-42');
    });
  });

  it('shows a string error toast when create fails with a string', async () => {
    const user = userEvent.setup();
    H.createUnwrap = async () => {
      throw 'server is down';
    };
    render(<CanvasProjects />);

    await user.type(screen.getByPlaceholderText(/A sales dashboard/i), 'do it');
    await user.click(screen.getByRole('button', { name: /Generate dashboard/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('server is down');
    });
    expect(H.navigateMock).not.toHaveBeenCalled();
  });

  it('shows a generic error toast when create fails with a non-string error', async () => {
    const user = userEvent.setup();
    H.createUnwrap = async () => {
      throw new Error('boom');
    };
    render(<CanvasProjects />);

    await user.type(screen.getByPlaceholderText(/A sales dashboard/i), 'do it');
    await user.click(screen.getByRole('button', { name: /Generate dashboard/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to create dashboard');
    });
  });

  it('does not submit when the prompt is only whitespace (Generate stays disabled)', async () => {
    const user = userEvent.setup();
    render(<CanvasProjects />);

    const textarea = screen.getByPlaceholderText(/A sales dashboard/i);
    await user.type(textarea, '   ');

    const generateBtn = screen.getByRole('button', { name: /Generate dashboard/i });
    expect(generateBtn).toBeDisabled();
    await user.click(generateBtn);
    expect(createProject).not.toHaveBeenCalled();
  });

  it('clicking a starter example fills the prompt and enables Generate', async () => {
    const user = userEvent.setup();
    render(<CanvasProjects />);

    await user.click(screen.getByRole('button', { name: 'Sales overview' }));

    const textarea = screen.getByPlaceholderText(/A sales dashboard/i);
    await waitFor(() => {
      expect(textarea.value).toContain('A sales dashboard with monthly revenue');
    });
    expect(screen.getByRole('button', { name: /Generate dashboard/i })).not.toBeDisabled();
  });

  it('submits via Cmd/Ctrl + Enter keyboard shortcut', async () => {
    const user = userEvent.setup();
    H.createUnwrap = async () => ({ id: 'kbd-1' });
    render(<CanvasProjects />);

    const textarea = screen.getByPlaceholderText(/A sales dashboard/i);
    await user.type(textarea, 'keyboard build');
    fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });

    await waitFor(() => {
      expect(createProject).toHaveBeenCalledWith('keyboard build');
      expect(H.navigateMock).toHaveBeenCalledWith('/canvas/kbd-1');
    });
  });

  it('Enter without a modifier does not submit', async () => {
    const user = userEvent.setup();
    render(<CanvasProjects />);

    const textarea = screen.getByPlaceholderText(/A sales dashboard/i);
    await user.type(textarea, 'no submit');
    fireEvent.keyDown(textarea, { key: 'Enter' });

    expect(createProject).not.toHaveBeenCalled();
  });

  it('opens the confirm dialog from a card delete button and deletes on confirm', async () => {
    const user = userEvent.setup();
    H.reduxState = {
      canvas: {
        projects: [{ id: 'del-7', name: 'Trash me', prompt: 'p', status: 'ready' }],
        projectsLoading: false,
      },
    };
    H.deleteUnwrap = async () => undefined;
    render(<CanvasProjects />);

    await user.click(screen.getByRole('button', { name: 'Delete dashboard' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Trash me/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(deleteProject).toHaveBeenCalledWith('del-7');
      expect(toast.success).toHaveBeenCalledWith('Dashboard deleted');
    });
  });

  it('shows a string error toast when delete fails with a string', async () => {
    const user = userEvent.setup();
    H.reduxState = {
      canvas: {
        projects: [{ id: 'del-err', name: 'Bad', prompt: 'p', status: 'ready' }],
        projectsLoading: false,
      },
    };
    H.deleteUnwrap = async () => {
      throw 'cannot delete';
    };
    render(<CanvasProjects />);

    await user.click(screen.getByRole('button', { name: 'Delete dashboard' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('cannot delete');
    });
  });

  it('shows a generic error toast when delete fails with a non-string error', async () => {
    const user = userEvent.setup();
    H.reduxState = {
      canvas: {
        projects: [{ id: 'del-err2', name: 'Bad2', prompt: 'p', status: 'ready' }],
        projectsLoading: false,
      },
    };
    H.deleteUnwrap = async () => {
      throw new Error('explode');
    };
    render(<CanvasProjects />);

    await user.click(screen.getByRole('button', { name: 'Delete dashboard' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to delete dashboard');
    });
  });

  it('does not open a dialog and never deletes when there is no delete target', () => {
    render(<CanvasProjects />);
    expect(deleteProject).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closing the confirm dialog (onClose false) clears the delete target', async () => {
    const user = userEvent.setup();
    H.reduxState = {
      canvas: {
        projects: [{ id: 'c1', name: 'Cancelable', prompt: 'p', status: 'ready' }],
        projectsLoading: false,
      },
    };
    render(<CanvasProjects />);

    await user.click(screen.getByRole('button', { name: 'Delete dashboard' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(deleteProject).not.toHaveBeenCalled();
  });
});
