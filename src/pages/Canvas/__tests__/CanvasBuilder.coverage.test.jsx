import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

import { GENERATION_STATUS, HOST_STATUS } from '@/constants/canvas-constants';

// ── Router mocks ──────────────────────────────────────────────────────────
const mockNavigate = vi.fn();
let mockParams = { projectId: 'proj-1' };
vi.mock('react-router-dom', () => ({
  useParams: () => mockParams,
  useNavigate: () => mockNavigate,
}));

// ── redux mocks ───────────────────────────────────────────────────────────
const mockDispatch = vi.fn();
let mockState = {};
vi.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: (sel) => sel({ canvas: mockState }),
}));

// ── slice thunk/action mocks (identifiable objects so we can assert calls) ──
vi.mock('@/redux/slices/canvasSlice', () => {
  const make = (type) => {
    const fn = vi.fn((arg) => ({ __thunk: type, arg }));
    fn._type = type;
    return fn;
  };
  return {
    fetchProject: make('fetchProject'),
    fetchMessages: make('fetchMessages'),
    fetchFiles: make('fetchFiles'),
    sendMessage: make('sendMessage'),
    appendUserMessage: make('appendUserMessage'),
    setPreviewMode: make('setPreviewMode'),
    setDeviceSize: make('setDeviceSize'),
    selectFile: make('selectFile'),
    fetchFileContent: make('fetchFileContent'),
    hostProject: make('hostProject'),
    pollHost: make('pollHost'),
    publishProject: make('publishProject'),
    clearCurrentProject: make('clearCurrentProject'),
  };
});

// ── canvasPreviewUrl (async, requires JWT) ────────────────────────────────
const mockCanvasPreviewUrl = vi.fn();
vi.mock('@/services/canvasApiService', () => ({
  canvasPreviewUrl: (...a) => mockCanvasPreviewUrl(...a),
}));

// ── toast ─────────────────────────────────────────────────────────────────
const toastInfo = vi.fn();
const toastError = vi.fn();
const toastSuccess = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    info: (...a) => toastInfo(...a),
    error: (...a) => toastError(...a),
    success: (...a) => toastSuccess(...a),
  },
}));

// ── icons ─────────────────────────────────────────────────────────────────
vi.mock('lucide-react', () => ({
  ArrowLeft: (props) => <span data-testid="icon-arrow-left" {...props} />,
}));

// ── ui button (render as a real button) ───────────────────────────────────
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...rest }) => <button {...rest}>{children}</button>,
}));

// ── heavy children: capture props ─────────────────────────────────────────
let lastChatProps;
let lastPreviewProps;
vi.mock('@/components/canvas/ChatPanel', () => ({
  default: (props) => {
    lastChatProps = props;
    return (
      <div data-testid="chat-panel">
        <button type="button" data-testid="chat-send" onClick={() => props.onSend('hi there')}>
          send
        </button>
      </div>
    );
  },
}));
vi.mock('@/components/canvas/PreviewPane', () => ({
  default: (props) => {
    lastPreviewProps = props;
    return (
      <div data-testid="preview-pane" data-host={props.hostStatus} data-ide={props.ideUrl || ''}>
        <span data-testid="preview-url">{props.previewUrl || 'none'}</span>
        <span data-testid="preview-spec">{props.spec ? 'has-spec' : 'no-spec'}</span>
        <button
          type="button"
          data-testid="pp-preview-mode"
          onClick={() => props.onPreviewMode('code')}
        >
          mode
        </button>
        <button type="button" data-testid="pp-device" onClick={() => props.onDeviceSize('mobile')}>
          device
        </button>
        <button type="button" data-testid="pp-host" onClick={() => props.onHost()}>
          host
        </button>
        <button type="button" data-testid="pp-publish" onClick={() => props.onPublish()}>
          publish
        </button>
        <button
          type="button"
          data-testid="pp-select"
          onClick={() => props.onSelectFile('src/a.js')}
        >
          select
        </button>
      </div>
    );
  },
}));

import CanvasBuilder from '../CanvasBuilder';
import * as slice from '@/redux/slices/canvasSlice';

function baseState(overrides = {}) {
  return {
    currentProject: null,
    messages: [],
    files: [],
    generationStatus: GENERATION_STATUS.IDLE,
    sending: false,
    previewMode: 'preview',
    deviceSize: 'desktop',
    hosting: false,
    publishing: false,
    selectedFilePath: '',
    selectedFileContent: '',
    filesError: null,
    publishedUrl: '',
    ...overrides,
  };
}

