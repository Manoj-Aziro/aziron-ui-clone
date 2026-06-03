// Libraries
import PropTypes from 'prop-types';
import { useState, useEffect, useRef } from 'react';
import { useTheme } from 'next-themes';
import { Brain, ChevronDown, ChevronUp, ChevronRight, Wrench } from 'lucide-react';
import { Streamdown } from 'streamdown';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { code } from '@streamdown/code';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  STREAMDOWN_COMPONENTS,
  STREAMDOWN_REHYPE_PLUGINS,
} from '@/components/chat/renderers/streamdownConfig';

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
  .tl-hover:hover { background-color: rgba(128,128,128,0.08); border-radius: 9999px; }
`;

/* ── Pondering dot — spinning ✳ with expanding ring ───────────────────────── */
function PonderingDot({ colorClass = 'primary' }) {
  return (
    <span className="relative flex items-center justify-center" style={{ width: 20, height: 20 }}>
      <span
        className={`absolute inset-0 rounded-full bg-${colorClass} opacity-0`}
        style={{ animation: 'tlPondRing 1.6s ease-out infinite' }}
      />
      <span
        className={`text-[15px] leading-none text-${colorClass} flex-shrink-0 relative z-10`}
        style={{ animation: 'tlSpin 2.4s linear infinite', display: 'inline-block' }}
      >
        ✳
      </span>
    </span>
  );
}

/* ── REASONING block ──────────────────────────────────────────────────────── */
function ReasoningBlock({ steps, isStreaming, defaultOpen }) {
  const [userExpanded, setUserExpanded] = useState(null);
  // Default to expanded while streaming, but respect user interaction
  const expanded =
    userExpanded !== null ? userExpanded : isStreaming ? true : (defaultOpen ?? false);
  const setExpanded = (val) => setUserExpanded(typeof val === 'function' ? val(expanded) : val);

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
        data-testid="chat-status-reasoning-toggle"
        onClick={() => setExpanded((v) => !v)}
        className="flex items-center gap-2 py-2 px-2 -ml-2.5 mb-1 rounded-md w-full text-left
          cursor-pointer tl-hover transition-colors"
      >
        <Brain
          size={16}
          className="flex-shrink-0"
          style={{
            color: 'var(--timeline-thinking)',
            ...(isStreaming && { animation: 'rmPulse 1.5s ease-in-out infinite' }),
          }}
        />
        <span className="text-xs font-medium text-foreground">
          Thinking{isStreaming && <span className="tl-dots text-muted-foreground">...</span>}
        </span>
        <span className="ml-auto text-muted-foreground transition-colors">
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </span>
      </button>

      {/* Timeline rows */}
      {expanded && (
        <div data-testid="chat-status-reasoning-content" className="relative flex flex-col -ml-0.5">
          {rows.slice(0, visibleCount).map((row, i) => {
            const isLast = i === Math.min(visibleCount, rows.length) - 1;
            return (
              <div
                key={row.id}
                data-testid={`chat-status-reasoning-row-${i}`}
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
                      style={{
                        width: 1,
                        top: 32,
                        bottom: -8,
                        left: '50%',
                        transform: 'translateX(-50%)',
                      }}
                    />
                  )}
                </div>

                {/* Right: content */}
                <div className={`flex-1 min-w-0 pt-2.5 ${!isLast ? 'pb-5' : 'pb-4'}`}>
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

function StepContent({ content, shikiTheme, isCollapsible, onCollapse }) {
  const [codeReady, setCodeReady] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.height > 0) {
          setCodeReady(true);
          observer.disconnect();
          return;
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [content]);

  return (
    <>
      <div ref={wrapperRef} className="tl-step-code">
        <Streamdown
          plugins={{ code }}
          rehypePlugins={STREAMDOWN_REHYPE_PLUGINS}
          components={STREAMDOWN_COMPONENTS}
          shikiTheme={shikiTheme}
          className="prose prose-sm max-w-none dark:prose-invert text-[13px] leading-relaxed"
        >
          {content}
        </Streamdown>
      </div>
      {isCollapsible && codeReady && (
        <div className="flex justify-end">
          <button
            onClick={onCollapse}
            className="flex items-center gap-1 text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            Show less
            <ChevronDown size={12} className="rotate-180" />
          </button>
        </div>
      )}
    </>
  );
}

StepContent.propTypes = {
  content: PropTypes.string.isRequired,
  shikiTheme: PropTypes.array.isRequired,
  isCollapsible: PropTypes.bool.isRequired,
  onCollapse: PropTypes.func.isRequired,
};

/* ── TOOL_CALL block ──────────────────────────────────────────────────────── */
function ToolCallBlock({ steps, isStreaming, defaultOpen }) {
  const { resolvedTheme } = useTheme();
  const shikiTheme = resolvedTheme?.includes('dark')
    ? ['github-dark', 'github-dark']
    : ['github-light', 'github-light'];

  const isMobile = useIsMobile();
  const [userExpanded, setUserExpanded] = useState(null);
  // Default to expanded while streaming, but respect user interaction
  const expanded =
    userExpanded !== null ? userExpanded : isStreaming ? true : (defaultOpen ?? false);
  const setExpanded = (val) => setUserExpanded(typeof val === 'function' ? val(expanded) : val);
  const [openState, setOpenState] = useState(() => ({
    userOpenIds: new Set(),
    hasUserInteracted: false,
  }));

  // Compute openIds: default to last step open while streaming, but respect user interactions
  const openIds = (() => {
    if (openState.hasUserInteracted) {
      return openState.userOpenIds;
    }
    if (isStreaming && steps.length > 0) {
      const lastStepId = steps[steps.length - 1].id || steps.length - 1;
      return new Set([lastStepId]);
    }
    return new Set(); // Collapse all after streaming if no user interaction
  })();
  const rowRefs = useRef({});
  const pendingScrollRef = useRef(null);

  // Stagger entrance — identical cadence to ReasoningBlock
  const [visibleCount, setVisibleCount] = useState(0);
  useEffect(() => {
    if (visibleCount >= steps.length) return;
    const t = setTimeout(() => setVisibleCount((v) => v + 1), visibleCount === 0 ? 150 : 300);
    return () => clearTimeout(t);
  }, [visibleCount, steps.length]);

  // Count completed steps (those with content)
  const doneCount = steps.filter((step) => step.content).length;

  const toggle = (id) => {
    setOpenState((prev) => {
      const next = new Set(prev.userOpenIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { userOpenIds: next, hasUserInteracted: true };
    });
  };

  const collapse = (id) => {
    console.log('collapse id', id);
    pendingScrollRef.current = id;
    setOpenState((prev) => {
      const next = new Set(prev.userOpenIds);
      next.delete(id);
      return { userOpenIds: next, hasUserInteracted: true };
    });
  };

  useEffect(() => {
    if (pendingScrollRef.current !== null) {
      rowRefs.current[pendingScrollRef.current]?.scrollIntoView({ block: 'start' });
      pendingScrollRef.current = null;
    }
  });

  return (
    <div className="w-full">
      <style>{TL_KEYFRAMES}</style>

      {/* Header */}
      <button
        data-testid="chat-status-toolcall-toggle"
        onClick={() => setExpanded((v) => !v)}
        className="flex items-center gap-2 py-2 px-2 -ml-2.5 mb-1 rounded-md w-full text-left
          cursor-pointer tl-hover transition-colors"
      >
        <Wrench
          size={16}
          className="text-warning flex-shrink-0"
          style={isStreaming ? { animation: 'rmPulse 1.8s ease-in-out infinite' } : undefined}
        />
        <span className="text-xs font-medium text-foreground">
          Tool Execution{isStreaming && <span className="tl-dots text-muted-foreground">...</span>}
        </span>
        <span
          data-testid="chat-status-toolcall-badge"
          className="ml-auto inline-flex items-center px-1.5 py-0.5 rounded-full bg-warning/10 text-[10px] font-mono tabular-nums"
        >
          <span className="text-warning">{doneCount}</span>
          <span className="text-warning">/</span>
          <span className="text-warning">{steps.length}</span>
        </span>
        <span className="text-muted-foreground transition-colors">
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </span>
      </button>

      {/* Timeline rows */}
      {expanded && (
        <div data-testid="chat-status-toolcall-content" className="relative flex flex-col -ml-0.5">
          {steps.slice(0, visibleCount).map((step, i) => {
            const isOpen = openIds.has(step.id || i);
            const isLast = i === Math.min(visibleCount, steps.length) - 1;
            // Show pondering effect only on the last step when streaming
            const isRunning = isStreaming && isLast;
            const title = step.title || `Step ${i + 1}`;
            const lineCount = step.content ? step.content.split('\n').length : 0;
            const isCollapsible = lineCount > JSON_LINE_THRESHOLD + 2;

            const triggerRow = (
              <button
                data-testid={`chat-status-step-trigger-${i}`}
                onClick={() => toggle(step.id || i)}
                className="flex items-center justify-between gap-2 w-full max-w-full min-w-0 text-left
                  rounded-md -mx-1.5 px-1.5 py-0.5 transition-colors
                  cursor-pointer tl-hover overflow-hidden"
              >
                <div className="flex items-baseline gap-2 min-w-0 flex-1">
                  <span className="text-xs font-medium text-foreground truncate min-w-0">
                    {title}
                  </span>
                  {isRunning && (
                    <span
                      className="inline-flex items-center px-1.5 py-0.5 rounded-full flex-shrink-0
                        text-[10px] font-mono text-warning"
                      style={{
                        animation: 'rmPulse 1.8s ease-in-out infinite',
                        backgroundColor: 'var(--timeline-running-bg)',
                      }}
                    >
                      running
                    </span>
                  )}
                </div>
                <span className="flex items-center gap-1 flex-shrink-0 text-muted-foreground transition-colors whitespace-nowrap">
                  {step.content && isCollapsible && (
                    <span className="text-[10px] font-medium">
                      {isOpen ? 'Show less' : `Show ${lineCount} lines`}
                    </span>
                  )}
                  {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </span>
              </button>
            );

            const stepKey = step.id || i;

            return (
              <div
                key={stepKey}
                ref={(el) => {
                  rowRefs.current[stepKey] = el;
                }}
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
                    {isRunning ? (
                      <span
                        className="relative flex items-center justify-center"
                        style={{ width: 20, height: 20 }}
                      >
                        <span
                          className="absolute inset-0 rounded-full bg-warning opacity-0"
                          style={{ animation: 'tlPondRing 1.6s ease-out infinite' }}
                        />
                        <span
                          className="size-2.5 rounded-full bg-warning relative z-10"
                          style={{ animation: 'rmPulse 1.4s ease-in-out infinite' }}
                        />
                      </span>
                    ) : isOpen ? (
                      <div
                        className="size-2.5 rounded-full bg-warning flex-shrink-0 ring-[3px]"
                        style={{ '--tw-ring-color': 'var(--timeline-running-bg)' }}
                      />
                    ) : (
                      <div className="size-2 rounded-full bg-border flex-shrink-0" />
                    )}
                  </div>
                  {!isLast && (
                    <div
                      className="absolute bg-border"
                      style={{
                        width: 1,
                        top: 32,
                        bottom: -8,
                        left: '50%',
                        transform: 'translateX(-50%)',
                      }}
                    />
                  )}
                </div>

                {/* Right: content */}
                <div className={`flex-1 min-w-0 pt-2.5 ${!isLast ? 'pb-5' : 'pb-4'}`}>
                  {isMobile || title.length > 50 ? (
                    <Tooltip>
                      <TooltipTrigger asChild>{triggerRow}</TooltipTrigger>
                      <TooltipContent side="top">{title}</TooltipContent>
                    </Tooltip>
                  ) : (
                    triggerRow
                  )}

                  {isOpen && step.content && (
                    <div data-testid={`chat-status-step-content-${i}`}>
                      <StepContent
                        content={step.content}
                        shikiTheme={shikiTheme}
                        isCollapsible={isCollapsible}
                        onCollapse={() => collapse(stepKey)}
                      />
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
      content: PropTypes.string,
      title: PropTypes.string,
      eventType: PropTypes.oneOf(['tool_execution_start', 'tool_execution_complete']),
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
