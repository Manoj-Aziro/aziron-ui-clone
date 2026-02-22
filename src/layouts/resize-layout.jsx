import { useAgentSidebar } from '@/components/app-layout';
import {
  AGENT_ID,
  AGNT_CHAT_PAN_STAT,
  DEF_LEFT,
  DEF_RIGHT,
  EXP,
  PAR,
  ZERO,
} from '@/constants/sidebar-left-constant';
import { ResizableLayoutContext } from '@/hooks/use-resizable-layout';
import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';
import { useCallback, useContext, useEffect, useState } from 'react';
import { Group, Panel, usePanelCallbackRef } from 'react-resizable-panels';
import { useSearchParams } from 'react-router-dom';

function ResizableLayout({ children, className, ...props }) {
  const [searchParams, setSearchParams] = useSearchParams();

  const { clearAgentSelection } = useAgentSidebar();

  const [leftRef, setLeftRef] = usePanelCallbackRef();
  const [rightRef, setRightRef] = usePanelCallbackRef();

  const [isFullWidth, setIsFullWidth] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    const cb = url.searchParams.get(AGNT_CHAT_PAN_STAT);

    let timer;
    function applyChatPanelBehaviour() {
      try {
        if (cb === ZERO) {
          clearAgentSelection();
        } else if (cb === EXP) {
          setIsFullWidth(true);

          // Without setTimeout, resize wouldn't update.
          timer = setTimeout(() => {
            rightRef.resize(EXP);
            leftRef.resize(ZERO);
          }, 0);
        }
      } catch (e) {
        console.error('Failed to apply chat panel behaviour from URL search params', e);
      }
    }

    applyChatPanelBehaviour();

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [clearAgentSelection, rightRef, leftRef, searchParams]);

  const onToggle = useCallback(() => {
    if (!isFullWidth) {
      setIsFullWidth(true);

      // Without setTimeout, resize wouldn't update.
      setTimeout(() => {
        rightRef.resize(EXP);
        leftRef.resize(ZERO);

        searchParams.set(AGNT_CHAT_PAN_STAT, EXP);
        setSearchParams(searchParams, { replace: true });
      }, 0);
    } else {
      setIsFullWidth(false);

      // Without setTimeout, resize wouldn't update.
      setTimeout(() => {
        rightRef.resize(DEF_RIGHT);
        leftRef.resize(DEF_LEFT);

        searchParams.set(AGNT_CHAT_PAN_STAT, PAR);
        setSearchParams(searchParams, { replace: true });
      }, 0);
    }
  }, [leftRef, rightRef, isFullWidth, searchParams, setSearchParams]);

  const closePan = useCallback(() => {
    setIsFullWidth(false);

    rightRef.resize(DEF_RIGHT);
    leftRef.resize(DEF_LEFT);

    searchParams.set(AGNT_CHAT_PAN_STAT, ZERO);
    searchParams.delete(AGENT_ID);
    setSearchParams(searchParams, { replace: true });
  }, [leftRef, rightRef, searchParams, setSearchParams]);

  const setPreview = useCallback(() => {
    setIsFullWidth(true);

    // Without setTimeout, resize wouldn't update.
    setTimeout(() => {
      rightRef.resize(EXP);
      leftRef.resize(ZERO);
    }, 1);
  }, [leftRef, rightRef]);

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
      const { asPercentage, inPixels } = rightRef.getSize();
      const size = asPercentage > 1 ? inPixels : 400;

      rightRef.resize(size ?? 400);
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
