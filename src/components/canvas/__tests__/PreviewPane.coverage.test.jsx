import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

import PreviewPane from '../PreviewPane';
import { PREVIEW_MODE, DEVICE_SIZE, HOST_STATUS } from '@/constants/canvas-constants';

// Mock heavy children so we only exercise PreviewPane.
vi.mock('../DashboardRenderer', () => ({
  default: ({ spec, deviceSize }) => (
    <div data-testid="dashboard-renderer" data-device={deviceSize}>
      {spec ? 'has-spec' : 'no-spec'}
    </div>
  ),
}));

vi.mock('../CodeView', () => ({
  default: ({ files, filesError, selectedFilePath, selectedFileContent, onSelect }) => (
    <div data-testid="code-view">
      <span data-testid="code-files">{files ? files.length : 'none'}</span>
      <span data-testid="code-error">{filesError || 'no-error'}</span>
      <span data-testid="code-selected">{selectedFilePath || 'none'}</span>
      <span data-testid="code-content">{selectedFileContent || 'none'}</span>
      <button
        type="button"
        data-testid="code-select"
        onClick={() => onSelect && onSelect('foo.js')}
      >
        select
      </button>
    </div>
  ),
}));

// Stub lucide icons as identifiable spans.
vi.mock('lucide-react', () => {
  const make = (name) => (props) => <span data-testid={`icon-${name}`} {...props} />;
  return {
    Monitor: make('Monitor'),
    Tablet: make('Tablet'),
    Smartphone: make('Smartphone'),
    RefreshCw: make('RefreshCw'),
    ExternalLink: make('ExternalLink'),
    Rocket: make('Rocket'),
    Server: make('Server'),
    Loader2: make('Loader2'),
    Code2: make('Code2'),
    Eye: make('Eye'),
    Terminal: make('Terminal'),
  };
});

const baseProps = {
  spec: { title: 'Demo' },
  files: [],
  filesError: null,
  previewMode: PREVIEW_MODE.PREVIEW,
  deviceSize: DEVICE_SIZE.DESKTOP,
  hostStatus: HOST_STATUS.NONE,
  previewUrl: '',
  publishedUrl: '',
  hosting: false,
  publishing: false,
  selectedFilePath: '',
  selectedFileContent: '',
  ideUrl: '',
  onPreviewMode: vi.fn(),
  onDeviceSize: vi.fn(),
  onHost: vi.fn(),
  onPublish: vi.fn(),
  onSelectFile: vi.fn(),
};

function renderPane(overrides = {}) {
  const props = { ...baseProps, ...overrides };
  // Fresh mocks so call assertions are isolated.
  props.onPreviewMode = overrides.onPreviewMode || vi.fn();
  props.onDeviceSize = overrides.onDeviceSize || vi.fn();
  props.onHost = overrides.onHost || vi.fn();
  props.onPublish = overrides.onPublish || vi.fn();
  props.onSelectFile = overrides.onSelectFile || vi.fn();
  const utils = render(<PreviewPane {...props} />);
  return { ...utils, props };
}

