import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

const COLLAPSED_LINE_COUNT = 3;

export function NotificationMessage({ message, className }) {
  const messageRef = useRef(null);
  const [isTruncated, setIsTruncated] = useState(false);

  useEffect(() => {
    const element = messageRef.current;

    if (!element) {
      return undefined;
    }

    const measureOverflow = () => {
      const styles = window.getComputedStyle(element);
      const lineHeight = Number.parseFloat(styles.lineHeight);

      if (!Number.isFinite(lineHeight) || lineHeight <= 0) {
        setIsTruncated(false);
        return;
      }

      setIsTruncated(element.scrollHeight > lineHeight * COLLAPSED_LINE_COUNT + 1);
    };

    measureOverflow();

    const resizeObserver = new ResizeObserver(() => {
      measureOverflow();
    });

    resizeObserver.observe(element);
    window.addEventListener('resize', measureOverflow);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', measureOverflow);
    };
  }, [message]);

  return (
    <p
      ref={messageRef}
      className={cn(
        'text-sm leading-5 text-secondary-foreground break-words',
        isTruncated && 'line-clamp-3',
        className
      )}
    >
      {message}
    </p>
  );
}
