import { useStickToBottomContext } from '@/hooks/use-stick-to-bottom';
import { cn } from '@/lib/utils';
import {
  CONTAINER_ID,
  getContainerEl,
  getSentinelEl,
  SENTINEL_ID,
  StickToBottomContext,
} from '@/utils/stick-to-bottom-utils';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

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

function StickToBottom({ children, ...props }) {
  const [isAtBottom, setIsAtBottom] = useState(false);
  const observer = useRef(null);

  const scrollToBottom = useCallback(() => {
    const sentinel = getSentinelEl();

    if (!sentinel) return;

    sentinel.scrollIntoView({ block: 'end', behavior: 'smooth' });
    setIsAtBottom(true);
  }, []);

  const context = useMemo(
    () => ({
      scrollToBottom,
      observer,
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
  const { observer, isAtBottom, setIsAtBottom } = context;

  const isAtBottomRef = useRef(isAtBottom);

  const handleWheelChange = useCallback(
    (e) => {
      if (e.deltaY < 0) {
        setIsAtBottom(false);
      } else if (e.deltaY > 0) {
        const scrollContainer = getContainerEl();
        if (!scrollContainer) return;

        const { scrollTop, scrollHeight, clientHeight } = scrollContainer;
        const atBottom = scrollTop + clientHeight >= scrollHeight - 10; // 10px threshold
        setIsAtBottom(atBottom);
      }
    },
    [setIsAtBottom]
  );

  useEffect(() => {
    const sentinel = getSentinelEl();
    const scrollContainer = getContainerEl();
    if (!sentinel || !scrollContainer) return;

    observer.current = new IntersectionObserver(
      ([entry]) => {
        setIsAtBottom(entry.isIntersecting);
        isAtBottomRef.current = entry.isIntersecting;
        entry.target.dataset.intersecting = entry.isIntersecting;
      },
      { root: scrollContainer, threshold: 0 }
    );

    observer.current.observe(sentinel);

    return () => observer.current.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isAtBottom) return;

    window.requestAnimationFrame(scrollBtm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
