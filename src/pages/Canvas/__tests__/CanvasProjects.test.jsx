import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const pickedSource = {
  kind: 'sql',
  connRef: 'conn-1',
  provider: 'postgres',
  name: 'warehouse',
  driver: 'postgres',
};

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  navigate: vi.fn(),
  state: {
    canvas: { projects: [], projectsLoading: false, accessible: [], accessibleLoading: false },
  },
  fetchProjects: vi.fn(() => ({ type: 'fetchProjects' })),
  fetchAccessible: vi.fn(() => ({ type: 'fetchAccessible' })),
  createProject: vi.fn(),
  deleteProject: vi.fn(),
  canvasApi: {
    listConnectors: vi.fn(),
    addSource: vi.fn(),
  },
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('sonner', () => ({ toast: mocks.toast }));

vi.mock('@/services/canvasApiService', () => ({
  canvasApi: mocks.canvasApi,
}));

vi.mock('@/redux/slices/canvasSlice', () => ({
  fetchProjects: (...args) => mocks.fetchProjects(...args),
  fetchAccessible: (...args) => mocks.fetchAccessible(...args),
  createProject: (...args) => mocks.createProject(...args),
  deleteProject: (...args) => mocks.deleteProject(...args),
}));

vi.mock('@/components/canvas/ModelSelector', () => ({
  default: () => <div data-testid="model-selector">Model picker</div>,
}));

vi.mock('@/components/studio/SourceCatalogSheet', () => ({
  default: ({ open, onSave }) =>
    open ? (
      <div data-testid="source-sheet">
        <button type="button" onClick={() => onSave(pickedSource)}>
          Pick warehouse
        </button>
      </div>
    ) : null,
}));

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
import { canvasImageAttachmentsStorageKey } from '@/constants/canvas-constants';

const PROJECTS = [
  {
    id: 'p1',
    name: 'Sales',
    prompt: 'sales prompt',
    status: 'ready',
    host_status: 'live',
    published_slug: 'sales-live',
    updated_at: '2026-06-01T00:00:00Z',
  },
  {
    id: 'p2',
    name: '',
    prompt: 'support',
    status: 'generating',
    active_session_id: 'session-1',
  },
  { id: 'p3', name: 'Errored', prompt: 'oops', status: 'error' },
  { id: 'p4', name: 'Drafty', prompt: 'wip', status: 'unknown-status' },
];

const ACCESSIBLE = [
  { id: 's1', name: 'Shared Ops', prompt: 'shared', status: 'ready', published_slug: 'shared-ops' },
];

