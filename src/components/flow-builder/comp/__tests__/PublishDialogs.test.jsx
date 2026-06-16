import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PublishDialogs } from '../PublishDialogs';

vi.mock('../FlowPublishDialog', () => ({
  FlowPublishDialog: ({ open, onConfirm, flowName, versionLabel, busy }) =>
    open ? (
      <div data-testid="publish-dialog">
        <span>{flowName}</span>
        <span>{versionLabel}</span>
        <span>{busy ? 'busy' : 'idle'}</span>
        <button onClick={onConfirm}>confirm-publish</button>
      </div>
    ) : null,
}));
vi.mock('../FlowUnpublishDialog', () => ({
  FlowUnpublishDialog: ({ open, onConfirm }) =>
    open ? (
      <div data-testid="unpublish-dialog">
        <button onClick={onConfirm}>confirm-unpublish</button>
      </div>
    ) : null,
}));

const baseProps = {
  flow: { name: 'Flow A' },
  versionLabel: 'v2',
  publishOpen: false,
  setPublishOpen: vi.fn(),
  unpublishOpen: false,
  setUnpublishOpen: vi.fn(),
  publishBusy: false,
  setPublishBusy: vi.fn(),
  onPublishFlow: vi.fn().mockResolvedValue(undefined),
  onUnpublishFlow: vi.fn().mockResolvedValue(undefined),
};

describe('PublishDialogs', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders neither dialog when both closed', () => {
    render(<PublishDialogs {...baseProps} />);
    expect(screen.queryByTestId('publish-dialog')).not.toBeInTheDocument();
    expect(screen.queryByTestId('unpublish-dialog')).not.toBeInTheDocument();
  });

  it('publish confirm runs onPublishFlow and resets busy/open', async () => {
    const setPublishOpen = vi.fn();
    const setPublishBusy = vi.fn();
    const onPublishFlow = vi.fn().mockResolvedValue();
    render(
      <PublishDialogs
        {...baseProps}
        publishOpen
        setPublishOpen={setPublishOpen}
        setPublishBusy={setPublishBusy}
        onPublishFlow={onPublishFlow}
      />
    );
    fireEvent.click(screen.getByText('confirm-publish'));
    await waitFor(() => expect(onPublishFlow).toHaveBeenCalled());
    expect(setPublishBusy).toHaveBeenCalledWith(true);
    expect(setPublishOpen).toHaveBeenCalledWith(false);
    expect(setPublishBusy).toHaveBeenCalledWith(false);
  });

  it('unpublish confirm runs onUnpublishFlow', async () => {
    const setUnpublishOpen = vi.fn();
    const onUnpublishFlow = vi.fn().mockResolvedValue();
    render(
      <PublishDialogs
        {...baseProps}
        unpublishOpen
        setUnpublishOpen={setUnpublishOpen}
        onUnpublishFlow={onUnpublishFlow}
      />
    );
    fireEvent.click(screen.getByText('confirm-unpublish'));
    await waitFor(() => expect(onUnpublishFlow).toHaveBeenCalled());
    expect(setUnpublishOpen).toHaveBeenCalledWith(false);
  });

  it('publish confirm tolerates missing onPublishFlow callback', async () => {
    const setPublishOpen = vi.fn();
    render(
      <PublishDialogs
        {...baseProps}
        publishOpen
        setPublishOpen={setPublishOpen}
        onPublishFlow={undefined}
      />
    );
    fireEvent.click(screen.getByText('confirm-publish'));
    await waitFor(() => expect(setPublishOpen).toHaveBeenCalledWith(false));
  });
});
