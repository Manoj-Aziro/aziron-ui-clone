import { ResizableLayoutContext } from '@/hooks/use-resizable-layout';
import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';
import { useCallback, useContext, useEffect } from 'react';
import { Group, Panel, usePanelCallbackRef } from 'react-resizable-panels';

export const RIGHT_PANEL_MIN_WIDTH = 400;
function ResizableLayout({ children, className, ...props }) {
  const [leftRef, setLeftRef] = usePanelCallbackRef();
  const [rightRef, setRightRef] = usePanelCallbackRef();

  const onToggle = useCallback(() => {
    if (rightRef.getSize().asPercentage !== 100) {
      rightRef.resize('100%');
      leftRef.resize('0%');
    } else {
      rightRef.resize('25%');
      leftRef.resize('75%');
    }
  }, [leftRef, rightRef]);

  const closePan = useCallback(() => {
    rightRef.resize('25%');
    leftRef.resize('75%');
  }, [leftRef, rightRef]);

  const setPreview = useCallback(() => {
    rightRef.resize('100%');
    leftRef.resize('0%');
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
      }}
    >
      <Group
        direction="horizontal"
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
  const { rightRef, setRightRef } = useContext(ResizableLayoutContext);

  useEffect(() => {
    if (!rightRef) return;

    if (isSelectedAgent) {
      const { asPercentage, inPixels } = rightRef.getSize();
      const size = asPercentage > 1 ? inPixels : RIGHT_PANEL_MIN_WIDTH;

      rightRef.resize(size ?? RIGHT_PANEL_MIN_WIDTH);
    }
  }, [rightRef, isSelectedAgent]);

  return (
    <Panel
      panelRef={setRightRef}
      defaultSize="0"
      className={cn('h-[100cqh]', className)}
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