describe('CanvasProjects', () => {
  beforeEach(() => {
    mocks.dispatch.mockReset().mockImplementation((action) => action);
    mocks.navigate.mockReset();
    mocks.fetchProjects.mockClear();
    mocks.fetchAccessible.mockClear();
    mocks.createProject.mockReset();
    mocks.deleteProject.mockReset();
    mocks.canvasApi.listConnectors.mockReset().mockResolvedValue({
      data: [{ name: 'PostgreSQL', sub: 'SQL database', kind: 'sql', state: 'ready' }],
    });
    mocks.canvasApi.addSource.mockReset().mockResolvedValue({ data: [] });
    mocks.toast.error.mockReset();
    mocks.toast.success.mockReset();
    mocks.toast.warning.mockReset();
    sessionStorage.clear();
    mocks.state = {
      canvas: { projects: [], projectsLoading: false, accessible: [], accessibleLoading: false },
    };
  });

  afterEach(() => vi.clearAllMocks());

  it('loads projects, shared apps, connector catalog, and renders the creation hub', async () => {
    const { container, getByRole, getByTestId, getByText } = render(<CanvasProjects />);

    expect(mocks.fetchProjects).toHaveBeenCalled();
    expect(mocks.fetchAccessible).toHaveBeenCalled();
    expect(getByRole('heading', { name: 'What should we build?' })).toBeInTheDocument();
    expect(getByRole('button', { name: 'Start building' })).toBeInTheDocument();
    expect(getByRole('button', { name: 'Attach image' })).toBeInTheDocument();
    expect(container.querySelector('input[type="file"]')).toHaveAttribute('accept', 'image/*');
    expect(getByTestId('model-selector')).toBeInTheDocument();
    expect(getByText('Executive scorecard')).toBeInTheDocument();
    expect(getByText('Incident command center')).toBeInTheDocument();
    expect(getByText('No apps yet')).toBeInTheDocument();
    await waitFor(() => expect(mocks.canvasApi.listConnectors).toHaveBeenCalled());
  });

  it('renders the loading skeleton grid without the empty workspace message', () => {
    mocks.state = {
      canvas: { projects: [], projectsLoading: true, accessible: [], accessibleLoading: false },
    };
    const { queryByText } = render(<CanvasProjects />);
    expect(queryByText('No apps yet')).toBeNull();
  });

  it('renders owned and shared app cards with status fallbacks', () => {
    mocks.state = {
      canvas: {
        projects: PROJECTS,
        projectsLoading: false,
        accessible: ACCESSIBLE,
        accessibleLoading: false,
      },
    };

    const { getByTestId, getAllByText } = render(<CanvasProjects />);

    const ownedGrid = getByTestId('canvas-owned-grid');
    expect(within(ownedGrid).getByText('Sales')).toBeInTheDocument();
    expect(within(ownedGrid).getByText('Untitled app')).toBeInTheDocument();
    expect(within(ownedGrid).getByText('Drafty')).toBeInTheDocument();
    expect(getByTestId('canvas-shared-grid')).toHaveTextContent('Shared Ops');
    expect(getAllByText('Needs attention').length).toBeGreaterThan(0);
    expect(getAllByText(String(PROJECTS.length)).length).toBeGreaterThan(0);
  });

  it('opens owned and shared apps through their expected routes', () => {
    mocks.state = {
      canvas: {
        projects: PROJECTS,
        projectsLoading: false,
        accessible: ACCESSIBLE,
        accessibleLoading: false,
      },
    };

    const { getByTestId } = render(<CanvasProjects />);

    fireEvent.click(within(getByTestId('canvas-owned-grid')).getByText('Sales'));
    expect(mocks.navigate).toHaveBeenCalledWith('/canvas/p1');

    fireEvent.click(within(getByTestId('canvas-shared-grid')).getByText('Shared Ops'));
    expect(mocks.navigate).toHaveBeenCalledWith('/canvas/p/shared-ops');
  });

  it('filters and sorts the app workspace client-side', () => {
    mocks.state = {
      canvas: {
        projects: PROJECTS,
        projectsLoading: false,
        accessible: ACCESSIBLE,
        accessibleLoading: false,
      },
    };

    const { getByLabelText, getByPlaceholderText, getByTestId, queryByTestId } = render(
      <CanvasProjects />
    );

    fireEvent.change(getByPlaceholderText('Search apps'), { target: { value: 'support' } });
    expect(within(getByTestId('canvas-owned-grid')).getByText('Untitled app')).toBeInTheDocument();
    expect(queryByTestId('canvas-shared-grid')).toBeNull();

    fireEvent.change(getByPlaceholderText('Search apps'), { target: { value: '' } });
    fireEvent.click(getByLabelText('Filter by Needs attention'));
    expect(within(getByTestId('canvas-owned-grid')).getByText('Errored')).toBeInTheDocument();

    fireEvent.change(getByLabelText('Sort apps'), { target: { value: 'name' } });
    expect(getByLabelText('Sort apps')).toHaveValue('name');
  });

  it('fills the prompt from a starter idea, then creates and navigates with the prompt query', async () => {
    mocks.createProject.mockReturnValue({ unwrap: () => Promise.resolve({ id: 'new-1' }) });
    const { getByPlaceholderText, getByRole, getByText } = render(<CanvasProjects />);

    fireEvent.click(getByText('Revenue dashboard'));
    const textarea = getByPlaceholderText(/A dashboard of revenue by region/i);
    expect(textarea.value).toMatch(/four KPI stats/i);

    fireEvent.click(getByRole('button', { name: 'Start building' }));

    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith(
        expect.stringMatching(/^\/canvas\/new-1\?prompt=/)
      )
    );
    expect(mocks.createProject).toHaveBeenCalledWith('');
  });

  it('blank prompt still creates a draft and navigates without a prompt query', async () => {
    mocks.createProject.mockReturnValue({ unwrap: () => Promise.resolve({ id: 'blank-1' }) });
    const { getByPlaceholderText, getByRole } = render(<CanvasProjects />);

    fireEvent.change(getByPlaceholderText(/A dashboard of revenue by region/i), {
      target: { value: '   ' },
    });
    fireEvent.click(getByRole('button', { name: 'Start building' }));

    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/canvas/blank-1'));
  });

  it('stores image content for Studio before navigation', async () => {
    mocks.createProject.mockReturnValue({ unwrap: () => Promise.resolve({ id: 'image-1' }) });
    const { getByLabelText, getByPlaceholderText, getByRole, getByText } = render(
      <CanvasProjects />
    );

    fireEvent.change(getByPlaceholderText(/A dashboard of revenue by region/i), {
      target: { value: 'Build this screen' },
    });
    const imageFile = new File(['mock'], 'mockup.png', { type: 'image/png' });
    Object.defineProperty(imageFile, 'arrayBuffer', {
      value: () => Promise.resolve(Uint8Array.from([109, 111, 99, 107]).buffer),
    });
    fireEvent.change(getByLabelText('Attach images'), {
      target: { files: [imageFile] },
    });

    expect(getByText('mockup.png')).toBeInTheDocument();

    fireEvent.click(getByRole('button', { name: 'Start building' }));

    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith(
        expect.stringMatching(/^\/canvas\/image-1\?prompt=.*imageToken=/)
      )
    );
    const destination = decodeURIComponent(mocks.navigate.mock.calls[0][0]);
    const url = new URL(destination, 'http://localhost');
    expect(url.searchParams.get('prompt')).toBe('Build this screen');

    const imageToken = url.searchParams.get('imageToken');
    expect(imageToken).toBeTruthy();
    const stored = JSON.parse(sessionStorage.getItem(canvasImageAttachmentsStorageKey(imageToken)));
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      name: 'mockup.png',
      size: 4,
      type: 'image/png',
    });
    expect(stored[0].dataUrl).toMatch(/^data:image\/png;base64,/);
  });

  it('submits via Cmd/Ctrl+Enter from the textarea', async () => {
    mocks.createProject.mockReturnValue({ unwrap: () => Promise.resolve({ id: 'kbd-1' }) });
    const { getByPlaceholderText } = render(<CanvasProjects />);

    const textarea = getByPlaceholderText(/A dashboard of revenue by region/i);
    fireEvent.change(textarea, { target: { value: 'typed prompt' } });
    fireEvent.keyDown(textarea, { key: 'Enter', metaKey: true });

    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith('/canvas/kbd-1?prompt=typed%20prompt')
    );
  });

  it('attaches selected sources before entering the studio', async () => {
    mocks.createProject.mockReturnValue({ unwrap: () => Promise.resolve({ id: 'source-1' }) });
    const { getAllByText, getByRole, getByText } = render(<CanvasProjects />);

    fireEvent.click(getByRole('button', { name: 'Add data source' }));
    fireEvent.click(getByText('Pick warehouse'));
    expect(getAllByText('warehouse').length).toBeGreaterThan(0);

    fireEvent.click(getByRole('button', { name: 'Start building' }));

    await waitFor(() =>
      expect(mocks.canvasApi.addSource).toHaveBeenCalledWith('source-1', pickedSource)
    );
    expect(mocks.navigate).toHaveBeenCalledWith('/canvas/source-1');
  });

  it('toasts an error when create fails', async () => {
    mocks.createProject.mockReturnValue({ unwrap: () => Promise.reject('nope') });
    const { getByRole } = render(<CanvasProjects />);

    fireEvent.click(getByRole('button', { name: 'Start building' }));

    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('nope'));
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('opens the confirm dialog from a card delete button and confirms deletion', async () => {
    mocks.state = {
      canvas: {
        projects: PROJECTS,
        projectsLoading: false,
        accessible: [],
        accessibleLoading: false,
      },
    };
    mocks.deleteProject.mockReturnValue({ unwrap: () => Promise.resolve() });
    const { getAllByLabelText, getByTestId, getByText } = render(<CanvasProjects />);

    fireEvent.click(getAllByLabelText('Delete app')[0]);
    expect(getByTestId('confirm-dialog')).toBeInTheDocument();
    fireEvent.click(getByText('do-confirm'));

    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith('App deleted'));
    expect(mocks.deleteProject).toHaveBeenCalledWith('p1');
  });

  it('closing the confirm dialog clears the target without deleting', () => {
    mocks.state = {
      canvas: {
        projects: PROJECTS,
        projectsLoading: false,
        accessible: [],
        accessibleLoading: false,
      },
    };
    const { getAllByLabelText, getByText, queryByTestId } = render(<CanvasProjects />);

    fireEvent.click(getAllByLabelText('Delete app')[1]);
    fireEvent.click(getByText('do-close'));

    expect(queryByTestId('confirm-dialog')).toBeNull();
    expect(mocks.deleteProject).not.toHaveBeenCalled();
  });

  it('toasts an error when delete fails', async () => {
    mocks.state = {
      canvas: {
        projects: PROJECTS,
        projectsLoading: false,
        accessible: [],
        accessibleLoading: false,
      },
    };
    mocks.deleteProject.mockReturnValueOnce({ unwrap: () => Promise.reject('bad') });
    const { getAllByLabelText, getByText } = render(<CanvasProjects />);

    fireEvent.click(getAllByLabelText('Delete app')[0]);
    fireEvent.click(getByText('do-confirm'));

    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('bad'));
  });
});
