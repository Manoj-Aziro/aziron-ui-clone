import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

import { PublishDialogs } from '../PublishDialogs';

// Capture the props handed to each child dialog so we can drive the
// confirm callbacks defined inside PublishDialogs directly.
const publishProps = [];
const unpublishProps = [];

vi.mock('../FlowPublishDialog', () => ({
  FlowPublishDialog: (props) => {
    publishProps.push(props);
    return (
      <div data-testid="publish-dialog">
        <span data-testid="publish-open">{String(props.open)}</span>
        <span data-testid="publish-flowname">{String(props.flowName)}</span>
        <span data-testid="publish-version">{String(props.versionLabel)}</span>
        <span data-testid="publish-busy">{String(props.busy)}</span>
        <button data-testid="publish-confirm" onClick={props.onConfirm}>
          confirm
        </button>
        <button data-testid="publish-open-change" onClick={() => props.onOpenChange(false)}>
          openchange
        </button>
      </div>
    );
  },
}));

vi.mock('../FlowUnpublishDialog', () => ({
  FlowUnpublishDialog: (props) => {
    unpublishProps.push(props);
    return (
      <div data-testid="unpublish-dialog">
        <span data-testid="unpublish-open">{String(props.open)}</span>
        <span data-testid="unpublish-flowname">{String(props.flowName)}</span>
        <span data-testid="unpublish-busy">{String(props.busy)}</span>
        <button data-testid="unpublish-confirm" onClick={props.onConfirm}>
          confirm
        </button>
        <button data-testid="unpublish-open-change" onClick={() => props.onOpenChange(false)}>
          openchange
        </button>
      </div>
    );
  },
}));

// Return the most-recent props object captured for each child.
const latestPublish = () => publishProps[publishProps.length - 1];
const latestUnpublish = () => unpublishProps[unpublishProps.length - 1];

beforeEach(() => {
  publishProps.length = 0;
  unpublishProps.length = 0;
});

