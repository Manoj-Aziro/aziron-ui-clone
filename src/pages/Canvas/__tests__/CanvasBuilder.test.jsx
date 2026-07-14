import { fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  navigate: vi.fn(),
  params: { projectId: 'proj-1' },
  state: {},
  canvasPreviewUrl: vi.fn(() => Promise.resolve('http://resolved')),
  toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() },
  // action creators — return plain identifiable objects
  fetchProject: vi.fn((id) => ({ type: 'fetchProject', payload: id })),
  fetchMessages: vi.fn((id) => ({ type: 'fetchMessages', payload: id })),
  fetchFiles: vi.fn((id) => ({ type: 'fetchFiles', payload: id })),
  sendMessage: vi.fn((p) => ({ type: 'sendMessage', payload: p })),
  appendUserMessage: vi.fn((t) => ({ type: 'appendUserMessage', payload: t })),
  setPreviewMode: vi.fn((m) => ({ type: 'setPreviewMode', payload: m })),
  setDeviceSize: vi.fn((d) => ({ type: 'setDeviceSize', payload: d })),
  selectFile: vi.fn((p) => ({ type: 'selectFile', payload: p })),
  fetchFileContent: vi.fn((p) => ({ type: 'fetchFileContent', payload: p })),
  hostProject: vi.fn((id) => ({ type: 'hostProject', payload: id })),
  pollHost: vi.fn((id) => ({ type: 'pollHost', payload: id })),
  publishProject: vi.fn((id) => ({ type: 'publishProject', payload: id })),
  clearCurrentProject: vi.fn(() => ({ type: 'clearCurrentProject' })),
}));

vi.mock('react-redux', () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (sel) => sel(mocks.state),
}));

vi.mock('react-router-dom', () => ({
  useParams: () => mocks.params,
  useNavigate: () => mocks.navigate,
}));

vi.mock('sonner', () => ({ toast: mocks.toast }));

vi.mock('@/services/canvasApiService', () => ({
  canvasPreviewUrl: (...a) => mocks.canvasPreviewUrl(...a),
}));

vi.mock('@/redux/slices/canvasSlice', () => ({
  fetchProject: (...a) => mocks.fetchProject(...a),
  fetchMessages: (...a) => mocks.fetchMessages(...a),
  fetchFiles: (...a) => mocks.fetchFiles(...a),
  sendMessage: (...a) => mocks.sendMessage(...a),
  appendUserMessage: (...a) => mocks.appendUserMessage(...a),
  setPreviewMode: (...a) => mocks.setPreviewMode(...a),
  setDeviceSize: (...a) => mocks.setDeviceSize(...a),
  selectFile: (...a) => mocks.selectFile(...a),
  fetchFileContent: (...a) => mocks.fetchFileContent(...a),
  hostProject: (...a) => mocks.hostProject(...a),
  pollHost: (...a) => mocks.pollHost(...a),
  publishProject: (...a) => mocks.publishProject(...a),
  clearCurrentProject: (...a) => mocks.clearCurrentProject(...a),
}));

// Stub heavy children and surface the callbacks as buttons so handlers run.
vi.mock('@/components/canvas/ChatPanel', () => ({
  default: ({ onSend }) => (
    <button type="button" data-testid="chat-send" onClick={() => onSend('hello world')}>
      send
    </button>
  ),
}));

vi.mock('@/components/canvas/PreviewPane', () => ({
  default: ({
    onPreviewMode,
    onDeviceSize,
    onHost,
    onPublish,
    onSelectFile,
    ideUrl,
    previewUrl,
  }) => (
    <div data-testid="preview-pane" data-ide={ideUrl || ''} data-url={previewUrl || ''}>
      <button type="button" data-testid="pp-mode" onClick={() => onPreviewMode('code')}>
        mode
      </button>
      <button type="button" data-testid="pp-device" onClick={() => onDeviceSize('tablet')}>
        device
      </button>
      <button type="button" data-testid="pp-host" onClick={onHost}>
        host
      </button>
      <button type="button" data-testid="pp-publish" onClick={onPublish}>
        publish
      </button>
      <button type="button" data-testid="pp-select" onClick={() => onSelectFile('src/App.jsx')}>
        select
      </button>
    </div>
  ),
}));

import CanvasBuilder from '../CanvasBuilder';

