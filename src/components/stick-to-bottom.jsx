import { useStickToBottomContext } from '@/hooks/use-stick-to-bottom';
import { cn } from '@/lib/utils';
import {
  CONTAINER_ID,
  getContainerEl,
  getSentinelEl,
  SENTINEL_ID,
  StickToBottomContext,
} from '@/utils/stick-to-bottom-utils';
import { useCallback, useEffect, useMemo, useState } from 'react';

let prevTs = [];

function scrollBtm(now) {
  prevTs.push(now);

  getSentinelEl()?.scrollIntoView({ block: 'end', behavior: 'instant' });
  if (prevTs.length > 50) {
    prevTs = [];
    return;
  }

  window.requestAnimationFrame(scrollBtm);
}

function getIsAtBottom() {
  const scrollContainer = getContainerEl();
  if (!scrollContainer) return true;

  const { scrollTop, scrollHeight, clientHeight } = scrollContainer;
  // If content does not overflow, always at bottom
  if (scrollHeight <= clientHeight + 1) return true;
  // If the difference is less than 2px, treat as at bottom (subpixel/layout rounding)
  if (Math.abs(scrollHeight - clientHeight) < 2) return true;
  const atBottom = scrollTop + clientHeight >= scrollHeight - 10; // 10px threshold
  return atBottom;
}

function StickToBottom({ children, ...props }) {
  const [isAtBottom, setIsAtBottom] = useState(false);

  const scrollToBottom = useCallback(() => {
    const sentinel = getSentinelEl();

    if (!sentinel) return;

    sentinel.scrollIntoView({ block: 'end', behavior: 'smooth' });
    setIsAtBottom(true);
  }, []);

  const context = useMemo(
    () => ({
      scrollToBottom,
      isAtBottom,
      setIsAtBottom,
    }),
    [isAtBottom, scrollToBottom]
  );

  return (
    <StickToBottomContext.Provider value={context}>
      <div {...props}>{children}</div>
    </StickToBottomContext.Provider>
  );
}

function Content({ children, className, status, messages, ...props }) {
  const context = useStickToBottomContext();
  const { setIsAtBottom } = context;

  const handleWheelChange = useCallback(
    (e) => {
      if (e.deltaY < 0) {
        setIsAtBottom(false);
      } else if (e.deltaY > 0) {
        const atBottom = getIsAtBottom();
        setIsAtBottom(atBottom);
      }
    },
    [setIsAtBottom]
  );

  useEffect(() => {
    window.requestAnimationFrame(scrollBtm);
  }, [messages, status]);

  return (
    <div
      style={{
        scrollbarGutter: 'stable both-edges',
      }}
      className={cn(className, 'h-full w-full overflow-y-auto')}
      id={CONTAINER_ID}
      onWheel={handleWheelChange}
    >
      <div {...props}>{typeof children === 'function' ? children(context) : children}</div>

      {/* Sentinel element for IntersectionObserver - tracks bottom visibility */}
      <div id={SENTINEL_ID} className="h-0.5" />
    </div>
  );
}

StickToBottom.Content = Content;

export default StickToBottom;