function dispatchedTypes() {
  return mockDispatch.mock.calls
    .map((c) => c[0])
    .filter((a) => a && a.__thunk)
    .map((a) => a.__thunk);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  mockParams = { projectId: 'proj-1' };
  mockState = baseState();
  mockCanvasPreviewUrl.mockResolvedValue('https://preview.example/app');
  lastChatProps = undefined;
  lastPreviewProps = undefined;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('CanvasBuilder', () => {
  it('renders the header, chat panel and preview pane; loads project data on mount', async () => {
    render(<CanvasBuilder />);

    expect(screen.getByTestId('chat-panel')).toBeInTheDocument();
    expect(screen.getByTestId('preview-pane')).toBeInTheDocument();
    expect(screen.getByText('Loading…')).toBeInTheDocument();

    const types = dispatchedTypes();
    expect(types).toContain('fetchProject');
    expect(types).toContain('fetchMessages');
    expect(types).toContain('fetchFiles');

    await waitFor(() => expect(mockCanvasPreviewUrl).toHaveBeenCalled());
  });

  it('shows the project name when a project is present', () => {
    mockState = baseState({ currentProject: { name: 'My Dashboard' } });
    render(<CanvasBuilder />);
    expect(screen.getByText('My Dashboard')).toBeInTheDocument();
  });

  it('navigates back to /canvas when the Dashboards button is clicked', () => {
    render(<CanvasBuilder />);
    fireEvent.click(screen.getByText('Dashboards'));
    expect(mockNavigate).toHaveBeenCalledWith('/canvas');
  });

  it('does not dispatch loaders when there is no projectId, but still cleans up', () => {
    mockParams = { projectId: undefined };
    const { unmount } = render(<CanvasBuilder />);
    expect(dispatchedTypes()).not.toContain('fetchProject');
    unmount();
    expect(dispatchedTypes()).toContain('clearCurrentProject');
  });

  it('handleSend appends the user message then dispatches sendMessage', () => {
    render(<CanvasBuilder />);
    fireEvent.click(screen.getByTestId('chat-send'));
    expect(slice.appendUserMessage).toHaveBeenCalledWith('hi there');
    expect(slice.sendMessage).toHaveBeenCalledWith({ id: 'proj-1', prompt: 'hi there' });
  });

  it('forwards setPreviewMode / setDeviceSize / selectFile + fetchFileContent', () => {
    render(<CanvasBuilder />);
    fireEvent.click(screen.getByTestId('pp-preview-mode'));
    fireEvent.click(screen.getByTestId('pp-device'));
    fireEvent.click(screen.getByTestId('pp-select'));
    expect(slice.setPreviewMode).toHaveBeenCalledWith('code');
    expect(slice.setDeviceSize).toHaveBeenCalledWith('mobile');
    expect(slice.selectFile).toHaveBeenCalledWith('src/a.js');
    expect(slice.fetchFileContent).toHaveBeenCalledWith({ id: 'proj-1', path: 'src/a.js' });
  });

  it('handleHost: success path shows info toast', async () => {
    mockDispatch.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    render(<CanvasBuilder />);
    fireEvent.click(screen.getByTestId('pp-host'));
    await waitFor(() => expect(toastInfo).toHaveBeenCalled());
    expect(slice.hostProject).toHaveBeenCalledWith('proj-1');
  });

  it('handleHost: rejection with string error surfaces that string', async () => {
    mockDispatch.mockReturnValue({ unwrap: () => Promise.reject('boom-host') });
    render(<CanvasBuilder />);
    fireEvent.click(screen.getByTestId('pp-host'));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('boom-host'));
  });

  it('handleHost: rejection with non-string error uses fallback message', async () => {
    mockDispatch.mockReturnValue({ unwrap: () => Promise.reject(new Error('x')) });
    render(<CanvasBuilder />);
    fireEvent.click(screen.getByTestId('pp-host'));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Failed to host dashboard'));
  });

  it('handlePublish: success with published_url shows the url in the toast', async () => {
    mockDispatch.mockReturnValue({
      unwrap: () => Promise.resolve({ published_url: 'https://pub.example/x' }),
    });
    render(<CanvasBuilder />);
    fireEvent.click(screen.getByTestId('pp-publish'));
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith('Published at https://pub.example/x')
    );
  });

  it('handlePublish: success without url falls back to publishedUrl from state', async () => {
    mockState = baseState({ publishedUrl: 'https://state.example/y' });
    mockDispatch.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    render(<CanvasBuilder />);
    fireEvent.click(screen.getByTestId('pp-publish'));
    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith('Published at https://state.example/y')
    );
  });

  it('handlePublish: success with no url at all shows generic published message', async () => {
    mockState = baseState({ publishedUrl: '' });
    mockDispatch.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    render(<CanvasBuilder />);
    fireEvent.click(screen.getByTestId('pp-publish'));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Dashboard published!'));
  });

  it('handlePublish: string rejection surfaces that string', async () => {
    mockDispatch.mockReturnValue({ unwrap: () => Promise.reject('boom-pub') });
    render(<CanvasBuilder />);
    fireEvent.click(screen.getByTestId('pp-publish'));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('boom-pub'));
  });

  it('handlePublish: non-string rejection uses fallback message', async () => {
    mockDispatch.mockReturnValue({ unwrap: () => Promise.reject({ code: 1 }) });
    render(<CanvasBuilder />);
    fireEvent.click(screen.getByTestId('pp-publish'));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Failed to publish'));
  });

  it('parses a valid JSON string spec and passes the object to PreviewPane', () => {
    mockState = baseState({ currentProject: { spec: '{"title":"T"}' } });
    render(<CanvasBuilder />);
    expect(screen.getByTestId('preview-spec')).toHaveTextContent('has-spec');
    expect(lastPreviewProps.spec).toEqual({ title: 'T' });
  });

  it('returns null spec for invalid JSON string', () => {
    mockState = baseState({ currentProject: { spec: '{not json' } });
    render(<CanvasBuilder />);
    expect(screen.getByTestId('preview-spec')).toHaveTextContent('no-spec');
    expect(lastPreviewProps.spec).toBeNull();
  });

  it('passes through an object spec untouched', () => {
    const obj = { title: 'Obj', widgets: [] };
    mockState = baseState({ currentProject: { spec: obj } });
    render(<CanvasBuilder />);
    expect(lastPreviewProps.spec).toBe(obj);
  });

  it('derives ideUrl from the third path segment (index 2) of preview_url', () => {
    // preview_url '/a/sess-123/b' splits to ['', 'a', 'sess-123', 'b'] -> index 2 = 'sess-123'.
    mockState = baseState({ currentProject: { preview_url: '/a/sess-123/b' } });
    render(<CanvasBuilder />);
    expect(lastPreviewProps.ideUrl).toBe('/api/v1/pulse/workspaces/sess-123/ide/');
  });

  it('ideUrl falls back to empty segment when preview_url has no index-2 part', () => {
    mockState = baseState({ currentProject: { preview_url: '/onlyone' } });
    render(<CanvasBuilder />);
    expect(lastPreviewProps.ideUrl).toBe('/api/v1/pulse/workspaces//ide/');
  });

  it('ideUrl is null when no preview_url is present', () => {
    mockState = baseState({ currentProject: { name: 'x' } });
    render(<CanvasBuilder />);
    expect(lastPreviewProps.ideUrl).toBeNull();
  });

  it('resolves preview url to null when canvasPreviewUrl yields falsy', async () => {
    mockCanvasPreviewUrl.mockResolvedValue(null);
    mockState = baseState({ currentProject: { preview_url: '/ws/proxy/s/p' } });
    render(<CanvasBuilder />);
    await waitFor(() => expect(mockCanvasPreviewUrl).toHaveBeenCalledWith('/ws/proxy/s/p'));
    await waitFor(() => expect(screen.getByTestId('preview-url')).toHaveTextContent('none'));
  });

  it('polls fetchProject on an interval while generation is GENERATING', () => {
    vi.useFakeTimers();
    mockState = baseState({ generationStatus: GENERATION_STATUS.GENERATING });
    render(<CanvasBuilder />);
    const before = dispatchedTypes().filter((t) => t === 'fetchProject').length;
    vi.advanceTimersByTime(3000);
    const after = dispatchedTypes().filter((t) => t === 'fetchProject').length;
    expect(after).toBeGreaterThan(before);
  });

  it('does not start the generation poll timer when not generating', () => {
    vi.useFakeTimers();
    mockState = baseState({ generationStatus: GENERATION_STATUS.READY });
    render(<CanvasBuilder />);
    const before = dispatchedTypes().filter((t) => t === 'fetchProject').length;
    vi.advanceTimersByTime(9000);
    const after = dispatchedTypes().filter((t) => t === 'fetchProject').length;
    expect(after).toBe(before);
  });

  it('refreshes messages + files when generation transitions out of GENERATING', () => {
    const { rerender } = render(<CanvasBuilder />);
    mockState = baseState({ generationStatus: GENERATION_STATUS.GENERATING });
    rerender(<CanvasBuilder />);
    mockDispatch.mockClear();
    mockState = baseState({ generationStatus: GENERATION_STATUS.READY });
    rerender(<CanvasBuilder />);
    const types = dispatchedTypes();
    expect(types).toContain('fetchMessages');
    expect(types).toContain('fetchFiles');
  });

  it('polls host status while PROVISIONING', () => {
    vi.useFakeTimers();
    mockState = baseState({ currentProject: { host_status: HOST_STATUS.PROVISIONING } });
    render(<CanvasBuilder />);
    vi.advanceTimersByTime(4000);
    expect(dispatchedTypes()).toContain('pollHost');
  });

  it('polls host status while BUILDING', () => {
    vi.useFakeTimers();
    mockState = baseState({ currentProject: { host_status: HOST_STATUS.BUILDING } });
    render(<CanvasBuilder />);
    vi.advanceTimersByTime(4000);
    expect(dispatchedTypes()).toContain('pollHost');
  });

  it('does not poll host status when host is LIVE', () => {
    vi.useFakeTimers();
    mockState = baseState({ currentProject: { host_status: HOST_STATUS.LIVE } });
    render(<CanvasBuilder />);
    vi.advanceTimersByTime(8000);
    expect(dispatchedTypes()).not.toContain('pollHost');
  });

  it('defaults hostStatus to NONE when project has none', () => {
    render(<CanvasBuilder />);
    expect(lastPreviewProps.hostStatus).toBe(HOST_STATUS.NONE);
  });
});
