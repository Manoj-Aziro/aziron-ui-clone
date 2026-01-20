import { ResizableLayoutContext } from '@/hooks/use-resizable-layout';
import { cn } from '@/lib/utils';
import PropTypes from 'prop-types';
import { useCallback, useContext, useEffect, useState } from 'react';
import { Group, Panel, usePanelCallbackRef } from 'react-resizable-panels';

function ResizableLayout({ children, className, ...props }) {
  const [leftRef, setLeftRef] = usePanelCallbackRef();
  const [rightRef, setRightRef] = usePanelCallbackRef();
  const [isFullWidth, setIsFullWidth] = useState(false);

  const onToggle = useCallback(() => {
    if (rightRef.getSize().asPercentage !== 100) {
      setIsFullWidth(true);

      setTimeout(() => {
        rightRef.resize('100%');
        leftRef.resize('0%');
      }, 0);
    } else {
      setIsFullWidth(false);

      setTimeout(() => {
        rightRef.resize('25%');
        leftRef.resize('75%');
      }, 0);
    }
  }, [leftRef, rightRef]);

  const closePan = useCallback(() => {
    setIsFullWidth(false);

    rightRef.resize('25%');
    leftRef.resize('75%');
  }, [leftRef, rightRef]);

  const setPreview = useCallback(() => {
    setIsFullWidth(true);

    setTimeout(() => {
      rightRef.resize('100%');
      leftRef.resize('0%');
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
