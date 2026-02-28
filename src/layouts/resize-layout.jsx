import { useAgentSidebar } from '@/components/app-layout';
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
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Group, Panel, usePanelCallbackRef } from 'react-resizable-panels';

function ResizableLayout({ children, className, ...props }) {
  const { clearAgentSelection } = useAgentSidebar();
  const [leftRef, setLeftRef] = usePanelCallbackRef();
  const [rightRef, setRightRef] = usePanelCallbackRef();
  const [isFullWidth, setIsFullWidth] = useState(false);
  const timeoutIdsRef = useRef([]);
  const isMountedRef = useRef(true);
  const leftPanelApiRef = useRef(null);
  const rightPanelApiRef = useRef(null);

  const scheduleResize = useCallback((callback, delay = 0) => {
    const timeoutId = window.setTimeout(() => {
      if (!isMountedRef.current) return;
      callback();
    }, delay);
    timeoutIdsRef.current.push(timeoutId);
  }, []);

  const safeResize = useCallback((panelRef, size) => {
    if (!panelRef || typeof panelRef.resize !== 'function') {
      return false;
    }

    try {
      panelRef.resize(size);
      return true;
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('Skipping resize on unmounted panel', error);
      }
      return false;
    }
  }, []);

  const safeResizeWithRetry = useCallback(
    (panelApiRef, size, attempt = 0) => {
      if (!isMountedRef.current) return;
      const didResize = safeResize(panelApiRef.current, size);

      if (!didResize && attempt < 4) {
        scheduleResize(() => safeResizeWithRetry(panelApiRef, size, attempt + 1), 32);
      }
    },
    [safeResize, scheduleResize]
  );

  useEffect(() => {
    leftPanelApiRef.current = leftRef || null;
  }, [leftRef]);

  useEffect(() => {
    rightPanelApiRef.current = rightRef || null;
  }, [rightRef]);

  useEffect(() => {
    function applyChatPanelBehaviour() {
      try {
        const sp = new URLSearchParams(window.location.search);
        const cb = sp.get(AGNT_CHAT_PAN_STAT);
        if (cb === ZERO) {
          clearAgentSelection();
        }
      } catch (e) {
        console.error('Failed to apply chat panel behaviour from URL search params', e);
      }
    }

    // react to back/forward navigation
    window.addEventListener('popstate', applyChatPanelBehaviour);

    // intercept history API changes (pushState/replaceState)
    const origPush = window.history.pushState;
    const origReplace = window.history.replaceState;
    window.history.pushState = function (...args) {
      const ret = origPush.apply(this, args);
      window.dispatchEvent(new Event('locationchange'));
      return ret;
    };
    window.history.replaceState = function (...args) {
      const ret = origReplace.apply(this, args);
      window.dispatchEvent(new Event('locationchange'));
      return ret;
    };

    window.addEventListener('locationchange', applyChatPanelBehaviour);

    return () => {
      isMountedRef.current = false;
      timeoutIdsRef.current.forEach((id) => {
        window.clearTimeout(id);
      });
      timeoutIdsRef.current = [];
      window.removeEventListener('popstate', applyChatPanelBehaviour);
      window.removeEventListener('locationchange', applyChatPanelBehaviour);
      window.history.pushState = origPush;
      window.history.replaceState = origReplace;
    };
  }, [clearAgentSelection]);

  const onToggle = useCallback(() => {
    if (!isFullWidth) {
      setIsFullWidth(true);

      scheduleResize(() => {
        const url = new URL(window.location.href);
        url.searchParams.set(AGNT_CHAT_PAN_STAT, EXP);
        window.history.replaceState(null, '', url.toString());

        safeResizeWithRetry(rightPanelApiRef, EXP);
        safeResizeWithRetry(leftPanelApiRef, ZERO);
      });
    } else {
      setIsFullWidth(false);

      scheduleResize(() => {
        safeResizeWithRetry(rightPanelApiRef, DEF_RIGHT);
        safeResizeWithRetry(leftPanelApiRef, DEF_LEFT);
      });
    }
  }, [isFullWidth, safeResizeWithRetry, scheduleResize]);

  const closePan = useCallback(() => {
    setIsFullWidth(false);

    safeResizeWithRetry(rightPanelApiRef, DEF_RIGHT);
    safeResizeWithRetry(leftPanelApiRef, DEF_LEFT);
  }, [safeResizeWithRetry]);

  const setPreview = useCallback(() => {
    setIsFullWidth(true);

    scheduleResize(() => {
      safeResizeWithRetry(rightPanelApiRef, EXP);
      safeResizeWithRetry(leftPanelApiRef, ZERO);
    }, 1);
  }, [safeResizeWithRetry, scheduleResize]);

  return (
    <ResizableLayoutContext.Provider
      value={{
        leftRef,
        setLeftRef,
        rightRef,
        setRightRef,
        onToggle,
        setPreview,
        closePan,
        isFullWidth,
      }}
    >
      <Group
        orientation="horizontal"
        className={cn('[container-type:size] [container-style:height] h-full', className)}
        {...props}
      >
        {children}
      </Group>
    </ResizableLayoutContext.Provider>
  );
}

function LeftPnl({ children, className, ...props }) {
  const { setLeftRef } = useContext(ResizableLayoutContext);
  return (
    <Panel
      panelRef={setLeftRef}
      defaultSize="100"
      className={cn('h-[100cqh] overflow-auto', className)}
      {...props}
    >
      {children}
    </Panel>
  );
}

function RightPnl({ children, isSelectedAgent, className, ...props }) {
  const { rightRef, setRightRef, isFullWidth } = useContext(ResizableLayoutContext);

  useEffect(() => {
    if (!rightRef) return;

    if (isSelectedAgent) {
      try {
        const { asPercentage, inPixels } = rightRef.getSize();
        const size = asPercentage > 1 ? inPixels : 400;
        rightRef.resize(size ?? 400);
      } catch (error) {
        if (import.meta.env.DEV) {
          console.warn('Skipping right panel resize on unmounted layout', error);
        }
      }
    }
  }, [rightRef, isSelectedAgent]);

  return (
    <Panel
      panelRef={setRightRef}
      defaultSize="0"
      className={cn('h-[100cqh]', className)}
      minSize={400}
      maxSize={isFullWidth ? '100%' : '50%'}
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
};

LeftPnl.propTypes = {
  children: PropTypes.node,
  className: PropTypes.string,
};

RightPnl.propTypes = {
  children: PropTypes.node,
  isSelectedAgent: PropTypes.bool,
  className: PropTypes.string,
};