describe('PublishDialogs', () => {
  it('renders both child dialogs and forwards the basic props', () => {
    const setPublishOpen = vi.fn();
    const setUnpublishOpen = vi.fn();
    const setPublishBusy = vi.fn();

    render(
      <PublishDialogs
        flow={{ name: 'My Flow' }}
        versionLabel="v3"
        publishOpen
        setPublishOpen={setPublishOpen}
        unpublishOpen={false}
        setUnpublishOpen={setUnpublishOpen}
        publishBusy={false}
        setPublishBusy={setPublishBusy}
        onPublishFlow={vi.fn()}
        onUnpublishFlow={vi.fn()}
      />
    );

    expect(screen.getByTestId('publish-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('unpublish-dialog')).toBeInTheDocument();

    // flow?.name is forwarded to both dialogs
    expect(screen.getByTestId('publish-flowname')).toHaveTextContent('My Flow');
    expect(screen.getByTestId('unpublish-flowname')).toHaveTextContent('My Flow');

    // versionLabel + open + busy forwarded
    expect(screen.getByTestId('publish-version')).toHaveTextContent('v3');
    expect(screen.getByTestId('publish-open')).toHaveTextContent('true');
    expect(screen.getByTestId('unpublish-open')).toHaveTextContent('false');
    expect(screen.getByTestId('publish-busy')).toHaveTextContent('false');
    expect(screen.getByTestId('unpublish-busy')).toHaveTextContent('false');

    // onOpenChange wiring -> setters
    const p = latestPublish();
    expect(p.onOpenChange).toBe(setPublishOpen);
    const u = latestUnpublish();
    expect(u.onOpenChange).toBe(setUnpublishOpen);
  });

  it('handles undefined flow by forwarding undefined flowName', () => {
    render(
      <PublishDialogs
        flow={undefined}
        versionLabel={undefined}
        publishOpen={false}
        setPublishOpen={vi.fn()}
        unpublishOpen={false}
        setUnpublishOpen={vi.fn()}
        publishBusy={false}
        setPublishBusy={vi.fn()}
        onPublishFlow={vi.fn()}
        onUnpublishFlow={vi.fn()}
      />
    );

    expect(screen.getByTestId('publish-flowname')).toHaveTextContent('undefined');
    expect(screen.getByTestId('unpublish-flowname')).toHaveTextContent('undefined');
    expect(screen.getByTestId('publish-version')).toHaveTextContent('undefined');
  });

  it('publish onConfirm: sets busy, awaits onPublishFlow, closes dialog, clears busy', async () => {
    const order = [];
    const setPublishOpen = vi.fn((v) => order.push(['open', v]));
    const setPublishBusy = vi.fn((v) => order.push(['busy', v]));
    const onPublishFlow = vi.fn(async () => {
      order.push(['publishCalled']);
    });

    render(
      <PublishDialogs
        flow={{ name: 'X' }}
        versionLabel="v1"
        publishOpen
        setPublishOpen={setPublishOpen}
        unpublishOpen={false}
        setUnpublishOpen={vi.fn()}
        publishBusy={false}
        setPublishBusy={setPublishBusy}
        onPublishFlow={onPublishFlow}
        onUnpublishFlow={vi.fn()}
      />
    );

    await latestPublish().onConfirm();

    expect(setPublishBusy).toHaveBeenNthCalledWith(1, true);
    expect(onPublishFlow).toHaveBeenCalledTimes(1);
    expect(setPublishOpen).toHaveBeenCalledWith(false);
    expect(setPublishBusy).toHaveBeenLastCalledWith(false);

    // verify ordering: busy(true) -> publish called -> open(false) -> busy(false)
    expect(order).toEqual([
      ['busy', true],
      ['publishCalled'],
      ['open', false],
      ['busy', false],
    ]);
  });

  it('publish onConfirm: clears busy via finally even when onPublishFlow rejects (dialog stays open)', async () => {
    const setPublishOpen = vi.fn();
    const setPublishBusy = vi.fn();
    const onPublishFlow = vi.fn(async () => {
      throw new Error('boom');
    });

    render(
      <PublishDialogs
        flow={{ name: 'X' }}
        versionLabel="v1"
        publishOpen
        setPublishOpen={setPublishOpen}
        unpublishOpen={false}
        setUnpublishOpen={vi.fn()}
        publishBusy={false}
        setPublishBusy={setPublishBusy}
        onPublishFlow={onPublishFlow}
        onUnpublishFlow={vi.fn()}
      />
    );

    await expect(latestPublish().onConfirm()).rejects.toThrow('boom');

    expect(setPublishBusy).toHaveBeenNthCalledWith(1, true);
    expect(setPublishBusy).toHaveBeenLastCalledWith(false);
    // dialog not closed because the error propagated before setPublishOpen(false)
    expect(setPublishOpen).not.toHaveBeenCalled();
  });

  it('publish onConfirm: tolerates missing onPublishFlow (optional chaining)', async () => {
    const setPublishOpen = vi.fn();
    const setPublishBusy = vi.fn();

    render(
      <PublishDialogs
        flow={{ name: 'X' }}
        versionLabel={null}
        publishOpen
        setPublishOpen={setPublishOpen}
        unpublishOpen={false}
        setUnpublishOpen={vi.fn()}
        publishBusy={false}
        setPublishBusy={setPublishBusy}
        onPublishFlow={undefined}
        onUnpublishFlow={undefined}
      />
    );

    await latestPublish().onConfirm();

    expect(setPublishBusy).toHaveBeenNthCalledWith(1, true);
    expect(setPublishOpen).toHaveBeenCalledWith(false);
    expect(setPublishBusy).toHaveBeenLastCalledWith(false);
  });

  it('unpublish onConfirm: sets busy, awaits onUnpublishFlow, closes dialog, clears busy', async () => {
    const order = [];
    const setUnpublishOpen = vi.fn((v) => order.push(['open', v]));
    const setPublishBusy = vi.fn((v) => order.push(['busy', v]));
    const onUnpublishFlow = vi.fn(async () => {
      order.push(['unpublishCalled']);
    });

    render(
      <PublishDialogs
        flow={{ name: 'X' }}
        versionLabel="v1"
        publishOpen={false}
        setPublishOpen={vi.fn()}
        unpublishOpen
        setUnpublishOpen={setUnpublishOpen}
        publishBusy={false}
        setPublishBusy={setPublishBusy}
        onPublishFlow={vi.fn()}
        onUnpublishFlow={onUnpublishFlow}
      />
    );

    await latestUnpublish().onConfirm();

    expect(onUnpublishFlow).toHaveBeenCalledTimes(1);
    expect(setUnpublishOpen).toHaveBeenCalledWith(false);
    expect(order).toEqual([
      ['busy', true],
      ['unpublishCalled'],
      ['open', false],
      ['busy', false],
    ]);
  });

  it('unpublish onConfirm: clears busy via finally even when onUnpublishFlow rejects', async () => {
    const setUnpublishOpen = vi.fn();
    const setPublishBusy = vi.fn();
    const onUnpublishFlow = vi.fn(async () => {
      throw new Error('nope');
    });

    render(
      <PublishDialogs
        flow={{ name: 'X' }}
        versionLabel="v1"
        publishOpen={false}
        setPublishOpen={vi.fn()}
        unpublishOpen
        setUnpublishOpen={setUnpublishOpen}
        publishBusy={false}
        setPublishBusy={setPublishBusy}
        onPublishFlow={vi.fn()}
        onUnpublishFlow={onUnpublishFlow}
      />
    );

    await expect(latestUnpublish().onConfirm()).rejects.toThrow('nope');

    expect(setPublishBusy).toHaveBeenNthCalledWith(1, true);
    expect(setPublishBusy).toHaveBeenLastCalledWith(false);
    expect(setUnpublishOpen).not.toHaveBeenCalled();
  });

  it('unpublish onConfirm: tolerates missing onUnpublishFlow (optional chaining)', async () => {
    const setUnpublishOpen = vi.fn();
    const setPublishBusy = vi.fn();

    render(
      <PublishDialogs
        flow={{ name: 'X' }}
        versionLabel="v1"
        publishOpen={false}
        setPublishOpen={vi.fn()}
        unpublishOpen
        setUnpublishOpen={setUnpublishOpen}
        publishBusy={false}
        setPublishBusy={setPublishBusy}
        onPublishFlow={vi.fn()}
        onUnpublishFlow={undefined}
      />
    );

    await latestUnpublish().onConfirm();

    expect(setUnpublishOpen).toHaveBeenCalledWith(false);
    expect(setPublishBusy).toHaveBeenLastCalledWith(false);
  });

  it('fires confirm through the rendered child button (integration via fireEvent)', async () => {
    const setPublishOpen = vi.fn();
    const setPublishBusy = vi.fn();
    const onPublishFlow = vi.fn().mockResolvedValue(undefined);

    render(
      <PublishDialogs
        flow={{ name: 'X' }}
        versionLabel="v1"
        publishOpen
        setPublishOpen={setPublishOpen}
        unpublishOpen={false}
        setUnpublishOpen={vi.fn()}
        publishBusy
        setPublishBusy={setPublishBusy}
        onPublishFlow={onPublishFlow}
        onUnpublishFlow={vi.fn()}
      />
    );

    // busy prop forwarded as true to both dialogs
    expect(screen.getByTestId('publish-busy')).toHaveTextContent('true');
    expect(screen.getByTestId('unpublish-busy')).toHaveTextContent('true');

    fireEvent.click(screen.getByTestId('publish-confirm'));

    await waitFor(() => expect(setPublishOpen).toHaveBeenCalledWith(false));
    expect(onPublishFlow).toHaveBeenCalledTimes(1);
    expect(setPublishBusy).toHaveBeenLastCalledWith(false);
  });
});
