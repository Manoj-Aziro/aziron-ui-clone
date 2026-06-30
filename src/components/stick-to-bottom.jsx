import { useStickToBottomContext } from '@/hooks/use-stick-to-bottom';
import { cn } from '@/lib/utils';
import {
  CONTAINER_ID,
  getContainerEl,
  getSentinelEl,
  SENTINEL_ID,
  StickToBottomContext,
} from '@/utils/stick-to-bottom-utils';
import PropTypes from 'prop-types';
import { useCallback, useEffect, useMemo, useState, useRef } from 'react';

const messageStepShape = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  status: PropTypes.string,
  content: PropTypes.string,
});

const messageShape = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  model: PropTypes.string,
  data: PropTypes.string,
  sender: PropTypes.string,
  role: PropTypes.string,
  metadata: PropTypes.shape({
    timestamp: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    steps: PropTypes.arrayOf(messageStepShape),
  }),
});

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

function getMessageScrollSignature(messages = [], followKey = '') {
  const lastMsg = messages.at(-1);
  if (!lastMsg) return `empty|${followKey}`;

  const steps = Array.isArray(lastMsg?.metadata?.steps) ? lastMsg.metadata.steps : [];
  const lastStep = steps.at(-1) || null;
  return [
    messages.length,
    lastMsg.id || '',
    lastMsg.model || '',
    lastMsg.data?.length || 0,
    lastMsg.metadata?.timestamp || '',
    steps.length,
    lastStep?.id || '',
    lastStep?.status || '',
    lastStep?.content?.length || 0,
    followKey,
  ].join('|');
}

function StickToBottom({ children, ...props }) {
  const [isAtBottom, setIsAtBottom] = useState(true);
  const programmaticScrollRef = useRef(false);
  const programmaticScrollTimeoutRef = useRef(null);

  const scrollToBottom = useCallback((options = {}) => {
    const sentinel = getSentinelEl();

    if (!sentinel) return;

    const behavior = typeof options?.behavior === 'string' ? options.behavior : 'smooth';
    programmaticScrollRef.current = true;
    if (programmaticScrollTimeoutRef.current) {
      globalThis.clearTimeout(programmaticScrollTimeoutRef.current);
    }
    sentinel.scrollIntoView({ block: 'end', behavior });
    setIsAtBottom(true);
    programmaticScrollTimeoutRef.current = globalThis.setTimeout(
      () => {
        programmaticScrollRef.current = false;
      },
      behavior === 'smooth' ? 900 : 80
    );
  }, []);

  useEffect(
    () => () => {
      if (programmaticScrollTimeoutRef.current) {
        globalThis.clearTimeout(programmaticScrollTimeoutRef.current);
      }
    },
    []
  );

  const context = useMemo(
    () => ({
      scrollToBottom,
      isAtBottom,
      setIsAtBottom,
      programmaticScrollRef,
    }),
    [isAtBottom, scrollToBottom]
  );

  return (
    <StickToBottomContext.Provider value={context}>
      <div {...props}>{children}</div>
    </StickToBottomContext.Provider>
  );
}
StickToBottom.propTypes = {
  children: PropTypes.node,
};

function Content({ children, className, status: _status, messages, followKey = '', ...props }) {
  const context = useStickToBottomContext();
  const { isAtBottom, setIsAtBottom, scrollToBottom, programmaticScrollRef } = context;
  const lastMessageSignatureRef = useRef(getMessageScrollSignature(messages, followKey));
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
    if (programmaticScrollRef.current) {
      if (hoverPausedRef.current) {
        if (atBottom) {
          programmaticScrollRef.current = false;
          hoverPausedRef.current = false;
        }
        setIsAtBottom(atBottom);
        return;
      }
      if (atBottom) {
        programmaticScrollRef.current = false;
        hoverPausedRef.current = false;
      }
      setIsAtBottom(true);
      return;
    }
    hoverPausedRef.current = !atBottom;
    setIsAtBottom(atBottom);
  }, [programmaticScrollRef, setIsAtBottom]);

  useEffect(() => {
    scrollToBottom({ behavior: 'instant' });
  }, [scrollToBottom]);

  // Keep scroll at bottom when content resizes (e.g. typing effect)
  useEffect(() => {
    const container = getContainerEl();
    if (!container?.firstElementChild) return;

    const observer = new ResizeObserver(() => {
      if (isAtBottom && !hoverPausedRef.current) {
        scrollToBottom({ behavior: 'instant' });
      } else if (hoverPausedRef.current) {
        setIsAtBottom(getIsAtBottom());
      }
    });

    observer.observe(container.firstElementChild);
    return () => observer.disconnect();
  }, [isAtBottom, scrollToBottom, setIsAtBottom]);

  // Handle new messages arriving
  useEffect(() => {
    const lastMsg = messages?.at(-1);
    const messageSignature = getMessageScrollSignature(messages, followKey);
    if (lastMsg && messageSignature !== lastMessageSignatureRef.current) {
      lastMessageSignatureRef.current = messageSignature;
      // If user sent a message, or we are already at bottom, scroll down for the new message
      const shouldAutoScroll =
        (lastMsg.sender === 'user' || lastMsg.role === 'user' || isAtBottom) &&
        !hoverPausedRef.current;
      if (shouldAutoScroll) {
        scrollToBottom({ behavior: 'smooth' });
      } else if (hoverPausedRef.current) {
        setIsAtBottom(getIsAtBottom());
      }
    }
  }, [messages, followKey, isAtBottom, scrollToBottom, setIsAtBottom]);

  return (
    <div
      style={{
        scrollbarGutter: 'stable both-edges',
      }}
      className={cn(className, 'h-full w-full overflow-y-auto')}
      id={CONTAINER_ID}
      role="region"
      aria-label="Conversation messages"
      tabIndex={0}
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
Content.propTypes = {
  children: PropTypes.oneOfType([PropTypes.node, PropTypes.func]),
  className: PropTypes.string,
  status: PropTypes.string,
  messages: PropTypes.arrayOf(messageShape),
  followKey: PropTypes.string,
};

StickToBottom.Content = Content;

export default StickToBottom;