function baseState(overrides = {}) {
  return {
    canvas: {
      currentProject: null,
      messages: [],
      files: [],
      generationStatus: 'idle',
      sending: false,
      previewMode: 'preview',
      deviceSize: 'desktop',
      hosting: false,
      publishing: false,
      selectedFilePath: null,
      selectedFileContent: null,
      filesError: null,
      publishedUrl: '',
      ...overrides,
    },
  };
}

describe('CanvasBuilder', () => {
  beforeEach(() => {
    mocks.dispatch.mockReset().mockImplementation((a) => a);
    mocks.navigate.mockReset();
    mocks.canvasPreviewUrl.mockReset().mockResolvedValue('http://resolved');
    mocks.toast.info.mockReset();
    mocks.toast.error.mockReset();
    mocks.toast.success.mockReset();
    mocks.params = { projectId: 'proj-1' };
    mocks.state = baseState();
  });
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('fetches project/messages/files on mount and shows Loading title', () => {
    const { getByText } = render(<CanvasBuilder />);
    expect(getByText('Loading…')).toBeInTheDocument();
    expect(mocks.fetchProject).toHaveBeenCalledWith('proj-1');
    expect(mocks.fetchMessages).toHaveBeenCalledWith('proj-1');
    expect(mocks.fetchFiles).toHaveBeenCalledWith('proj-1');
  });

  it('does not fetch when there is no projectId', () => {
    mocks.params = { projectId: undefined };
    render(<CanvasBuilder />);
    expect(mocks.fetchProject).not.toHaveBeenCalled();
  });

  it('clears the current project on unmount', () => {
    const { unmount } = render(<CanvasBuilder />);
    unmount();
    expect(mocks.clearCurrentProject).toHaveBeenCalled();
  });

  it('navigates back to /canvas from the header button', () => {
    const { getByText } = render(<CanvasBuilder />);
    fireEvent.click(getByText('Dashboards'));
    expect(mocks.navigate).toHaveBeenCalledWith('/canvas');
  });

  it('renders the project name and computes the ide url from preview_url', async () => {
    mocks.state = baseState({
      currentProject: {
        name: 'My Dash',
        preview_url: '/api/v1/pulse/workspaces/ws-7/app/',
        spec: '{"widgets":[]}',
      },
    });
    const { getByText, getByTestId } = render(<CanvasBuilder />);
    expect(getByText('My Dash')).toBeInTheDocument();
    // ideUrl is derived synchronously from preview_url.split('/')[2]
    expect(getByTestId('preview-pane').getAttribute('data-ide')).toContain(
      '/api/v1/pulse/workspaces/'
    );
    expect(getByTestId('preview-pane').getAttribute('data-ide')).toContain('/ide/');
    // resolved preview url comes from the async canvasPreviewUrl effect
    await waitFor(() =>
      expect(getByTestId('preview-pane').getAttribute('data-url')).toBe('http://resolved')
    );
  });

  it('resolves a null preview url when the project has none', async () => {
    mocks.canvasPreviewUrl.mockResolvedValueOnce(null);
    mocks.state = baseState({ currentProject: { name: 'NoPreview' } });
    render(<CanvasBuilder />);
    await waitFor(() => expect(mocks.canvasPreviewUrl).toHaveBeenCalledWith(null));
  });

  it('handleSend appends the user message and dispatches sendMessage', () => {
    const { getByTestId } = render(<CanvasBuilder />);
    fireEvent.click(getByTestId('chat-send'));
    expect(mocks.appendUserMessage).toHaveBeenCalledWith('hello world');
    expect(mocks.sendMessage).toHaveBeenCalledWith({ id: 'proj-1', prompt: 'hello world' });
  });

  it('preview-mode and device callbacks dispatch their actions', () => {
    const { getByTestId } = render(<CanvasBuilder />);
    fireEvent.click(getByTestId('pp-mode'));
    fireEvent.click(getByTestId('pp-device'));
    expect(mocks.setPreviewMode).toHaveBeenCalledWith('code');
    expect(mocks.setDeviceSize).toHaveBeenCalledWith('tablet');
  });

  it('handleSelectFile selects the file and fetches its content', () => {
    const { getByTestId } = render(<CanvasBuilder />);
    fireEvent.click(getByTestId('pp-select'));
    expect(mocks.selectFile).toHaveBeenCalledWith('src/App.jsx');
    expect(mocks.fetchFileContent).toHaveBeenCalledWith({ id: 'proj-1', path: 'src/App.jsx' });
  });

  it('handleHost success toasts info', async () => {
    mocks.hostProject.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    const { getByTestId } = render(<CanvasBuilder />);
    fireEvent.click(getByTestId('pp-host'));
    await waitFor(() => expect(mocks.toast.info).toHaveBeenCalled());
  });

  it('handleHost failure toasts the string error', async () => {
    mocks.hostProject.mockReturnValue({ unwrap: () => Promise.reject('host-fail') });
    const { getByTestId } = render(<CanvasBuilder />);
    fireEvent.click(getByTestId('pp-host'));
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('host-fail'));
  });

  it('handleHost failure toasts a generic error for non-string', async () => {
    mocks.hostProject.mockReturnValue({ unwrap: () => Promise.reject(new Error('x')) });
    const { getByTestId } = render(<CanvasBuilder />);
    fireEvent.click(getByTestId('pp-host'));
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('Failed to host dashboard'));
  });

  it('handlePublish success with returned url toasts that url', async () => {
    mocks.publishProject.mockReturnValue({
      unwrap: () => Promise.resolve({ published_url: 'http://pub' }),
    });
    const { getByTestId } = render(<CanvasBuilder />);
    fireEvent.click(getByTestId('pp-publish'));
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith('Published at http://pub')
    );
  });

  it('handlePublish success without url falls back to store url then generic', async () => {
    mocks.state = baseState({ publishedUrl: '' });
    mocks.publishProject.mockReturnValue({ unwrap: () => Promise.resolve({}) });
    const { getByTestId } = render(<CanvasBuilder />);
    fireEvent.click(getByTestId('pp-publish'));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith('Dashboard published!'));
  });

  it('handlePublish failure toasts the string error', async () => {
    mocks.publishProject.mockReturnValue({ unwrap: () => Promise.reject('pub-fail') });
    const { getByTestId } = render(<CanvasBuilder />);
    fireEvent.click(getByTestId('pp-publish'));
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('pub-fail'));
  });

  it('handlePublish failure toasts generic for non-string', async () => {
    mocks.publishProject.mockReturnValue({ unwrap: () => Promise.reject(new Error('y')) });
    const { getByTestId } = render(<CanvasBuilder />);
    fireEvent.click(getByTestId('pp-publish'));
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('Failed to publish'));
  });

  it('polls fetchProject while generating, then refreshes on transition to ready', () => {
    vi.useFakeTimers();
    try {
      mocks.state = baseState({ generationStatus: 'generating' });
      const { rerender } = render(<CanvasBuilder />);
      mocks.fetchProject.mockClear();
      // advance the 3s generation poll interval
      vi.advanceTimersByTime(3000);
      expect(mocks.fetchProject).toHaveBeenCalledWith('proj-1');

      // transition generating -> ready triggers the prev-status effect
      mocks.fetchMessages.mockClear();
      mocks.fetchFiles.mockClear();
      mocks.state = baseState({ generationStatus: 'ready' });
      rerender(<CanvasBuilder />);
      expect(mocks.fetchMessages).toHaveBeenCalledWith('proj-1');
      expect(mocks.fetchFiles).toHaveBeenCalledWith('proj-1');
    } finally {
      vi.runOnlyPendingTimers();
      vi.useRealTimers();
    }
  });

  it('polls host status while provisioning/building', () => {
    vi.useFakeTimers();
    try {
      mocks.state = baseState({ currentProject: { host_status: 'provisioning' } });
      render(<CanvasBuilder />);
      mocks.pollHost.mockClear();
      vi.advanceTimersByTime(4000);
      expect(mocks.pollHost).toHaveBeenCalledWith('proj-1');
    } finally {
      vi.runOnlyPendingTimers();
      vi.useRealTimers();
    }
  });

  it('parses an object spec without throwing', () => {
    mocks.state = baseState({ currentProject: { name: 'Obj', spec: { widgets: [1] } } });
    const { getByText } = render(<CanvasBuilder />);
    expect(getByText('Obj')).toBeInTheDocument();
  });

  it('treats an invalid string spec as null', () => {
    mocks.state = baseState({ currentProject: { name: 'BadSpec', spec: '{bad' } });
    const { getByText } = render(<CanvasBuilder />);
    expect(getByText('BadSpec')).toBeInTheDocument();
  });
});
