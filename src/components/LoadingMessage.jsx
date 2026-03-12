import { useEffect, useState } from 'react';
import { getLoadingMessage } from '@/utils/chat-loading';

export default function LoadingMessage({ userMessageCount = 0 }) {
  const [dots, setDots] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const interval = window.setInterval(() => {
        setDots((prev) => (prev.length < 3 ? prev + '.' : ''));
      }, 500);
      return () => window.clearInterval(interval);
    }
    return undefined;
  }, []);

  return (
    <div className="flex items-center gap-2 text-muted-foreground text-sm font-medium">
      <span>
        {getLoadingMessage(userMessageCount)}
        {dots}
      </span>
    </div>
  );
}
