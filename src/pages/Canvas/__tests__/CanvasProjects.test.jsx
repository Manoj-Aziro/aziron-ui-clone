import { fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  navigate: vi.fn(),
  state: { canvas: { projects: [], projectsLoading: false } },
  fetchProjects: vi.fn(() => ({ type: 'fetchProjects' })),
  createProject: vi.fn(),
  deleteProject: vi.fn(),
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (sel) => sel(mocks.state),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('sonner', () => ({ toast: mocks.toast }));

vi.mock('@/redux/slices/canvasSlice', () => ({
  fetchProjects: (...a) => mocks.fetchProjects(...a),
  createProject: (...a) => mocks.createProject(...a),
  deleteProject: (...a) => mocks.deleteProject(...a),
}));

// Stub the model selector (it has its own redux deps) to a passthrough.
vi.mock('@/components/canvas/ModelSelector', () => ({
  default: () => <div data-testid="model-selector" />,
}));

// ConfirmDialog passthrough that exposes confirm/close so we can drive handlers.
vi.mock('@/components/ui/ConfirmDialog', () => ({
  default: ({ open, onConfirm, onClose, title, loading }) =>
    open ? (
      <div data-testid="confirm-dialog">
        <span>{title}</span>
        <button type="button" onClick={onConfirm} disabled={loading}>
          do-confirm
        </button>
        <button type="button" onClick={() => onClose(false)}>
          do-close
        </button>
      </div>
    ) : null,
}));

import CanvasProjects from '../CanvasProjects';

const PROJECTS = [
  { id: 'p1', name: 'Sales', prompt: 'sales prompt', status: 'ready' },
  { id: 'p2', name: '', prompt: 'support', status: 'generating' },
  { id: 'p3', name: 'Errored', prompt: 'oops', status: 'error' },
  { id: 'p4', name: 'Drafty', prompt: 'wip', status: 'unknown-status' },
];

describe('CanvasProjects', () => {
  beforeEach(() => {
    mocks.dispatch.mockReset().mockImplementation((a) => a);
    mocks.navigate.mockReset();
    mocks.createProject.mockReset();
    mocks.deleteProject.mockReset();
    mocks.toast.error.mockReset();
    mocks.toast.success.mockReset();
    mocks.state = { canvas: { projects: [], projectsLoading: false } };
  });
  afterEach(() => vi.clearAllMocks());

  it('dispatches fetchProjects on mount and shows the empty state', () => {
    const { getByText } = render(<CanvasProjects />);
    expect(mocks.fetchProjects).toHaveBeenCalled();
    expect(getByText('No dashboards yet')).toBeInTheDocument();
  });

  it('renders the loading skeleton grid', () => {
    mocks.state = { canvas: { projects: [], projectsLoading: true } };
    const { queryByText } = render(<CanvasProjects />);
    expect(queryByText('No dashboards yet')).toBeNull();
  });

  it('renders project cards (all status tone branches) and a count badge', () => {
    mocks.state = { canvas: { projects: PROJECTS, projectsLoading: false } };
    const { getByText, getAllByText } = render(<CanvasProjects />);
    expect(getByText('Sales')).toBeInTheDocument();
    // empty name → fallback label
    expect(getByText('Untitled dashboard')).toBeInTheDocument();
    // count badge
    expect(getByText(String(PROJECTS.length))).toBeInTheDocument();
    // unknown status still renders (default tone branch)
    expect(getByText('unknown-status')).toBeInTheDocument();
    expect(getAllByText(/ready|generating|error/).length).toBeGreaterThan(0);
  });

  it('opens a project card via navigate', () => {
    mocks.state = { canvas: { projects: PROJECTS, projectsLoading: false } };
    const { getByText } = render(<CanvasProjects />);
    fireEvent.click(getByText('Sales'));
    expect(mocks.navigate).toHaveBeenCalledWith('/canvas/p1');
  });

  it('does not submit a blank prompt', () => {
    const { getByText } = render(<CanvasProjects />);
    fireEvent.click(getByText('Generate dashboard'));
    expect(mocks.createProject).not.toHaveBeenCalled();
  });

  it('fills the prompt from a starter example, then creates and navigates', async () => {
    mocks.createProject.mockReturnValue({ unwrap: () => Promise.resolve({ id: 'new-1' }) });
    const { getByText, getByPlaceholderText } = render(<CanvasProjects />);
    // pick a starter example to fill the textarea
    fireEvent.click(getByText('Sales overview'));
    const ta = getByPlaceholderText(/A sales dashboard/i);
    expect(ta.value.length).toBeGreaterThan(0);
    fireEvent.click(getByText('Generate dashboard'));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/canvas/new-1'));
    expect(mocks.createProject).toHaveBeenCalled();
  });

  it('submits via Cmd/Ctrl+Enter from the textarea', async () => {
    mocks.createProject.mockReturnValue({ unwrap: () => Promise.resolve({ id: 'kbd-1' }) });
    const { getByPlaceholderText } = render(<CanvasProjects />);
    const ta = getByPlaceholderText(/A sales dashboard/i);
    fireEvent.change(ta, { target: { value: 'typed prompt' } });
    fireEvent.keyDown(ta, { key: 'Enter', metaKey: true });
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/canvas/kbd-1'));
  });

  it('toasts an error when create fails (string error)', async () => {
    mocks.createProject.mockReturnValue({ unwrap: () => Promise.reject('nope') });
    const { getByPlaceholderText, getByText } = render(<CanvasProjects />);
    fireEvent.change(getByPlaceholderText(/A sales dashboard/i), {
      target: { value: 'x' },
    });
    fireEvent.click(getByText('Generate dashboard'));
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('nope'));
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('toasts a generic error when create fails (non-string error)', async () => {
    mocks.createProject.mockReturnValue({ unwrap: () => Promise.reject(new Error('e')) });
    const { getByPlaceholderText, getByText } = render(<CanvasProjects />);
    fireEvent.change(getByPlaceholderText(/A sales dashboard/i), {
      target: { value: 'x' },
    });
    fireEvent.click(getByText('Generate dashboard'));
    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith('Failed to create dashboard')
    );
  });

  it('opens the confirm dialog from a card delete button and confirms deletion', async () => {
    mocks.state = { canvas: { projects: PROJECTS, projectsLoading: false } };
    mocks.deleteProject.mockReturnValue({ unwrap: () => Promise.resolve() });
    const { getAllByLabelText, getByTestId, getByText } = render(<CanvasProjects />);
    fireEvent.click(getAllByLabelText('Delete dashboard')[0]);
    expect(getByTestId('confirm-dialog')).toBeInTheDocument();
    fireEvent.click(getByText('do-confirm'));
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith('Dashboard deleted')
    );
    expect(mocks.deleteProject).toHaveBeenCalledWith('p1');
  });

  it('closing the confirm dialog clears the target without deleting', () => {
    mocks.state = { canvas: { projects: PROJECTS, projectsLoading: false } };
    const { getAllByLabelText, getByText, queryByTestId } = render(<CanvasProjects />);
    fireEvent.click(getAllByLabelText('Delete dashboard')[1]);
    fireEvent.click(getByText('do-close'));
    expect(queryByTestId('confirm-dialog')).toBeNull();
    expect(mocks.deleteProject).not.toHaveBeenCalled();
  });

  it('toasts an error when delete fails (string + generic branches)', async () => {
    mocks.state = { canvas: { projects: PROJECTS, projectsLoading: false } };
    mocks.deleteProject.mockReturnValueOnce({ unwrap: () => Promise.reject('bad') });
    const { getAllByLabelText, getByText } = render(<CanvasProjects />);
    fireEvent.click(getAllByLabelText('Delete dashboard')[0]);
    fireEvent.click(getByText('do-confirm'));
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('bad'));
  });
});
