/* eslint-env browser */
import { useEffect, useState } from 'react';

function formatElapsed(ms) {
  if (ms == null) return null;
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const m = Math.floor(ms / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${m}m ${s}s`;
}

export function CellStatusTape({ status, startedAt, finishedAt, execCount }) {
  const [now, setNow] = useState(() => performance.now());

  useEffect(() => {
    if (status !== 'running') return undefined;
    let raf = 0;
    const tick = () => {
      setNow(performance.now());
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [status]);

  let dotClass = 'bg-zinc-600';
  let label = '';
  let elapsedMs = null;

  if (status === 'queued') {
    dotClass = 'bg-zinc-500';
    label = 'queued';
  } else if (status === 'running') {
    dotClass = 'bg-yellow-400 animate-pulse';
    label = 'running';
    elapsedMs = startedAt != null ? now - startedAt : null;
  } else if (status === 'success') {
    dotClass = 'bg-emerald-500';
    label = 'done';
    elapsedMs = startedAt != null && finishedAt != null ? finishedAt - startedAt : null;
  } else if (status === 'cancelled') {
    dotClass = 'bg-amber-500';
    label = 'cancelled';
    elapsedMs = startedAt != null && finishedAt != null ? finishedAt - startedAt : null;
  } else if (status === 'error') {
    dotClass = 'bg-red-500';
    label = 'error';
    elapsedMs = startedAt != null && finishedAt != null ? finishedAt - startedAt : null;
  } else {
    return (
      <div className="flex items-center gap-2 shrink-0 w-14 pt-2 pl-1 select-none" aria-hidden>
        <span className="text-[10px] text-zinc-600 font-mono">[ ]</span>
      </div>
    );
  }

  const elapsed = formatElapsed(elapsedMs);

  return (
    <div
      className="flex flex-col items-center gap-1 shrink-0 w-14 pt-2 pl-1 select-none"
      title={`${label}${elapsed ? ` · ${elapsed}` : ''}${execCount ? ` · [${execCount}]` : ''}`}
    >
      <div className="flex items-center gap-1">
        <span className={`inline-block w-1.5 h-1.5 rounded-full ${dotClass}`} />
        <span className="text-[9px] uppercase tracking-wide text-zinc-500 font-medium">
          {label}
        </span>
      </div>
      {execCount != null && (
        <span className="text-[10px] text-zinc-600 font-mono">[{execCount}]</span>
      )}
      {elapsed && (
        <span className="text-[10px] text-zinc-500 font-mono tabular-nums">{elapsed}</span>
      )}
    </div>
  );
}
