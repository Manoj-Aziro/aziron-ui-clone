import { cn } from '@/lib/utils';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

const StickToBottomContext = createContext(null);

const SENTINEL_ID = 'sentinel';
const CONTAINER_ID = 'stick-to-bottom-content';

export function getSentinelEl() {
  return window.document.getElementById(SENTINEL_ID);
}

function getContainerEl() {
  return window.document.getElementById(CONTAINER_ID);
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

function Content({ children, scrollClassName, status, messages, ...props }) {
  const context = useStickToBottomContext();
  const { observer, isAtBottom, setIsAtBottom } = context;

  // Set up IntersectionObserver on the sentinel element
  useEffect(() => {
    const sentinel = getSentinelEl();
    const scrollContainer = getContainerEl();

    if (!sentinel || !scrollContainer) return;

    observer.current = new IntersectionObserver(
      ([entry]) => {
        setIsAtBottom(entry.isIntersecting);

        if (!entry.isIntersecting) {
          window.requestAnimationFrame(() => {
            setTimeout(() => {
              sentinel.scrollIntoView({
                block: 'end',
                behavior: 'instant',
              });
            }, 100);
          });
        }
      },
      {
        root: scrollContainer,
        threshold: 0,
      }
    );

    observer.current.observe(sentinel);

    return () => {
      observer.current.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isAtBottom) return;
    observer.current?.observe(getSentinelEl());
  }, [messages, status, observer, isAtBottom]);

  return (
    <div
      style={{
        scrollbarGutter: 'stable both-edges',
      }}
      className={cn(scrollClassName, 'h-full w-full overflow-y-auto')}
      id={CONTAINER_ID}
      onWheel={(e) => {
        if (e.deltaY < 0) {
          setIsAtBottom(false);
          observer.current?.unobserve(getSentinelEl());
        } else if (e.deltaY > 0 && !isAtBottom) {
          new IntersectionObserver(([entry]) => {
            setIsAtBottom(entry.isIntersecting);
          }).observe(getSentinelEl());
        }
      }}
    >
      <div {...props}>{typeof children === 'function' ? children(context) : children}</div>

      {/* Sentinel element for IntersectionObserver - tracks bottom visibility */}
      <div id={SENTINEL_ID} className="h-1" />
    </div>
  );
}

StickToBottom.Content = Content;
export default StickToBottom;

/**
 * Use this hook inside a <StickToBottom> component to gain access to whether the component is at the bottom of the scrollable area.
 */
export function useStickToBottomContext() {
  const context = useContext(StickToBottomContext);

  if (!context) {
    throw new Error(
      'use-stick-to-bottom component context must be used within a StickToBottom component'
    );
  }

  return context;
}
