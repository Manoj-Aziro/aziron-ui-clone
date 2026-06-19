/* eslint-env browser */
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';

function formatElapsed(ms) {
  if (ms == null || ms < 0) return '0.0s';
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const m = Math.floor(ms / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${m}m ${s}s`;
}

export function RunProgressBar({ running, currentIndex, total, startedAt, onScrollToCell }) {
  const [now, setNow] = useState(() => performance.now());

  useEffect(() => {
    if (!running) return undefined;
    let raf = 0;
    const tick = () => {
      setNow(performance.now());
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  if (!running) return null;

  const elapsed = startedAt != null ? formatElapsed(now - startedAt) : null;
  const idx = currentIndex != null ? currentIndex + 1 : null;

  return (
    <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-500/15 border border-blue-300 dark:border-blue-500/40 shadow-sm">
      <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 dark:text-blue-300 shrink-0" />
      <button
        type="button"
        onClick={onScrollToCell}
        disabled={!onScrollToCell || idx == null}
        className="text-xs font-semibold text-blue-700 dark:text-blue-100 hover:text-blue-900 dark:hover:text-white transition-colors disabled:cursor-default"
        title={onScrollToCell ? 'Scroll to running cell' : ''}
      >
        {idx != null && total != null ? (
          <>
            Running cell <span className="font-mono">{idx}</span>
            <span className="text-blue-500 dark:text-blue-300"> / {total}</span>
          </>
        ) : (
          'Running…'
        )}
      </button>
      {elapsed && (
        <span className="text-xs font-mono tabular-nums text-blue-700 dark:text-blue-200">
          · {elapsed}
        </span>
      )}
    </div>
  );
}
