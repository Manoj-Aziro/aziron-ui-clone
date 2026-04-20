// Libraries
import PropTypes from 'prop-types';
import { useState, useEffect } from 'react';
import { Brain, ChevronDown, ChevronUp, ChevronRight, Wrench } from 'lucide-react';
import { Streamdown } from 'streamdown';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { code } from '@streamdown/code';
import { useTheme } from 'next-themes';
import { cn } from '@/lib/utils';

// Local imports
import { VITAL_EVENTS_GROUPS } from '../../constants';

/* ── Shared keyframes — identical to reference ─────────────────────────────── */
const TL_KEYFRAMES = `
  @keyframes tlSlideIn  { from{opacity:0;transform:translateY(5px)} to{opacity:1;transform:translateY(0)} }
  @keyframes tlSpin     { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }
  @keyframes rmPulse    { 0%,100%{opacity:.3;transform:scale(.8)} 50%{opacity:1;transform:scale(1)} }
  @keyframes tlPondRing { 0%{transform:scale(.6);opacity:.5} 70%{transform:scale(2.2);opacity:0} 100%{opacity:0} }
  @keyframes tlEllipsis { to { width: 1.1em } }
  .tl-dots { display:inline-block; overflow:hidden; width:0; vertical-align:bottom;
             animation:tlEllipsis 1.2s steps(3,end) infinite; white-space:nowrap; }
`;

/* ── Pondering dot — spinning ✳ with expanding ring ───────────────────────── */
function PonderingDot() {
  return (
    <span className="relative flex items-center justify-center" style={{ width: 20, height: 20 }}>
      <span
        className="absolute inset-0 rounded-full bg-primary opacity-0"
        style={{ animation: 'tlPondRing 1.6s ease-out infinite' }}
      />
      <span
        className="text-[15px] leading-none text-primary flex-shrink-0 relative z-10"
        style={{ animation: 'tlSpin 2.4s linear infinite', display: 'inline-block' }}
      >✳</span>
    </span>
  );
}

