import { act, render, screen } from '@testing-library/react';
import { useContext } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AGNT_CHAT_PAN_STAT,
  DEF_LEFT,
  DEF_RIGHT,
  EXP,
  ZERO,
} from '@/constants/sidebar-left-constant';
import { ResizableLayoutContext } from '@/hooks/use-resizable-layout';
import { ResizableLayout } from '../resize-layout';

const mocks = vi.hoisted(() => ({
  clearAgentSelection: vi.fn(),
  leftRef: {
    resize: vi.fn(),
    getSize: vi.fn(() => ({ asPercentage: 75, inPixels: 750 })),
  },
  rightRef: {
    resize: vi.fn(),
    getSize: vi.fn(() => ({ asPercentage: 25, inPixels: 250 })),
  },
  setLeftRef: vi.fn(),
  setRightRef: vi.fn(),
  usePanelCallbackRef: vi.fn(),
  callbackIndex: 0,
}));

vi.mock('@/components/app-layout/useAgentSidebar', () => ({
  useAgentSidebar: () => ({
    clearAgentSelection: mocks.clearAgentSelection,
  }),
}));

vi.mock('react-resizable-panels', () => ({
  Group: ({ children, className, ...props }) => (
    <div data-testid="group" data-class={className} {...props}>
      {children}
    </div>
  ),
  Panel: ({
    children,
    panelRef,
    defaultSize,
    minSize,
    maxSize,
    groupResizeBehavior,
    className,
    ...props
  }) => {
    if (panelRef) {
      panelRef('panel-instance');
    }

    return (
      <section
        data-testid="panel"
        data-class={className}
        data-default-size={String(defaultSize)}
        data-min-size={minSize ? String(minSize) : ''}
        data-max-size={maxSize ? String(maxSize) : ''}
        data-group-resize-behavior={groupResizeBehavior ?? ''}
        {...props}
      >
        {children}
      </section>
    );
  },
  usePanelCallbackRef: mocks.usePanelCallbackRef,
}));

function ContextProbe() {
  const ctx = useContext(ResizableLayoutContext);

  return (
    <>
      <button data-testid="toggle" onClick={() => ctx.onToggle()}>
        toggle
      </button>
      <button data-testid="close" onClick={() => ctx.closePan()}>
        close
      </button>
      <button data-testid="preview" onClick={() => ctx.setPreview()}>
        preview
      </button>
      <div data-testid="is-full-width">{String(ctx.isFullWidth)}</div>
    </>
  );
}

function setupPanelQueue() {
  mocks.callbackIndex = 0;
  mocks.usePanelCallbackRef.mockImplementation(() => {
    const isLeft = mocks.callbackIndex % 2 === 0;
    mocks.callbackIndex += 1;

    return isLeft ? [mocks.leftRef, mocks.setLeftRef] : [mocks.rightRef, mocks.setRightRef];
  });
}

