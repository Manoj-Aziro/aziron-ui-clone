import { useAgentSidebar } from '@/components/app-layout/useAgentSidebar';
import {
  AGNT_CHAT_PAN_STAT,
  ZERO,
  DEF_LEFT,
  DEF_RIGHT,
  EXP,
} from '@/constants/sidebar-left-constant';
import { ResizableLayoutContext } from '@/hooks/use-resizable-layout';
import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Group, Panel, usePanelCallbackRef } from 'react-resizable-panels';

const getGroupDockClass = (panelDock) => {
  if (panelDock === 'left') {
    return '!flex-row-reverse';
  }

  if (panelDock === 'top') {
    return '!flex-col-reverse';
  }

  return '';
};

const getLeftPanelMinSize = ({ isFullWidth, isVertical }) => {
  if (isVertical) {
    return '20%';
  }

  if (isFullWidth) {
    return '0%';
  }

  return '30%';
};

const getRightPanelSizeLimit = ({ isFullWidth, isVertical, type }) => {
  if (isVertical) {
    return type === 'max' ? '80%' : '60%';
  }

  if (isFullWidth) {
    return '100%';
  }

  return type === 'max' ? '50%' : '30%';
};

function ResizableLayout({ children, className, panelDock = 'right', ...props }) {
  const { clearAgentSelection } = useAgentSidebar();
  const [leftRef, setLeftRef] = usePanelCallbackRef();
  const [rightRef, setRightRef] = usePanelCallbackRef();
  const [isFullWidth, setIsFullWidth] = useState(false);
  const orientation = panelDock === 'top' || panelDock === 'bottom' ? 'vertical' : 'horizontal';

  useEffect(() => {
    function applyChatPanelBehaviour() {
      try {
        const sp = new URLSearchParams(globalThis.location.search);
        const cb = sp.get(AGNT_CHAT_PAN_STAT);
        if (cb === ZERO) {
          clearAgentSelection();
        }
      } catch (e) {
        console.error('Failed to apply chat panel behaviour from URL search params', e);
      }
    }

    // react to back/forward navigation
    globalThis.addEventListener('popstate', applyChatPanelBehaviour);

    // intercept history API changes (pushState/replaceState)
    const origPush = globalThis.history.pushState;
    const origReplace = globalThis.history.replaceState;
    globalThis.history.pushState = function (...args) {
      const ret = origPush.apply(this, args);
      globalThis.dispatchEvent(new globalThis.Event('locationchange'));
      return ret;
    };
    globalThis.history.replaceState = function (...args) {
      const ret = origReplace.apply(this, args);
      globalThis.dispatchEvent(new globalThis.Event('locationchange'));
      return ret;
    };

    globalThis.addEventListener('locationchange', applyChatPanelBehaviour);

    return () => {
      globalThis.removeEventListener('popstate', applyChatPanelBehaviour);
      globalThis.removeEventListener('locationchange', applyChatPanelBehaviour);
      globalThis.history.pushState = origPush;
      globalThis.history.replaceState = origReplace;
    };
  }, [clearAgentSelection]);

  const onToggle = useCallback(() => {
    if (rightRef.getSize().asPercentage === 100) {
      setIsFullWidth(false);

      setTimeout(() => {
        rightRef.resize(DEF_RIGHT);
        leftRef.resize(DEF_LEFT);
      }, 0);
      return;
    }

    setIsFullWidth(true);

    setTimeout(() => {
      const url = new URL(globalThis.location.href);
      url.searchParams.set(AGNT_CHAT_PAN_STAT, EXP);
      globalThis.history.replaceState(null, '', url.toString());

      rightRef.resize(EXP);
      leftRef.resize(ZERO);
    }, 0);
  }, [leftRef, rightRef]);

  const closePan = useCallback(() => {
    setIsFullWidth(false);

    // Let full-width size constraints clear before resizing back to defaults.
    setTimeout(() => {
      rightRef.resize(DEF_RIGHT);
      leftRef.resize(DEF_LEFT);
    }, 0);
  }, [leftRef, rightRef]);

  const setPreview = useCallback(() => {
    setIsFullWidth(true);

    setTimeout(() => {
      rightRef.resize(EXP);
      leftRef.resize(ZERO);
    }, 1);
  }, [leftRef, rightRef]);

  const layoutContextValue = useMemo(
    () => ({
      leftRef,
      setLeftRef,
      rightRef,
      setRightRef,
      onToggle,
      setPreview,
      closePan,
      isFullWidth,
      panelDock,
    }),
    [
      closePan,
      isFullWidth,
      leftRef,
      onToggle,
      panelDock,
      rightRef,
      setLeftRef,
      setPreview,
      setRightRef,
    ]
  );

  return (
    <ResizableLayoutContext.Provider value={layoutContextValue}>
      <Group
        orientation={orientation}
        className={cn(
          '[container-type:size] [container-style:height] h-full',
          getGroupDockClass(panelDock),
          className
        )}
        {...props}
      >
        {children}
      </Group>
    </ResizableLayoutContext.Provider>
  );
}