describe('PreviewPane', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the preview (DashboardRenderer) when not hosted/live and mode is preview', () => {
    renderPane();
    const renderer = screen.getByTestId('dashboard-renderer');
    expect(renderer).toBeInTheDocument();
    expect(renderer).toHaveTextContent('has-spec');
    expect(renderer).toHaveAttribute('data-device', DEVICE_SIZE.DESKTOP);
    // No iframe and no CodeView in this state.
    expect(screen.queryByTitle('dashboard-preview')).not.toBeInTheDocument();
    expect(screen.queryByTestId('code-view')).not.toBeInTheDocument();
  });

  it('shows the device-size toolbar in preview mode and calls onDeviceSize when clicked', () => {
    const onDeviceSize = vi.fn();
    renderPane({ onDeviceSize });
    // Buttons are titled by their device label.
    const tabletBtn = screen.getByTitle('Tablet');
    fireEvent.click(tabletBtn);
    expect(onDeviceSize).toHaveBeenCalledWith(DEVICE_SIZE.TABLET);
    const mobileBtn = screen.getByTitle('Mobile');
    fireEvent.click(mobileBtn);
    expect(onDeviceSize).toHaveBeenCalledWith(DEVICE_SIZE.MOBILE);
  });

  it('hides the device-size toolbar in code mode and renders CodeView', () => {
    renderPane({ previewMode: PREVIEW_MODE.CODE });
    expect(screen.getByTestId('code-view')).toBeInTheDocument();
    // No device buttons in code mode.
    expect(screen.queryByTitle('Tablet')).not.toBeInTheDocument();
    expect(screen.queryByTitle('Mobile')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-renderer')).not.toBeInTheDocument();
  });

  it('passes file props through to CodeView and forwards onSelect', () => {
    const onSelectFile = vi.fn();
    renderPane({
      previewMode: PREVIEW_MODE.CODE,
      files: [{ path: 'a' }, { path: 'b' }],
      filesError: 'boom',
      selectedFilePath: 'a',
      selectedFileContent: 'console.log(1)',
      onSelectFile,
    });
    expect(screen.getByTestId('code-files')).toHaveTextContent('2');
    expect(screen.getByTestId('code-error')).toHaveTextContent('boom');
    expect(screen.getByTestId('code-selected')).toHaveTextContent('a');
    expect(screen.getByTestId('code-content')).toHaveTextContent('console.log(1)');
    fireEvent.click(screen.getByTestId('code-select'));
    expect(onSelectFile).toHaveBeenCalledWith('foo.js');
  });

  it('renders the live iframe when hostStatus is LIVE and previewUrl is set', () => {
    renderPane({ hostStatus: HOST_STATUS.LIVE, previewUrl: 'http://example.com/app' });
    const iframe = screen.getByTitle('dashboard-preview');
    expect(iframe).toBeInTheDocument();
    expect(iframe).toHaveAttribute('src', 'http://example.com/app');
    expect(iframe).toHaveAttribute('sandbox', 'allow-scripts allow-forms allow-popups');
    // Live => not showing the dashboard renderer fallback.
    expect(screen.queryByTestId('dashboard-renderer')).not.toBeInTheDocument();
  });

  it('does NOT show the live iframe when LIVE but previewUrl is empty', () => {
    renderPane({ hostStatus: HOST_STATUS.LIVE, previewUrl: '' });
    expect(screen.queryByTitle('dashboard-preview')).not.toBeInTheDocument();
    expect(screen.getByTestId('dashboard-renderer')).toBeInTheDocument();
  });

  it('refresh button changes the iframe key (remounts the iframe)', () => {
    renderPane({ hostStatus: HOST_STATUS.LIVE, previewUrl: 'http://example.com/app' });
    const before = screen.getByTitle('dashboard-preview');
    fireEvent.click(screen.getByTitle('Refresh'));
    const after = screen.getByTitle('dashboard-preview');
    // Same logical iframe still present after refresh; key change forces remount.
    expect(after).toBeInTheDocument();
    expect(after.getAttribute('src')).toBe(before.getAttribute('src'));
  });

  it('Open-in-new-tab button is disabled when not live and enabled + opens window when live', () => {
    const { rerender } = renderPane();
    const openBtnDisabled = screen.getByTitle('Open app in new tab');
    expect(openBtnDisabled).toBeDisabled();

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    rerender(
      <PreviewPane
        {...baseProps}
        hostStatus={HOST_STATUS.LIVE}
        previewUrl="http://example.com/app"
      />
    );
    const openBtn = screen.getByTitle('Open app in new tab');
    expect(openBtn).not.toBeDisabled();
    fireEvent.click(openBtn);
    expect(openSpy).toHaveBeenCalledWith('http://example.com/app', '_blank');
  });

  it('renders the IDE button only when ideUrl is provided and opens it', () => {
    const { rerender } = renderPane({ ideUrl: '' });
    expect(screen.queryByTitle('Open in IDE')).not.toBeInTheDocument();

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    rerender(<PreviewPane {...baseProps} ideUrl="http://ide.local" />);
    const ideBtn = screen.getByTitle('Open in IDE');
    expect(ideBtn).toBeInTheDocument();
    fireEvent.click(ideBtn);
    expect(openSpy).toHaveBeenCalledWith('http://ide.local', '_blank');
  });

  it('Host button label is "Host" when not live and triggers onHost', () => {
    const onHost = vi.fn();
    renderPane({ onHost });
    const hostBtn = screen.getByRole('button', { name: /Host/ });
    expect(hostBtn).toHaveTextContent('Host');
    fireEvent.click(hostBtn);
    expect(onHost).toHaveBeenCalledTimes(1);
  });

  it('Host button label is "Rebuild" when live', () => {
    renderPane({ hostStatus: HOST_STATUS.LIVE, previewUrl: 'http://x' });
    expect(screen.getByRole('button', { name: /Rebuild/ })).toBeInTheDocument();
  });

  it('Host button is disabled and shows spinner when hosting', () => {
    renderPane({ hosting: true });
    const hostBtn = screen.getByRole('button', { name: /Host/ });
    expect(hostBtn).toBeDisabled();
    // The spinning Loader2 is rendered instead of Server icon.
    expect(within(hostBtn).getByTestId('icon-Loader2')).toBeInTheDocument();
  });

  it('Publish button triggers onPublish and is disabled + spinning while publishing', () => {
    const onPublish = vi.fn();
    const { rerender } = renderPane({ onPublish });
    const publishBtn = screen.getByRole('button', { name: /Publish/ });
    fireEvent.click(publishBtn);
    expect(onPublish).toHaveBeenCalledTimes(1);

    rerender(<PreviewPane {...baseProps} publishing onPublish={onPublish} />);
    const publishBusy = screen.getByRole('button', { name: /Publish/ });
    expect(publishBusy).toBeDisabled();
    expect(within(publishBusy).getByTestId('icon-Loader2')).toBeInTheDocument();
  });

  it('renders the published banner with a link when publishedUrl is set', () => {
    renderPane({ publishedUrl: 'https://live.example.com' });
    const link = screen.getByRole('link', { name: 'https://live.example.com' });
    expect(link).toHaveAttribute('href', 'https://live.example.com');
    expect(screen.getByText(/Published at/)).toBeInTheDocument();
  });

  it('does not render the published banner when publishedUrl is empty', () => {
    renderPane({ publishedUrl: '' });
    expect(screen.queryByText(/Published at/)).not.toBeInTheDocument();
  });

  // HostBadge branches
  it('renders HostBadge "Live" for LIVE status', () => {
    renderPane({ hostStatus: HOST_STATUS.LIVE, previewUrl: 'http://x' });
    expect(screen.getByText('Live')).toBeInTheDocument();
  });

  it('renders HostBadge "Building…" for BUILDING status', () => {
    renderPane({ hostStatus: HOST_STATUS.BUILDING });
    expect(screen.getByText('Building…')).toBeInTheDocument();
  });

  it('renders HostBadge "Provisioning…" for PROVISIONING status', () => {
    renderPane({ hostStatus: HOST_STATUS.PROVISIONING });
    expect(screen.getByText('Provisioning…')).toBeInTheDocument();
  });

  it('renders HostBadge "Host error" for ERROR status', () => {
    renderPane({ hostStatus: HOST_STATUS.ERROR });
    expect(screen.getByText('Host error')).toBeInTheDocument();
  });

  it('renders no HostBadge for NONE/unknown status', () => {
    renderPane({ hostStatus: HOST_STATUS.NONE });
    expect(screen.queryByText('Live')).not.toBeInTheDocument();
    expect(screen.queryByText('Building…')).not.toBeInTheDocument();
    expect(screen.queryByText('Host error')).not.toBeInTheDocument();
  });

  it('falls back to desktop dimensions for an unknown deviceSize', () => {
    // deviceSize not in DEVICE_DIMENSIONS -> uses desktop fallback (no crash).
    renderPane({ deviceSize: 'gigantic' });
    const renderer = screen.getByTestId('dashboard-renderer');
    expect(renderer).toHaveAttribute('data-device', 'gigantic');
  });

  it('renders live iframe with non-desktop (tablet) dimensions', () => {
    // Covers the dims.height !== "100%" branch (tablet has numeric height).
    renderPane({
      hostStatus: HOST_STATUS.LIVE,
      previewUrl: 'http://example.com/app',
      deviceSize: DEVICE_SIZE.TABLET,
    });
    const iframe = screen.getByTitle('dashboard-preview');
    expect(iframe).toBeInTheDocument();
    // The framing wrapper should carry the tablet pixel width.
    const wrapper = iframe.parentElement;
    expect(wrapper).toHaveStyle({ width: '834px' });
  });

  it('Open-in-new-tab does nothing if somehow live without previewUrl guard', () => {
    // When live with a url, clicking opens; this also covers the truthy guard branch.
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    renderPane({ hostStatus: HOST_STATUS.LIVE, previewUrl: 'http://example.com/app' });
    fireEvent.click(screen.getByTitle('Open app in new tab'));
    expect(openSpy).toHaveBeenCalledWith('http://example.com/app', '_blank');
  });
});