describe('ResizableLayout', () => {
  beforeEach(() => {
    vi.useFakeTimers();

    mocks.clearAgentSelection.mockClear();
    mocks.leftRef.resize.mockClear();
    mocks.leftRef.getSize.mockReset();
    mocks.leftRef.getSize.mockImplementation(() => ({ asPercentage: 75, inPixels: 750 }));
    mocks.rightRef.resize.mockClear();
    mocks.rightRef.getSize.mockReset();
    mocks.rightRef.getSize.mockImplementation(() => ({ asPercentage: 25, inPixels: 250 }));
    mocks.setLeftRef.mockClear();
    mocks.setRightRef.mockClear();

    setupPanelQueue();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('renders group and panel children with classes and defaults', () => {
    render(
      <ResizableLayout className="custom-layout">
        <ResizableLayout.LeftPanel className="left-extra">left</ResizableLayout.LeftPanel>
        <ResizableLayout.RightPanel className="right-extra">right</ResizableLayout.RightPanel>
      </ResizableLayout>
    );

    const group = screen.getByTestId('group');
    expect(group.getAttribute('data-class')).toContain('h-full');
    expect(group.getAttribute('data-class')).toContain('custom-layout');

    const panels = screen.getAllByTestId('panel');
    expect(panels[0]).toHaveAttribute('data-default-size', '100');
    expect(panels[0].getAttribute('data-class')).toContain('left-extra');
    expect(panels[1]).toHaveAttribute('data-default-size', '0');
    expect(panels[1]).toHaveAttribute('data-min-size', '30%');
    expect(panels[1]).toHaveAttribute('data-max-size', '50%');
  });

  it('keeps the selected agent chat at its default pixel width without overlaying the left panel', () => {
    render(
      <ResizableLayout>
        <ResizableLayout.LeftPanel>left</ResizableLayout.LeftPanel>
        <ResizableLayout.RightPanel isSelectedAgent keepPixelWidth>
          right
        </ResizableLayout.RightPanel>
      </ResizableLayout>
    );

    const panels = screen.getAllByTestId('panel');
    expect(panels[1]).toHaveAttribute('data-min-size', '400px');
    expect(panels[1]).toHaveAttribute('data-max-size', '70%');
    expect(panels[1]).toHaveAttribute('data-group-resize-behavior', 'preserve-pixel-size');
  });

  it('handles URL-driven clear selection on popstate when chat panel is 0', () => {
    window.history.replaceState(null, '', `/?${AGNT_CHAT_PAN_STAT}=${ZERO}`);

    render(<ResizableLayout>child</ResizableLayout>);

    window.dispatchEvent(new Event('popstate'));

    expect(mocks.clearAgentSelection).toHaveBeenCalledTimes(1);
  });

  it('reacts to patched history pushState and replaceState updates', () => {
    render(<ResizableLayout>child</ResizableLayout>);

    window.history.pushState(null, '', `/?${AGNT_CHAT_PAN_STAT}=${ZERO}`);
    window.history.replaceState(null, '', `/?${AGNT_CHAT_PAN_STAT}=${ZERO}`);

    expect(mocks.clearAgentSelection).toHaveBeenCalledTimes(2);
  });

  it('logs an error when URLSearchParams parsing throws', () => {
    const originalURLSearchParams = window.URLSearchParams;
    const err = new Error('bad search params');

    window.URLSearchParams = class URLSearchParams {
      constructor() {
        throw err;
      }
    };

    render(<ResizableLayout>child</ResizableLayout>);

    window.dispatchEvent(new Event('popstate'));

    expect(console.error).toHaveBeenCalledWith(
      'Failed to apply chat panel behaviour from URL search params',
      err
    );

    window.URLSearchParams = originalURLSearchParams;
  });

  it('patches history methods during mount and restores them on unmount', () => {
    const originalPush = window.history.pushState;
    const originalReplace = window.history.replaceState;

    const { unmount } = render(<ResizableLayout>child</ResizableLayout>);

    expect(window.history.pushState).not.toBe(originalPush);
    expect(window.history.replaceState).not.toBe(originalReplace);

    unmount();

    expect(window.history.pushState).toBe(originalPush);
    expect(window.history.replaceState).toBe(originalReplace);
  });

  it('expands on toggle and collapses on next toggle', async () => {
    mocks.rightRef.getSize
      .mockReturnValueOnce({ asPercentage: 40, inPixels: 400 })
      .mockReturnValueOnce({ asPercentage: 100, inPixels: 1000 });

    render(
      <ResizableLayout>
        <ContextProbe />
      </ResizableLayout>
    );

    await act(async () => {
      screen.getByTestId('toggle').click();
      vi.runAllTimers();
    });

    expect(mocks.rightRef.resize).toHaveBeenCalledWith(EXP);
    expect(mocks.leftRef.resize).toHaveBeenCalledWith(ZERO);
    expect(window.location.search).toContain(`${AGNT_CHAT_PAN_STAT}=${EXP}`);

    await act(async () => {
      screen.getByTestId('toggle').click();
      vi.runAllTimers();
    });

    expect(mocks.rightRef.resize).toHaveBeenCalledWith(DEF_RIGHT);
    expect(mocks.leftRef.resize).toHaveBeenCalledWith(DEF_LEFT);
  });

  it('closePan resets both panels to default sizes after leaving full-width constraints', async () => {
    render(
      <ResizableLayout>
        <ContextProbe />
      </ResizableLayout>
    );

    await act(async () => {
      screen.getByTestId('close').click();
      vi.runAllTimers();
    });

    expect(mocks.rightRef.resize).toHaveBeenCalledWith(DEF_RIGHT);
    expect(mocks.leftRef.resize).toHaveBeenCalledWith(DEF_LEFT);
  });

  it('setPreview expands right and collapses left after timeout', async () => {
    render(
      <ResizableLayout>
        <ContextProbe />
      </ResizableLayout>
    );

    await act(async () => {
      screen.getByTestId('preview').click();
      vi.runAllTimers();
    });

    expect(mocks.rightRef.resize).toHaveBeenCalledWith(EXP);
    expect(mocks.leftRef.resize).toHaveBeenCalledWith(ZERO);
    expect(screen.getByTestId('is-full-width')).toHaveTextContent('true');
  });

  it('sets RightPanel max size to 100% in full width mode', async () => {
    render(
      <ResizableLayout>
        <ContextProbe />
        <ResizableLayout.RightPanel>right</ResizableLayout.RightPanel>
      </ResizableLayout>
    );

    await act(async () => {
      screen.getByTestId('preview').click();
      vi.runAllTimers();
    });

    const panels = screen.getAllByTestId('panel');
    expect(panels[0]).toHaveAttribute('data-max-size', '100%');
  });

  it('resizes right panel to inPixels when selected agent and panel is open enough', async () => {
    mocks.rightRef.getSize.mockReturnValueOnce({ asPercentage: 2, inPixels: 512 });

    render(
      <ResizableLayout>
        <ResizableLayout.RightPanel isSelectedAgent>right</ResizableLayout.RightPanel>
      </ResizableLayout>
    );

    await act(async () => {});

    expect(mocks.rightRef.resize).toHaveBeenCalledWith(512);
  });

  it('uses 400 fallback when selected agent has missing pixel size', async () => {
    mocks.rightRef.getSize.mockReturnValueOnce({ asPercentage: 2, inPixels: undefined });

    render(
      <ResizableLayout>
        <ResizableLayout.RightPanel isSelectedAgent>right</ResizableLayout.RightPanel>
      </ResizableLayout>
    );

    await act(async () => {});

    expect(mocks.rightRef.resize).toHaveBeenCalledWith(400);
  });

  it('resizes right panel to 400 when selected agent and percentage is small', async () => {
    mocks.rightRef.getSize.mockReturnValueOnce({ asPercentage: 1, inPixels: 999 });

    render(
      <ResizableLayout>
        <ResizableLayout.RightPanel isSelectedAgent>right</ResizableLayout.RightPanel>
      </ResizableLayout>
    );

    await act(async () => {});

    expect(mocks.rightRef.resize).toHaveBeenCalledWith(400);
  });

  it('returns early when rightRef is not available', async () => {
    mocks.callbackIndex = 0;
    mocks.usePanelCallbackRef
      .mockImplementationOnce(() => [mocks.leftRef, mocks.setLeftRef])
      .mockImplementationOnce(() => [null, mocks.setRightRef]);

    render(
      <ResizableLayout>
        <ResizableLayout.RightPanel isSelectedAgent>right</ResizableLayout.RightPanel>
      </ResizableLayout>
    );

    await act(async () => {});

    expect(mocks.rightRef.getSize).not.toHaveBeenCalled();
    expect(mocks.rightRef.resize).not.toHaveBeenCalled();
  });
});