function LeftPnl({ children, className, ...props }) {
  const { setLeftRef, panelDock, isFullWidth } = useContext(ResizableLayoutContext);
  const isVertical = panelDock === 'top' || panelDock === 'bottom';

  return (
    <Panel
      panelRef={setLeftRef}
      defaultSize="100"
      className={cn(
        'h-[100cqh] min-w-0 overflow-auto transition-[flex-basis] duration-200 ease-out motion-reduce:transition-none',
        className
      )}
      minSize={getLeftPanelMinSize({ isFullWidth, isVertical })}
      {...props}
    >
      {children}
    </Panel>
  );
}

function RightPnl({ children, isSelectedAgent, className, keepPixelWidth = false, ...props }) {
  const { rightRef, setRightRef, isFullWidth, panelDock } = useContext(ResizableLayoutContext);
  useEffect(() => {
    if (!rightRef) return;

    if (isSelectedAgent) {
      const { asPercentage, inPixels } = rightRef.getSize();
      const size = asPercentage > 1 ? inPixels : 400;

      rightRef.resize(size ?? 400);
    }
  }, [rightRef, isSelectedAgent]);

  const isVertical = panelDock === 'top' || panelDock === 'bottom';
  // When opted in (agents chat), hold this panel's pixel width as the group
  // shrinks — e.g. when a right-docked sources drawer opens beside it — so the
  // left panel absorbs the change and the chat keeps its width. Skipped while
  // expanded to full width, where the panel must stay relative (100%) so it keeps
  // filling the group on window resize.
  const keepsPixelWidth = keepPixelWidth && !isFullWidth;
  const groupResizeBehavior = keepsPixelWidth ? 'preserve-pixel-size' : 'preserve-relative-size';
  // Hold the chat at its default pixel width as the group shrinks (e.g. when a
  // right-docked sources drawer opens beside it). The 70% cap matches the left
  // panel's 30% floor, so the panels stay adjacent without squeezing the chat's
  // composer controls below their default width.
  const minSize = keepsPixelWidth
    ? '400px'
    : getRightPanelSizeLimit({ isFullWidth, isVertical, type: 'min' });
  const maxSize = keepsPixelWidth
    ? '70%'
    : getRightPanelSizeLimit({ isFullWidth, isVertical, type: 'max' });
  return (
    <Panel
      panelRef={setRightRef}
      defaultSize="0"
      className={cn(
        'h-[100cqh] min-w-0 transition-[flex-basis] duration-200 ease-out motion-reduce:transition-none',
        className
      )}
      minSize={minSize}
      maxSize={maxSize}
      groupResizeBehavior={groupResizeBehavior}
      {...props}
    >
      {children}
    </Panel>
  );
}

ResizableLayout.LeftPanel = LeftPnl;
ResizableLayout.RightPanel = RightPnl;

export { ResizableLayout };

ResizableLayout.propTypes = {
  children: PropTypes.node,
  className: PropTypes.string,
  isSidebarOpen: PropTypes.bool,
  panelDock: PropTypes.oneOf(['right', 'left', 'top', 'bottom']),
};

LeftPnl.propTypes = {
  children: PropTypes.node,
  className: PropTypes.string,
};

RightPnl.propTypes = {
  children: PropTypes.node,
  isSelectedAgent: PropTypes.bool,
  className: PropTypes.string,
  keepPixelWidth: PropTypes.bool,
};
