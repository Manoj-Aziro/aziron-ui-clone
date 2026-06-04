import { useStickToBottomContext } from '@/hooks/use-stick-to-bottom';
import { cn } from '@/lib/utils';
import {
  CONTAINER_ID,
  getContainerEl,
  getSentinelEl,
  SENTINEL_ID,
  StickToBottomContext,
} from '@/utils/stick-to-bottom-utils';
import { useCallback, useEffect, useMemo, useState, useRef } from 'react';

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
  const [isAtBottom, setIsAtBottom] = useState(true);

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

function Content({ children, className, status: _status, messages, ...props }) {
  const context = useStickToBottomContext();
  const { isAtBottom, setIsAtBottom } = context;
  const lastMessageRef = useRef(messages?.[messages.length - 1]?.id);
  const hoverPausedRef = useRef(false);

  const handleWheelChange = useCallback(
    (e) => {
      if (e.deltaY < 0) {
        setIsAtBottom(false);
        hoverPausedRef.current = true;
      } else if (e.deltaY > 0) {
        const atBottom = getIsAtBottom();
        setIsAtBottom(atBottom);
        if (atBottom) hoverPausedRef.current = false;
      }
    },
    [setIsAtBottom]
  );

  const handleMouseEnter = useCallback(() => {
    const atBottom = getIsAtBottom();
    hoverPausedRef.current = !atBottom;
    setIsAtBottom(atBottom);
  }, [setIsAtBottom]);

  const handleMouseLeave = useCallback(() => {
    const atBottom = getIsAtBottom();
    hoverPausedRef.current = !atBottom;
    setIsAtBottom(atBottom);
  }, [setIsAtBottom]);

  const handlePointerDown = useCallback(() => {
    const atBottom = getIsAtBottom();
    hoverPausedRef.current = !atBottom;
    setIsAtBottom(atBottom);
  }, [setIsAtBottom]);

  const handleScroll = useCallback(() => {
    const atBottom = getIsAtBottom();
    hoverPausedRef.current = !atBottom;
    setIsAtBottom(atBottom);
  }, [setIsAtBottom]);

  useEffect(() => {
    getSentinelEl()?.scrollIntoView({ block: 'end', behavior: 'instant' });
    setIsAtBottom(true);
  }, [setIsAtBottom]);

  // Keep scroll at bottom when content resizes (e.g. typing effect)
  useEffect(() => {
    const container = getContainerEl();
    if (!container || !container.firstElementChild) return;

    const observer = new ResizeObserver(() => {
      if (isAtBottom && !hoverPausedRef.current) {
        getSentinelEl()?.scrollIntoView({ block: 'end', behavior: 'instant' });
      } else if (hoverPausedRef.current) {
        setIsAtBottom(getIsAtBottom());
      }
    });

    observer.observe(container.firstElementChild);
    return () => observer.disconnect();
  }, [isAtBottom, setIsAtBottom]);

  // Handle new messages arriving
  useEffect(() => {
    const lastMsg = messages?.[messages.length - 1];
    if (lastMsg && lastMsg.id !== lastMessageRef.current) {
      lastMessageRef.current = lastMsg.id;
      // If user sent a message, or we are already at bottom, scroll down for the new message
      const shouldAutoScroll =
        (lastMsg.sender === 'user' || lastMsg.role === 'user' || isAtBottom) &&
        !hoverPausedRef.current;
      if (shouldAutoScroll) {
        getSentinelEl()?.scrollIntoView({ block: 'end', behavior: 'smooth' });
        setIsAtBottom(true);
      } else if (hoverPausedRef.current) {
        setIsAtBottom(getIsAtBottom());
      }
    }
  }, [messages, isAtBottom, setIsAtBottom]);

  return (
    <div
      style={{
        scrollbarGutter: 'stable both-edges',
      }}
      className={cn(className, 'h-full w-full overflow-y-auto')}
      id={CONTAINER_ID}
      onWheel={handleWheelChange}
      onScroll={handleScroll}
      onPointerDown={handlePointerDown}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div {...props}>{typeof children === 'function' ? children(context) : children}</div>

      {/* Sentinel element for IntersectionObserver - tracks bottom visibility */}
      <div id={SENTINEL_ID} className="h-0.5" />
    </div>
  );
}

StickToBottom.Content = Content;

export default StickToBottom;
