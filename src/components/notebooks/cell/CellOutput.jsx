import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, ChevronDown, ChevronRight } from 'lucide-react';
import { sanitizeHTML } from '@/utils';
import { ansiToHtml, stripAnsi } from '@/utils/ansi';
import { parseTraceback } from '@/utils/tracebackParser';

const MAX_INLINE_LINES = 2000;

function ErrorBanner({ traceback, onJumpToLine, onFixWithAI }) {
  const [expanded, setExpanded] = useState(true);
  if (!traceback) return null;

  return (
    <div className="rounded border border-red-500/40 bg-red-950/30 mb-2">
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-red-500/30">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-red-300 hover:text-red-100 transition-colors"
          title={expanded ? 'Collapse' : 'Expand'}
        >
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </button>
        <span className="text-xs font-semibold text-red-300">{traceback.type}</span>
        <span className="text-xs text-red-200/90 truncate flex-1" title={traceback.message}>
          {traceback.message}
        </span>
        {onFixWithAI && (
          <button
            type="button"
            onClick={onFixWithAI}
            className="flex items-center gap-1 px-2 py-0.5 text-[11px] rounded bg-indigo-500/15 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 transition-colors"
            title="Ask AI to fix this error"
          >
            <Sparkles className="h-3 w-3" /> Fix with AI
          </button>
        )}
      </div>
      {expanded && (
        <div className="px-3 py-2 space-y-1">
          {traceback.frames.length > 0 && (
            <div className="space-y-0.5">
              {traceback.frames.map((f, i) => {
                const isUserFrame = /\/tmp\/nb_/.test(f.file);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={isUserFrame && onJumpToLine ? () => onJumpToLine(f.line) : undefined}
                    disabled={!isUserFrame || !onJumpToLine}
                    className={`block text-left text-[11px] font-mono w-full truncate ${
                      isUserFrame
                        ? 'text-red-300 hover:text-red-100 cursor-pointer hover:underline'
                        : 'text-red-400/60 cursor-default'
                    }`}
                    title={`${f.file}:${f.line}${f.func ? ` in ${f.func}` : ''}`}
                  >
                    {isUserFrame ? '→ ' : '  '}line {f.line}
                    {f.func ? ` in ${f.func}` : ''}{' '}
                    <span className="text-red-500/70">— {f.file.replace(/^.*\//, '')}</span>
                  </button>
                );
              })}
            </div>
          )}
          <pre className="text-[11px] font-mono text-red-200/80 whitespace-pre-wrap m-0 mt-1 leading-relaxed">
            {stripAnsi(traceback.raw)}
          </pre>
        </div>
      )}
    </div>
  );
}

function StreamLines({ lines }) {
  const html = useMemo(() => {
    const slice = lines.length > MAX_INLINE_LINES ? lines.slice(-MAX_INLINE_LINES) : lines;
    const truncated = lines.length > MAX_INLINE_LINES;
    const body = slice.map((l) => ansiToHtml(l)).join('\n');
    return truncated
      ? `<span style="color:#fbbf24">… ${lines.length - MAX_INLINE_LINES} earlier lines hidden …</span>\n${body}`
      : body;
  }, [lines]);

  return (
    <pre
      className="text-emerald-400 text-xs font-mono whitespace-pre-wrap leading-relaxed m-0"
      dangerouslySetInnerHTML={{
        __html: sanitizeHTML(html) || '<span style="color:#71717a">(no output)</span>',
      }}
    />
  );
}

export function CellOutput({ output, running, onJumpToLine, onFixWithAI }) {
  const containerRef = useRef(null);
  const userScrolledUp = useRef(false);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    userScrolledUp.current = dist > 60;
  }, []);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el || userScrolledUp.current) return;
    el.scrollTop = el.scrollHeight;
  }, [output?.logs?.length]);

  useLayoutEffect(() => {
    if (!output?.logs?.length) userScrolledUp.current = false;
  }, [output?.startedAt]);

  if (!output && !running) return null;

  const lines = output?.logs ?? [];
  const traceback = output?.status === 'error' ? parseTraceback(lines.join('\n')) : null;

  return (
    <div className="border-t border-zinc-800 bg-[#0a0a0a] px-4 py-2.5">
      <div className="flex items-center gap-2 mb-1.5">
        <span className="text-[10px] text-zinc-500 uppercase tracking-widest font-semibold">
          Output
        </span>
        {running && !output?.status && (
          <span className="flex items-center gap-1 text-[10px] text-yellow-400">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-yellow-400 animate-pulse" />
            streaming
          </span>
        )}
      </div>

      {traceback && (
        <ErrorBanner
          traceback={traceback}
          onJumpToLine={onJumpToLine}
          onFixWithAI={onFixWithAI ? () => onFixWithAI(traceback) : null}
        />
      )}

      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="overflow-y-auto max-h-72"
        style={{ scrollbarGutter: 'stable' }}
      >
        <StreamLines lines={lines} />
      </div>
    </div>
  );
}