/* ── REASONING block ──────────────────────────────────────────────────────── */
function ReasoningBlock({ steps, isStreaming, defaultOpen }) {
  const [expanded, setExpanded] = useState(defaultOpen ?? isStreaming);

  // Build rows: thinking steps + pondering sentinel when streaming
  const rows = isStreaming
    ? [...steps.map((s) => ({ ...s, kind: 'comment' })), { id: '__pondering__', kind: 'pondering' }]
    : steps.map((s) => ({ ...s, kind: 'comment' }));

  // Stagger entrance: 150 ms first item, 300 ms each subsequent — mirrors reference
  const [visibleCount, setVisibleCount] = useState(0);
  useEffect(() => {
    if (visibleCount >= rows.length) return;
    const t = setTimeout(() => setVisibleCount((v) => v + 1), visibleCount === 0 ? 150 : 300);
    return () => clearTimeout(t);
  }, [visibleCount, rows.length]);

  return (
    <div className="w-full">
      <style>{TL_KEYFRAMES}</style>

      {/* Header */}
      <button
        onClick={() => setExpanded((v) => !v)}
        className="flex items-center gap-2 py-2 px-2 mb-1 rounded-md w-full text-left
          cursor-pointer group hover:bg-muted/50 transition-colors"
      >
        <Brain
          size={16}
          className="text-[#6366f1] flex-shrink-0"
          style={isStreaming ? { animation: 'rmPulse 1.5s ease-in-out infinite' } : undefined}
        />
        <span className="text-base font-medium text-foreground">
          Thinking{isStreaming && <span className="tl-dots text-muted-foreground">...</span>}
        </span>
        <span className="ml-auto text-muted-foreground transition-colors">
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </span>
      </button>

      {/* Timeline rows */}
      {expanded && (
        <div className="relative flex flex-col pl-2">
          {rows.slice(0, visibleCount).map((row, i) => {
            const isLast = i === Math.min(visibleCount, rows.length) - 1;
            return (
              <div
                key={row.id}
                className="flex gap-3"
                style={{ animation: 'tlSlideIn 0.28s ease both' }}
              >
                {/* Left: dot + connector */}
                <div
                  className="relative flex flex-col items-center flex-shrink-0"
                  style={{ width: 20 }}
                >
                  <div
                    className="flex items-center justify-center mt-3"
                    style={{ height: 20, zIndex: 1, position: 'relative' }}
                  >
                    {row.kind === 'pondering' ? (
                      <PonderingDot />
                    ) : (
                      <div className="size-2 rounded-full bg-border flex-shrink-0" />
                    )}
                  </div>
                  {!isLast && (
                    <div
                      className="absolute bg-border"
                      style={{ width: 1, top: 32, bottom: -8, left: '50%', transform: 'translateX(-50%)' }}
                    />
                  )}
                </div>

                {/* Right: content */}
                <div className={`flex-1 min-w-0 pt-2.5 ${!isLast ? 'pb-5' : 'pb-1'}`}>
                  {row.kind === 'pondering' ? (
                    <span className="text-xs text-primary italic font-medium">
                      working<span className="tl-dots">...</span>
                    </span>
                  ) : (
                    <p className="text-xs text-muted-foreground leading-5 italic">{row.content}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const JSON_LINE_THRESHOLD = 5;

function CollapsibleCodeBlock({ content, shikiTheme }) {
  const lineCount = content.split('\n').length;
  const isCollapsible = lineCount > JSON_LINE_THRESHOLD + 2;
  const [expanded, setExpanded] = useState(false);

  const headerRow = isCollapsible ? (
    <button
      onClick={() => setExpanded((v) => !v)}
      className="flex items-center justify-between w-full px-3 py-1.5 bg-background border-b border-border hover:bg-muted/40 transition-colors"
    >
      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
        Result
      </span>
      <span className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
        {expanded ? 'Show less' : `Show all ${lineCount} lines`}
        <ChevronDown
          size={12}
          className={cn('transition-transform duration-200', expanded && 'rotate-180')}
        />
      </span>
    </button>
  ) : (
    <div className="flex items-center px-3 py-1.5 bg-background border-b border-border">
      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
        Result
      </span>
    </div>
  );

  return (
    <div>
      {headerRow}
      {(!isCollapsible || expanded) && (
        <div className="bg-muted min-w-0 overflow-x-auto">
          <Streamdown
            plugins={{ code }}
            shikiTheme={shikiTheme}
            className="prose prose-sm max-w-none dark:prose-invert text-[11px]"
          >
            {content}
          </Streamdown>
          {isCollapsible && (
            <button
              onClick={() => setExpanded(false)}
              className="flex items-center justify-between w-full px-3 py-1.5 border-t border-border text-[10px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
            >
              <span>Show less</span>
              <ChevronDown size={12} className="rotate-180" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

CollapsibleCodeBlock.propTypes = {
  content: PropTypes.string.isRequired,
  shikiTheme: PropTypes.array.isRequired,
};

/* ── TOOL_CALL block ──────────────────────────────────────────────────────── */
function ToolCallBlock({ steps, isStreaming, defaultOpen }) {
  const { resolvedTheme } = useTheme();
  const shikiTheme = resolvedTheme?.includes('dark') ? ['dracula'] : ['github-light'];

  const [expanded, setExpanded] = useState(defaultOpen ?? isStreaming);
  const [openIds, setOpenIds] = useState(() => new Set());

  // Stagger entrance — identical cadence to ReasoningBlock
  const [visibleCount, setVisibleCount] = useState(0);
  useEffect(() => {
    if (visibleCount >= steps.length) return;
    const t = setTimeout(() => setVisibleCount((v) => v + 1), visibleCount === 0 ? 150 : 300);
    return () => clearTimeout(t);
  }, [visibleCount, steps.length]);

  const toggle = (id) =>
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="w-full">
      <style>{TL_KEYFRAMES}</style>

      {/* Header */}
      <button
        onClick={() => setExpanded((v) => !v)}
        className="flex items-center gap-2 py-2 px-2 mb-1 rounded-md w-full text-left
          cursor-pointer group hover:bg-muted/50 transition-colors"
      >
        <Wrench
          size={16}
          className="text-warning flex-shrink-0"
          style={isStreaming ? { animation: 'rmPulse 1.8s ease-in-out infinite' } : undefined}
        />
        <span className="text-base font-medium text-foreground">
          Tool Execution{isStreaming && <span className="tl-dots text-muted-foreground">...</span>}
        </span>
        <span className="ml-auto text-muted-foreground transition-colors">
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </span>
      </button>

      {/* Timeline rows */}
      {expanded && (
        <div className="relative flex flex-col pl-2">
          {steps.slice(0, visibleCount).map((step, i) => {
            const isOpen = openIds.has(step.id || i);
            const isLast = i === Math.min(visibleCount, steps.length) - 1;
            const title = step.title || `Step ${i + 1}`;

            const triggerRow = (
              <button
                onClick={() => toggle(step.id || i)}
                className="flex items-center justify-between gap-2 w-full text-left
                  rounded-md -mx-1.5 px-1.5 py-0.5 transition-colors group
                  cursor-pointer hover:bg-muted/50"
              >
                <div className="flex items-baseline gap-2 flex-wrap min-w-0">
                  <span className="text-sm font-medium text-foreground flex-shrink-0">
                    {title}
                  </span>
                </div>
                <span className="flex-shrink-0 text-muted-foreground transition-colors">
                  {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </span>
              </button>
            );

            return (
              <div
                key={step.id || i}
                className="flex gap-3"
                style={{ animation: 'tlSlideIn 0.28s ease both' }}
              >
                {/* Left: dot + connector */}
                <div
                  className="relative flex flex-col items-center flex-shrink-0"
                  style={{ width: 20 }}
                >
                  <div
                    className="flex items-center justify-center mt-3"
                    style={{ height: 20, position: 'relative', zIndex: 1 }}
                  >
                    <div className="size-2 rounded-full bg-border flex-shrink-0" />
                  </div>
                  {!isLast && (
                    <div
                      className="absolute bg-border"
                      style={{ width: 1, top: 32, bottom: -8, left: '50%', transform: 'translateX(-50%)' }}
                    />
                  )}
                </div>

                {/* Right: content */}
                <div className={`flex-1 min-w-0 pt-2.5 ${!isLast ? 'pb-5' : 'pb-1'}`}>
                  {title.length > 50 ? (
                    <Tooltip>
                      <TooltipTrigger asChild>{triggerRow}</TooltipTrigger>
                      <TooltipContent side="top">{title}</TooltipContent>
                    </Tooltip>
                  ) : (
                    triggerRow
                  )}

                  {isOpen && step.content && (
                    <div className="mt-1.5 rounded-md border border-border overflow-hidden">
                      <CollapsibleCodeBlock content={step.content} shikiTheme={shikiTheme} />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ── Public export ────────────────────────────────────────────────────────── */
export function ChatStatusAccordion({
  steps,
  eventType = VITAL_EVENTS_GROUPS.REASONING,
  defaultOpen,
  isStreaming = false,
}) {
  if (!steps || steps.length === 0) return null;

  if (eventType === VITAL_EVENTS_GROUPS.REASONING)
    return <ReasoningBlock steps={steps} isStreaming={isStreaming} defaultOpen={defaultOpen} />;

  return <ToolCallBlock steps={steps} isStreaming={isStreaming} defaultOpen={defaultOpen} />;
}

ChatStatusAccordion.propTypes = {
  steps: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string,
      content: PropTypes.string.isRequired,
      title: PropTypes.string,
    })
  ).isRequired,
  eventType: PropTypes.oneOf(['REASONING', 'TOOL_CALL']),
  defaultOpen: PropTypes.bool,
  isStreaming: PropTypes.bool,
};

ReasoningBlock.propTypes = {
  steps: PropTypes.array.isRequired,
  isStreaming: PropTypes.bool.isRequired,
  defaultOpen: PropTypes.bool,
};

ToolCallBlock.propTypes = {
  steps: PropTypes.array.isRequired,
  isStreaming: PropTypes.bool.isRequired,
  defaultOpen: PropTypes.bool,
};
