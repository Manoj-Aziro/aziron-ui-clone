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
import { useCallback, useContext, useEffect, useState } from 'react';
import { Group, Panel, usePanelCallbackRef } from 'react-resizable-panels';

import { selectPanelDock } from '@/redux/slices/flowBuilderSlice';
import { useAppSelector } from '@/hooks/useRedux';

function ResizableLayout({ children, className, ...props }) {
  const { clearAgentSelection } = useAgentSidebar();
  const [leftRef, setLeftRef] = usePanelCallbackRef();
  const [rightRef, setRightRef] = usePanelCallbackRef();
  const [isFullWidth, setIsFullWidth] = useState(false);
  const panelDock = useAppSelector(selectPanelDock);
  const orientation = panelDock === 'top' || panelDock === 'bottom' ? 'vertical' : 'horizontal';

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
      window.removeEventListener('popstate', applyChatPanelBehaviour);
      window.removeEventListener('locationchange', applyChatPanelBehaviour);
      window.history.pushState = origPush;
      window.history.replaceState = origReplace;
    };
  }, [clearAgentSelection]);

  const onToggle = useCallback(() => {
    if (rightRef.getSize().asPercentage !== 100) {
      setIsFullWidth(true);

      setTimeout(() => {
        const url = new URL(window.location.href);
        url.searchParams.set(AGNT_CHAT_PAN_STAT, EXP);
        window.history.replaceState(null, '', url.toString());

        rightRef.resize(EXP);
        leftRef.resize(ZERO);
      }, 0);
    } else {
      setIsFullWidth(false);

      setTimeout(() => {
        rightRef.resize(DEF_RIGHT);
        leftRef.resize(DEF_LEFT);
      }, 0);
    }
  }, [leftRef, rightRef]);

  const closePan = useCallback(() => {
    setIsFullWidth(false);

    rightRef.resize(DEF_RIGHT);
    leftRef.resize(DEF_LEFT);
  }, [leftRef, rightRef]);

  const setPreview = useCallback(() => {
    setIsFullWidth(true);

    setTimeout(() => {
      rightRef.resize(EXP);
      leftRef.resize(ZERO);
    }, 1);
  }, [leftRef, rightRef]);

  // FLOAT MODE
  if (panelDock === 'float') {
    return <div className="relative h-full w-full">{children}</div>;
  }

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
        panelDock,
      }}
    >
      <Group
        orientation={orientation}
        className={cn(
          '[container-type:size] [container-style:height] h-full',
          panelDock === 'left'
            ? '!flex-row-reverse'
            : panelDock === 'top'
              ? '!flex-col-reverse'
              : '',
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
  const { setLeftRef, panelDock } = useContext(ResizableLayoutContext);
  const isReverse = panelDock === 'left' || panelDock === 'top';
  const isVertical = panelDock === 'left' || panelDock === 'right';
  return (
    <Panel
      panelRef={setLeftRef}
      defaultSize="100"
      className={cn(
        'h-[100cqh] overflow-auto transition-[flex-basis] duration-200 ease-out motion-reduce:transition-none',
        className
      )}
      style={isReverse ? { order: 2 } : undefined}
      minSize={isVertical ? '40%' : '50%'}
      {...props}
    >
      {children}
    </Panel>
  );
}

function RightPnl({ children, isSelectedAgent, className, ...props }) {
  const { rightRef, setRightRef, isFullWidth, panelDock } = useContext(ResizableLayoutContext);

  useEffect(() => {
    if (!rightRef) return;

    if (isSelectedAgent) {
      const { asPercentage, inPixels } = rightRef.getSize();
      const size = asPercentage > 1 ? inPixels : 400;

      rightRef.resize(size ?? 400);
    }
  }, [rightRef, isSelectedAgent]);

  const isVertical = panelDock === 'left' || panelDock === 'right';
  const isReverse = panelDock === 'left' || panelDock === 'top';

  return (
    <Panel
      panelRef={setRightRef}
      defaultSize="0"
      className={cn(
        'h-[100cqh] transition-[flex-basis] duration-200 ease-out motion-reduce:transition-none',
        className
      )}
      style={isReverse ? { order: 1 } : undefined}
      minSize={isVertical ? '30%' : '50%'}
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
