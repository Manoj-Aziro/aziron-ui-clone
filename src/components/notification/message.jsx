import { useEffect, useRef, useState } from 'react';
import { Streamdown } from 'streamdown';
import { code } from '@streamdown/code';
import { useTheme } from 'next-themes';
import PropTypes from 'prop-types';
import { cn } from '@/lib/utils';

const COLLAPSED_LINE_COUNT = 3;

export function NotificationMessage({ message, className }) {
  const messageRef = useRef(null);
  const [isTruncated, setIsTruncated] = useState(false);
  const { resolvedTheme } = useTheme();
  const shikiTheme = resolvedTheme?.includes('dark') ? ['dracula'] : ['github-light'];

  useEffect(() => {
    const element = messageRef.current;
    const browserWindow = globalThis.window;

    if (!element || !browserWindow) {
      return undefined;
    }

    const measureOverflow = () => {
      const styles = browserWindow.getComputedStyle(element);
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
    browserWindow.addEventListener('resize', measureOverflow);

    return () => {
      resizeObserver.disconnect();
      browserWindow.removeEventListener('resize', measureOverflow);
    };
  }, [message]);

  return (
    <div
      ref={messageRef}
      className={cn(
        'text-sm leading-5 text-secondary-foreground break-words',
        isTruncated && 'line-clamp-3',
        className
      )}
    >
      <Streamdown
        className={cn(
          'prose prose-sm max-w-none text-inherit dark:prose-invert',
          'prose-p:my-0 prose-headings:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0',
          'prose-pre:my-1 prose-pre:max-w-full prose-pre:overflow-x-auto',
          'prose-p:text-inherit prose-headings:text-inherit prose-strong:text-inherit',
          'prose-li:text-inherit prose-code:text-inherit prose-a:text-inherit'
        )}
        plugins={{
          code,
        }}
        shikiTheme={shikiTheme}
      >
        {message}
      </Streamdown>
    </div>
  );
}

NotificationMessage.propTypes = {
  message: PropTypes.string.isRequired,
  className: PropTypes.string,
};
