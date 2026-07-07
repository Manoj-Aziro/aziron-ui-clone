import { useStickToBottomContext } from '@/hooks/use-stick-to-bottom';
import { useCallback, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function ScrollToBottom({ className, status, messages, ...props }) {
  const { isAtBottom, scrollToBottom } = useStickToBottomContext();
  const [showButton, setShowButton] = useState(false);

  const updateShowButton = useCallback(() => {
    if (status === 'loading' || status === 'streaming' || messages.length === 0) {
      setShowButton(false);
      return;
    }

    const container = document.getElementById('stick-to-bottom-content');
    if (!container) {
      setShowButton(false);
      return;
    }

    const { scrollHeight, clientHeight } = container;
    setShowButton(scrollHeight > clientHeight + 1 && !isAtBottom);
  }, [isAtBottom, messages.length, status]);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(updateShowButton);
    return () => window.cancelAnimationFrame(rafId);
  }, [updateShowButton]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onResize = () => updateShowButton();
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
    };
  }, [updateShowButton]);

  if (status === 'loading' || status === 'streaming') return null;

  if (messages.length === 0) return null;

  return (
    showButton && (
      <Button
        variant="primary"
        className={cn(
          className,
          'h-8 w-8 rounded-full opacity-50 flex items-center justify-center absolute left-[50%] translate-x-[-50%] z-50 -top-8'
        )}
        onClick={scrollToBottom}
        {...props}
      >
        <ChevronDown />
      </Button>
    )
  );
}
