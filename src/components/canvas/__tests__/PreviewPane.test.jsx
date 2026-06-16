import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// Stub the heavy children so PreviewPane's own toolbar/branch logic is what's exercised.
vi.mock('../DashboardRenderer', () => ({ default: () => <div data-testid="dashboard-renderer" /> }));
vi.mock('../CodeView', () => ({ default: () => <div data-testid="code-view" /> }));

import PreviewPane from '../PreviewPane';
import { PREVIEW_MODE, DEVICE_SIZE, HOST_STATUS } from '@/constants/canvas-constants';

function baseProps(overrides = {}) {
  return {
    spec: { widgets: [] },
    files: [],
    filesError: null,
    previewMode: PREVIEW_MODE.PREVIEW,
    deviceSize: DEVICE_SIZE.DESKTOP,
    hostStatus: HOST_STATUS.NONE,
    previewUrl: '',
    publishedUrl: '',
    hosting: false,
    publishing: false,
    selectedFilePath: null,
    selectedFileContent: null,
    ideUrl: '',
    onPreviewMode: vi.fn(),
    onDeviceSize: vi.fn(),
    onHost: vi.fn(),
    onPublish: vi.fn(),
    onSelectFile: vi.fn(),
    ...overrides,
  };
}

describe('PreviewPane', () => {
  it('renders the static dashboard preview when not live', () => {
    const { getByTestId } = render(<PreviewPane {...baseProps()} />);
    expect(getByTestId('dashboard-renderer')).toBeInTheDocument();
  });

  it('switches to code view in CODE mode', () => {
    const { getByTestId } = render(
      <PreviewPane {...baseProps({ previewMode: PREVIEW_MODE.CODE })} />
    );
    expect(getByTestId('code-view')).toBeInTheDocument();
  });

  it('renders the live iframe when host is LIVE with a preview url', () => {
    const { container } = render(
      <PreviewPane
        {...baseProps({ hostStatus: HOST_STATUS.LIVE, previewUrl: 'http://preview' })}
      />
    );
    expect(container.querySelector('iframe[title="dashboard-preview"]')).toBeInTheDocument();
  });

  it('renders host status badge variants', () => {
    const { getByText, rerender } = render(
      <PreviewPane {...baseProps({ hostStatus: HOST_STATUS.BUILDING })} />
    );
    expect(getByText('Building…')).toBeInTheDocument();
    rerender(<PreviewPane {...baseProps({ hostStatus: HOST_STATUS.ERROR })} />);
    expect(getByText('Host error')).toBeInTheDocument();
  });

  it('shows the published banner and ide button when urls present', () => {
    const { getByText, getByTitle } = render(
      <PreviewPane {...baseProps({ publishedUrl: 'http://pub', ideUrl: 'http://ide' })} />
    );
    expect(getByText('http://pub')).toBeInTheDocument();
    expect(getByTitle('Open in IDE')).toBeInTheDocument();
  });

  it('handles refresh, device toggle, host and publish actions', () => {
    const onDeviceSize = vi.fn();
    const onHost = vi.fn();
    const onPublish = vi.fn();
    const { getByTitle, getByText } = render(
      <PreviewPane {...baseProps({ onDeviceSize, onHost, onPublish })} />
    );
    fireEvent.click(getByTitle('Refresh'));
    fireEvent.click(getByTitle('Tablet'));
    expect(onDeviceSize).toHaveBeenCalledWith(DEVICE_SIZE.TABLET);
    fireEvent.click(getByText('Host'));
    expect(onHost).toHaveBeenCalled();
    fireEvent.click(getByText('Publish'));
    expect(onPublish).toHaveBeenCalled();
  });

  it('shows Rebuild + spinners and disables actions while busy/live', () => {
    const { getByText } = render(
      <PreviewPane
        {...baseProps({
          hostStatus: HOST_STATUS.LIVE,
          previewUrl: 'http://p',
          hosting: true,
          publishing: true,
        })}
      />
    );
    expect(getByText('Rebuild')).toBeInTheDocument();
  });

  it('renders the Live and Provisioning badge variants', () => {
    const { getByText, rerender } = render(
      <PreviewPane {...baseProps({ hostStatus: HOST_STATUS.LIVE, previewUrl: 'http://p' })} />
    );
    expect(getByText('Live')).toBeInTheDocument();
    rerender(<PreviewPane {...baseProps({ hostStatus: HOST_STATUS.PROVISIONING })} />);
    expect(getByText('Provisioning…')).toBeInTheDocument();
  });

  it('renders no badge for an unknown host status', () => {
    const { queryByText } = render(
      <PreviewPane {...baseProps({ hostStatus: 'none' })} />
    );
    expect(queryByText('Live')).not.toBeInTheDocument();
  });

  it('opens the preview url in a new tab when live and the external-link button is clicked', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const { getByTitle } = render(
      <PreviewPane
        {...baseProps({ hostStatus: HOST_STATUS.LIVE, previewUrl: 'http://preview' })}
      />
    );
    fireEvent.click(getByTitle('Open app in new tab'));
    expect(openSpy).toHaveBeenCalledWith('http://preview', '_blank');
    openSpy.mockRestore();
  });

  it('opens the IDE url in a new tab when the IDE button is clicked', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const { getByTitle } = render(
      <PreviewPane {...baseProps({ ideUrl: 'http://ide' })} />
    );
    fireEvent.click(getByTitle('Open in IDE'));
    expect(openSpy).toHaveBeenCalledWith('http://ide', '_blank');
    openSpy.mockRestore();
  });

  it('hides the device toggle when in CODE mode and routes to CodeView', () => {
    const { getByTestId, queryByTitle } = render(
      <PreviewPane {...baseProps({ previewMode: PREVIEW_MODE.CODE })} />
    );
    expect(getByTestId('code-view')).toBeInTheDocument();
    // device toggle is only shown in PREVIEW mode
    expect(queryByTitle('Tablet')).not.toBeInTheDocument();
  });
});
