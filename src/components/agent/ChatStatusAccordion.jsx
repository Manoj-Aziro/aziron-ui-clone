// Libraries
import PropTypes from 'prop-types';
import { useState, useEffect, useRef } from 'react';
import { useTheme } from 'next-themes';

import { eventBus } from '@/lib/eventBus';
import {
  Activity,
  Bell,
  Boxes,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Circle,
  Code2,
  Cpu,
  FilePlus,
  FileSearch,
  Flag,
  FolderTree,
  Hourglass,
  ListChecks,
  PencilLine,
  Play,
  PlayCircle,
  RotateCcw,
  ScrollText,
  Search,
  ShieldAlert,
  Sparkles,
  Terminal,
  Wrench,
  XCircle,
} from 'lucide-react';
import { Streamdown } from 'streamdown';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { code } from '@streamdown/code';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  STREAMDOWN_COMPONENTS,
  STREAMDOWN_REHYPE_PLUGINS,
} from '@/components/chat/renderers/streamdownConfig';
import HumanApprovalCard from '@/components/agent/HumanApprovalCard';
import {
  PulseEditCards,
  PulseDetailList,
  PulseFileList,
  PulsePlanCard,
  PulsePlanCollapsed,
  PulseRawJson,
  PulseThoughtList,
} from '@/components/pulse/PulseToolCard';
import { FlowExecutionPayloadSections } from '@/components/flow/FlowExecutionPayloadSections';
import { FlowTileIcon } from '@/components/icons/flow-tile-icon';
import { resolveExecutionPayloadSections } from '@/utils/flow-execution-payload';
import gearGif from '@/assets/gif/gear.gif';
import botGif from '@/assets/gif/bot.gif';
import clockTimeGif from '@/assets/gif/clock-time.gif';

// Local imports
import { VITAL_EVENTS_GROUPS } from '../../constants';
import { useSmoothReveal } from '@/hooks/useSmoothReveal';

/* ── Smooth text component ────────────────────────────────────────────────── */
function SmoothText({ content, isStreaming }) {
  const revealedContent = useSmoothReveal(content, isStreaming);
  return (
    <p className="text-xs leading-5 text-foreground/80 dark:text-foreground/75 italic">
      {revealedContent}
    </p>
  );
}

/* ── Shared keyframes — identical to reference ─────────────────────────────── */
const TL_KEYFRAMES = `
  @keyframes tlSlideIn  { from{opacity:0;transform:translateY(5px)} to{opacity:1;transform:translateY(0)} }
  @keyframes tlSpin     { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }
  @keyframes rmPulse    { 0%,100%{opacity:.3;transform:scale(.8)} 50%{opacity:1;transform:scale(1)} }
  @keyframes tlPondRing { 0%{transform:scale(.6);opacity:.5} 70%{transform:scale(2.2);opacity:0} 100%{opacity:0} }
  @keyframes tlSoftGlow { 0%,100%{opacity:.45;transform:scale(.92)} 50%{opacity:.9;transform:scale(1.08)} }
  @keyframes tlSpark    { 0%,100%{transform:scale(.95) rotate(-8deg)} 50%{transform:scale(1.08) rotate(8deg)} }
  @keyframes tlRingHold { 0%,100%{box-shadow:0 0 0 2px rgba(245,158,11,.18)} 50%{box-shadow:0 0 0 5px rgba(245,158,11,.08)} }
  @keyframes tlAgentFloat { 0%,100%{transform:translateY(0) scale(1)} 50%{transform:translateY(-1px) scale(1.08)} }
  @keyframes tlCodeBreathe { 0%,100%{box-shadow:0 0 0 1px rgba(6,182,212,.14);opacity:.82} 50%{box-shadow:0 0 0 5px rgba(6,182,212,.06);opacity:1} }
  @keyframes tlNotifyPing { 0%{transform:scale(.7);opacity:.65} 75%{transform:scale(1.95);opacity:0} 100%{opacity:0} }
  @keyframes tlApprovalFocus { 0%,100%{transform:scale(.92);opacity:.55} 50%{transform:scale(1.16);opacity:.9} }
  @keyframes tlSparkBlink { 0%,100%{opacity:.35;transform:scale(.7)} 45%{opacity:1;transform:scale(1.25)} }
  @keyframes tlConnectorFlowDown { from { background-position-y: 0; } to { background-position-y: 12px; } }
  @keyframes tlEllipsis { to { width: 1.1em } }
  .tl-dots { display:inline-block; overflow:hidden; width:0; vertical-align:bottom;
             animation:tlEllipsis 1.2s steps(3,end) infinite; white-space:nowrap; }
  .tl-hover:hover { background-color: rgba(128,128,128,0.08); border-radius: 9999px; }
  .tl-dot-connector {
  --tl-connector-color: color-mix(in oklch, #9be9a8 70%, var(--foreground));
  background-image: repeating-linear-gradient(
    to bottom,
    var(--tl-connector-color) 0px,
    var(--tl-connector-color) 8px,
    transparent 8px,
    transparent 12px
  );
}
`;

const normalizeLabel = (value) =>
  String(value || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const FLOW_STEP_FALLBACK = {
  icon: PlayCircle,
  label: 'flow',
  iconClass: 'text-primary',
  bgClass: 'bg-primary/10',
  ringClass: 'ring-primary/15',
  animation: 'tlSoftGlow 1.8s ease-in-out infinite',
};

const FLOW_STEP_CONFIGS = {
  agent_call: {
    icon: Sparkles,
    markerImage: botGif,
    markerTestId: 'flow-agent-call-bot-gif',
    label: 'agent call',
    iconClass: 'text-primary',
    bgClass: 'bg-primary/10',
    ringClass: 'ring-primary/15',
    // animation: 'tlSoftGlow 1.7s ease-in-out infinite',
    // iconAnimation: 'tlAgentFloat 1.4s ease-in-out infinite',
    // effect: 'spark',
  },
  agent: {
    icon: Sparkles,
    markerImage: botGif,
    markerTestId: 'flow-agent-bot-gif',
    label: 'agent',
    iconClass: 'text-primary',
    bgClass: 'bg-primary/10',
    ringClass: 'ring-primary/15',
    animation: 'tlSoftGlow 1.7s ease-in-out infinite',
    iconAnimation: 'tlAgentFloat 1.4s ease-in-out infinite',
    // effect: 'spark',
  },
  api_call: {
    icon: Wrench,
    markerImage: gearGif,
    markerTestId: 'flow-api-call-gear-gif',
    label: 'api call',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-500/10',
    ringClass: 'ring-emerald-500/15',
    animation: null,
    ring: false,
  },
  code_block: {
    icon: Code2,
    label: 'code block',
    iconClass: 'text-cyan-600 dark:text-cyan-400',
    bgClass: 'bg-cyan-500/10',
    ringClass: 'ring-cyan-500/15',
    animation: null,
    iconAnimation: null,
    effect: null,
  },
  human_approval: {
    icon: ShieldAlert,
    label: 'human approval',
    iconClass: 'text-amber-600 dark:text-amber-400',
    bgClass: 'bg-amber-500/10',
    ringClass: 'ring-amber-500/20',
    animation: 'tlRingHold 1.6s ease-in-out infinite',
    iconAnimation: 'tlApprovalFocus 1.2s ease-in-out infinite',
    effect: 'approval',
  },
  notification: {
    icon: Bell,
    label: 'notification',
    iconClass: 'text-indigo-600 dark:text-indigo-400',
    bgClass: 'bg-indigo-500/10',
    ringClass: 'ring-indigo-500/15',
    animation: 'tlSoftGlow 1.9s ease-in-out infinite',
    iconAnimation: 'tlAgentFloat 1.6s ease-in-out infinite',
    effect: 'ping',
  },
  domain: {
    icon: Bell,
    label: 'notification',
    iconClass: 'text-indigo-600 dark:text-indigo-400',
    bgClass: 'bg-indigo-500/10',
    ringClass: 'ring-indigo-500/15',
    animation: 'tlSoftGlow 1.9s ease-in-out infinite',
    iconAnimation: 'tlAgentFloat 1.6s ease-in-out infinite',
    effect: 'ping',
  },
  cron: {
    icon: PlayCircle,
    markerImage: clockTimeGif,
    markerTestId: 'flow-cron-clock-gif',
    label: 'cron',
    iconClass: 'text-sky-600 dark:text-sky-400',
    bgClass: 'bg-sky-500/10',
    ringClass: 'ring-sky-500/15',
    animation: null,
    ring: false,
  },
};

const isFlowStepFailed = (step) => {
  const status = String(step?.status || '').toLowerCase();
  const eventType = String(step?.eventType || '').toLowerCase();
  return (
    status === 'failed' ||
    status === 'error' ||
    eventType === 'node_failed' ||
    eventType === 'node_error'
  );
};

const getFlowStepConfig = (step) => {
  if (String(step?.status || '').toLowerCase() === 'completed') {
    return {
      ...FLOW_STEP_FALLBACK,
      icon: CheckCircle2,
      label: normalizeLabel(step?.nodeType || step?.group) || 'completed',
      iconClass: 'text-emerald-600 dark:text-emerald-400',
      bgClass: 'bg-emerald-500/10',
      ringClass: 'ring-emerald-500/15',
      animation: null,
    };
  }

  if (isFlowStepFailed(step)) {
    return {
      ...FLOW_STEP_FALLBACK,
      icon: XCircle,
      label: normalizeLabel(step?.nodeType || step?.group) || 'failed',
      iconClass: 'text-destructive',
      bgClass: 'bg-destructive/10',
      ringClass: 'ring-destructive/15',
      animation: null,
    };
  }

  const key = String(step?.nodeType || (step?.isNotification ? 'notification' : step?.group) || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  const config = FLOW_STEP_CONFIGS[key] || FLOW_STEP_FALLBACK;
  return {
    ...config,
    label: normalizeLabel(step?.nodeType || config.label),
  };
};

const isFlowNotificationStep = (step) => {
  const nodeType = normalizeLabel(step?.nodeType).toLowerCase();
  const group = normalizeLabel(step?.group).toLowerCase();
  const eventType = normalizeLabel(step?.eventType).toLowerCase();

  return (
    step?.isNotification === true ||
    nodeType === 'notification' ||
    nodeType.endsWith(' notification') ||
    group === 'notification' ||
    group === 'domain' ||
    eventType.includes('notification')
  );
};

const isFlowHumanApprovalStep = (step) => {
  const nodeType = normalizeLabel(step?.nodeType).toLowerCase();
  const eventType = normalizeLabel(step?.eventType).toLowerCase();
  const title = normalizeLabel(step?.title).toLowerCase();

  return (
    nodeType === 'human approval' ||
    nodeType === 'human approval node' ||
    eventType === 'approval requested' ||
    eventType === 'input required' ||
    title.includes('human approval')
  );
};

const isFlowApprovalRequestStep = (step) => {
  if (!isFlowHumanApprovalStep(step)) return false;

  const eventType = normalizeLabel(step?.eventType).toLowerCase();
  const title = normalizeLabel(step?.title).toLowerCase();
  const status = normalizeLabel(step?.status).toLowerCase();

  return (
    eventType === 'approval requested' ||
    eventType === 'input required' ||
    title.includes('awaiting approval') ||
    title.includes('awaiting input') ||
    (status === 'pending' && !eventType.includes('started'))
  );
};

const matchesAwaitingApproval = (step, awaitingApproval) => {
  if (!awaitingApproval) return true;

  const stepNodeId = String(step?.nodeId || '').trim();
  const stepExecutionId = String(step?.executionId || step?.raw?.executionId || '').trim();
  const approvalNodeId = String(awaitingApproval?.nodeId || '').trim();
  const approvalExecutionId = String(awaitingApproval?.executionId || '').trim();

  if (stepNodeId && approvalNodeId && stepNodeId !== approvalNodeId) return false;
  if (stepExecutionId && approvalExecutionId && stepExecutionId !== approvalExecutionId) {
    return false;
  }

  return true;
};

const getFailedStepIds = (steps) =>
  steps.reduce((ids, step, index) => {
    if (isFlowStepFailed(step)) {
      ids.push(step.id ?? index);
    }
    return ids;
  }, []);

const stepHasExecutionPayload = (step) =>
  resolveExecutionPayloadSections({
    nodeInput: step?.nodeInput,
    nodeOutput: step?.nodeOutput,
    isFailed: isFlowStepFailed(step),
  }).hasExecutionPayload;

const getFlowConnectorColor = (statusKey, isActiveStep) => {
  if (statusKey === 'failed' || statusKey === 'error') {
    return 'color-mix(in oklch, hsl(var(--destructive)) 75%, var(--foreground))';
  }
  if (statusKey === 'pending') {
    return 'color-mix(in oklch, #f59e0b 95%, var(--foreground))';
  }
  if (isActiveStep || statusKey === 'running') {
    return 'color-mix(in oklch, #9be9a8 70%, var(--foreground))';
  }
  return null;
};

function FlowStepMarker({ step, isRunning, isOpen, getConfig }) {
  const config = (getConfig || getFlowStepConfig)(step);
  const Icon = config.icon;
  const shouldAnimate = isRunning && config.animation;
  const showNodeEffect = isRunning && config.effect;
  // Marker shape is opt-in per config: the Pulse timeline uses soft rounded-square tiles to echo
  // the outer stage-node glyphs; everything else (FlowProgress) keeps the original circle.
  const shape = config.shapeClass || 'rounded-full';

  return (
    <span
      data-testid="flow-step-marker"
      data-node-effect={showNodeEffect ? config.effect : undefined}
      className={`relative flex size-6 items-center justify-center ${shape} ring-1 ${config.bgClass} ${config.ringClass}${config.iconClass ? ` ${config.iconClass}` : ''}`}
      style={shouldAnimate ? { animation: config.animation } : undefined}
    >
      {showNodeEffect === 'ping' && (
        <span
          className={`absolute inset-0 ${shape} ${config.bgClass}`}
          style={{ animation: 'tlNotifyPing 1.25s ease-out infinite' }}
        />
      )}
      {showNodeEffect === 'approval' && (
        <span
          className={`absolute inset-0 ${shape} ${config.bgClass}`}
          style={{ animation: 'tlApprovalFocus 1.1s ease-in-out infinite' }}
        />
      )}
      {showNodeEffect === 'breathe' && (
        <span
          className={`absolute inset-1 ${shape} bg-current opacity-10`}
          style={{ animation: 'tlSoftGlow 2.2s ease-in-out infinite' }}
        />
      )}
      {showNodeEffect === 'spark' && (
        <>
          <span
            className="absolute right-1 top-1 size-1 rounded-full bg-current"
            style={{ animation: 'tlSparkBlink 1.05s ease-in-out infinite' }}
          />
          <span
            className="absolute bottom-1 left-1 size-0.5 rounded-full bg-current"
            style={{ animation: 'tlSparkBlink 1.05s ease-in-out .2s infinite' }}
          />
        </>
      )}
      {isRunning && !showNodeEffect && config.ring !== false && (
        <span
          className={`absolute inset-0 ${shape} ${config.bgClass}`}
          style={{ animation: 'tlPondRing 1.8s ease-out infinite' }}
        />
      )}
      {config.markerImage ? (
        <img
          src={config.markerImage}
          alt=""
          data-testid={config.markerTestId}
          className="relative z-10 h-5 w-5 object-contain"
          draggable={false}
        />
      ) : (
        <Icon
          className={`relative z-10 h-3.5 w-3.5${config.iconClassName ? ` ${config.iconClassName}` : ''}`}
          style={{
            ...config.iconStyle,
            ...(isRunning && config.iconAnimation
              ? { animation: config.iconAnimation }
              : undefined),
          }}
        />
      )}
      {isOpen && !isRunning && (
        <span className={`absolute -inset-0.5 ${shape} ring-2 ${config.ringClass}`} />
      )}
    </span>
  );
}

FlowStepMarker.propTypes = {
  step: PropTypes.object.isRequired,
  isRunning: PropTypes.bool.isRequired,
  isOpen: PropTypes.bool.isRequired,
  getConfig: PropTypes.func,
};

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
const THINKING_LINE_THRESHOLD = 10;
const THINKING_CHAR_THRESHOLD = THINKING_LINE_THRESHOLD * 80;

function ReasoningRow({ row, isLast, isStreaming, isRowExpanded, onToggle }) {
  const measureRef = useRef(null);
  const [wouldOverflow, setWouldOverflow] = useState(false);

  const lineCount = row.content ? row.content.split('\n').length : 0;
  const charCount = row.content ? row.content.length : 0;
  const mightTruncate = lineCount > THINKING_LINE_THRESHOLD || charCount > THINKING_CHAR_THRESHOLD;

  // Observe the hidden always-clamped div — correctly reflects overflow at any panel width,
  // regardless of whether the row is currently expanded.
  useEffect(() => {
    const el = measureRef.current;
    if (!el) return;
    const check = () => setWouldOverflow(el.scrollHeight > el.clientHeight);
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [row.content]);

  const showButton = wouldOverflow;

  return (
    <div
      data-testid="chat-status-reasoning-row"
      className="flex gap-3"
      style={{ animation: 'tlSlideIn 0.28s ease both' }}
    >
      {/* Left: dot + connector */}
      <div className="relative flex flex-col items-center flex-shrink-0" style={{ width: 20 }}>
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
      <div className={`relative flex-1 min-w-0 pt-2.5 ${!isLast ? 'pb-5' : 'pb-4'}`}>
        {row.kind === 'pondering' ? (
          <span className="text-xs text-primary italic font-medium">
            working<span className="tl-dots">...</span>
          </span>
        ) : (
          <>
            {/* Hidden always-clamped div used purely for overflow measurement */}
            {mightTruncate && (
              <p
                ref={measureRef}
                aria-hidden="true"
                className="text-xs leading-5"
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  visibility: 'hidden',
                  pointerEvents: 'none',
                  userSelect: 'none',
                  display: '-webkit-box',
                  WebkitLineClamp: THINKING_LINE_THRESHOLD,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {row.content}
              </p>
            )}
            {/* Visible content — clamped only when collapsed */}
            <div
              style={
                mightTruncate && !isRowExpanded
                  ? {
                      display: '-webkit-box',
                      WebkitLineClamp: THINKING_LINE_THRESHOLD,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }
                  : undefined
              }
            >
              <SmoothText content={row.content} isStreaming={isStreaming && isLast} />
            </div>
            {showButton && (
              <button
                type="button"
                onClick={onToggle}
                className="flex items-center gap-1 text-[10px] font-medium text-foreground/65 hover:text-foreground transition-colors mt-1"
              >
                {isRowExpanded ? (
                  <>
                    Show less <ChevronDown size={12} className="rotate-180" />
                  </>
                ) : (
                  <>
                    Show more <ChevronDown size={12} />
                  </>
                )}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function ReasoningBlock({ steps, isStreaming, defaultOpen }) {
  const [userExpanded, setUserExpanded] = useState(null);
  const expanded =
    userExpanded !== null ? userExpanded : isStreaming ? true : (defaultOpen ?? false);
  const setExpanded = (val) => setUserExpanded(typeof val === 'function' ? val(expanded) : val);

  const [expandedRows, setExpandedRows] = useState(new Set());
  const toggleRow = (id) =>
    setExpandedRows((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const rows = isStreaming
    ? [...steps.map((s) => ({ ...s, kind: 'comment' })), { id: '__pondering__', kind: 'pondering' }]
    : steps.map((s) => ({ ...s, kind: 'comment' }));

  const [visibleCount, setVisibleCount] = useState(() => rows.length);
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
        type="button"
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
              <ReasoningRow
                key={row.id}
                row={row}
                isLast={isLast}
                isStreaming={isStreaming}
                isRowExpanded={expandedRows.has(row.id)}
                onToggle={() => toggleRow(row.id)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

const JSON_LINE_THRESHOLD = 5;

function StepContent({
  content,
  shikiTheme,
  isCollapsible,
  onCollapse,
  isStreaming,
  smoothReveal = true,
}) {
  const [codeReady, setCodeReady] = useState(false);
  const wrapperRef = useRef(null);
  const revealedContent = useSmoothReveal(content, isStreaming && smoothReveal, {
    initialDelayMs: 120,
  });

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
          className="prose prose-sm max-w-none dark:prose-invert text-sm leading-6
            text-foreground/90 dark:text-foreground/85
            prose-headings:my-2 prose-headings:font-semibold prose-headings:leading-snug
            prose-h1:text-[15px] prose-h2:text-sm prose-h3:text-sm prose-h4:text-sm
            prose-p:my-2 prose-p:text-sm prose-p:leading-6 prose-p:text-foreground/90 dark:prose-p:text-foreground/85
            prose-li:my-1 prose-li:text-sm prose-li:leading-6 prose-li:text-foreground/85 dark:prose-li:text-foreground/80
            prose-ul:my-2 prose-ol:my-2
            prose-strong:font-semibold prose-strong:text-foreground
            prose-code:text-[13px] prose-code:font-semibold prose-code:leading-5
            [&_code[data-streamdown='inline-code']]:bg-muted/60 [&_code[data-streamdown='inline-code']]:px-1
            [&_code[data-streamdown='inline-code']]:py-0 [&_code[data-streamdown='inline-code']]:text-xs
            [&_code[data-streamdown='inline-code']]:font-medium"
        >
          {revealedContent}
        </Streamdown>
      </div>
      {isCollapsible && codeReady && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onCollapse}
            className="flex items-center gap-1 text-[10px] font-medium text-foreground/65 hover:text-foreground transition-colors"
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
  isStreaming: PropTypes.bool,
  smoothReveal: PropTypes.bool,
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

  // Stagger entrance only when actively streaming; otherwise show all steps immediately
  const [visibleCount, setVisibleCount] = useState(() => steps.length);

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
        type="button"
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
                type="button"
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
                    <div
                      data-testid={`chat-status-step-content-${i}`}
                      className={
                        'mt-2 min-w-0 max-w-full rounded-md bg-muted/50 px-2 py-1 text-xs whitespace-pre-wrap [overflow-wrap:anywhere] [&_.tl-step-code_*]:!text-xs [&_.tl-step-code_p]:!my-0 dark:bg-muted/30'
                      }
                    >
                      <StepContent
                        content={step.content}
                        shikiTheme={shikiTheme}
                        isCollapsible={isCollapsible}
                        onCollapse={() => collapse(stepKey)}
                        isStreaming={isRunning}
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

function FlowProgressBlock({
  steps,
  isStreaming,
  defaultOpen,
  progress,
  flowStatus,
  approvalControls,
  onFlowStepOpen,
}) {
  const { resolvedTheme } = useTheme();
  const shikiTheme = resolvedTheme?.includes('dark')
    ? ['github-dark', 'github-dark']
    : ['github-light', 'github-light'];
  const isMobile = useIsMobile();
  const [userExpanded, setUserExpanded] = useState(null);
  const hasNotificationSteps = steps.some((step) => isFlowNotificationStep(step));
  const activeApprovalIds = steps.reduce((ids, step, index) => {
    if (
      isFlowApprovalRequestStep(step) &&
      matchesAwaitingApproval(step, approvalControls?.awaitingApproval)
    ) {
      ids.push(step.id || index);
    }
    return ids;
  }, []);
  const activeApprovalControlId = activeApprovalIds[activeApprovalIds.length - 1] ?? null;
  const hasFailedStep = steps.some(isFlowStepFailed);
  const baseFlowStatus = String(flowStatus || '')
    .trim()
    .toLowerCase();
  const effectiveFlowStatus =
    baseFlowStatus === 'failed' || hasFailedStep
      ? 'failed'
      : baseFlowStatus || (isStreaming ? 'running' : '');
  const isFlowFailed = effectiveFlowStatus === 'failed';
  const expanded =
    userExpanded !== null
      ? userExpanded
      : isStreaming || hasNotificationSteps || activeApprovalIds.length > 0 || isFlowFailed
        ? true
        : (defaultOpen ?? false);
  const setExpanded = (val) => setUserExpanded(typeof val === 'function' ? val(expanded) : val);
  const [openState, setOpenState] = useState(() => ({
    userOpenIds: new Set(),
    hasUserInteracted: false,
  }));
  // Stagger entrance only when actively streaming; otherwise show all steps immediately
  const [visibleCount, setVisibleCount] = useState(() => steps.length);

  useEffect(() => {
    if (visibleCount >= steps.length) return;
    const t = setTimeout(() => setVisibleCount((v) => v + 1), visibleCount === 0 ? 150 : 260);
    return () => clearTimeout(t);
  }, [visibleCount, steps.length]);

  const completedCount = steps.filter((step) => step.status === 'completed').length;
  const progressLabel =
    progress && Number.isFinite(Number(progress.percentage))
      ? `${Math.round(Number(progress.percentage))}%`
      : `${completedCount}/${steps.length}`;
  const statusLabel = effectiveFlowStatus ? effectiveFlowStatus.replaceAll('_', ' ') : 'active';
  const isFlowComplete = ['completed', 'failed', 'cancelled'].includes(effectiveFlowStatus);
  const showHeaderStatus = Boolean(effectiveFlowStatus) && effectiveFlowStatus !== 'running';

  const openIds = (() => {
    if (openState.hasUserInteracted) return openState.userOpenIds;
    const notificationIds = steps.reduce((ids, step, index) => {
      if (isFlowNotificationStep(step)) ids.push(step.id || index);
      return ids;
    }, []);
    if (notificationIds.length > 0) return new Set(notificationIds);
    if (activeApprovalIds.length > 0) return new Set(activeApprovalIds);

    const failedStepIds = getFailedStepIds(steps);
    if (failedStepIds.length > 0) return new Set(failedStepIds);

    if (isFlowComplete) return new Set();
    if (isStreaming && steps.length > 0) {
      const lastStep = steps[steps.length - 1];
      return new Set([lastStep.id || steps.length - 1]);
    }
    return new Set();
  })();

  const toggle = (id, step) => {
    setOpenState((prev) => {
      const next = new Set(prev.userOpenIds);
      const isOpening = !next.has(id);
      if (isOpening) {
        next.add(id);
        const nodeId = String(step?.nodeId || '').trim();
        if (nodeId) {
          if (typeof onFlowStepOpen === 'function') {
            onFlowStepOpen(nodeId, step);
          } else {
            eventBus.emit('flow:inspectNode', { nodeId, step });
          }
        }
      } else {
        next.delete(id);
      }
      return { userOpenIds: next, hasUserInteracted: true };
    });
  };

  return (
    <div className="w-full">
      <style>{TL_KEYFRAMES}</style>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex items-center gap-2 py-2 px-2 -ml-2.5 mb-1 rounded-md w-full text-left
          cursor-pointer tl-hover transition-colors"
      >
        <FlowTileIcon
          className="h-4 w-4 flex-shrink-0 text-primary"
          style={isStreaming ? { animation: 'rmPulse 1.8s ease-in-out infinite' } : undefined}
        />
        <span className="text-xs font-medium text-foreground">
          Flow Progress{isStreaming && <span className="tl-dots text-muted-foreground">...</span>}
        </span>
        <span className="ml-auto inline-flex items-center px-1.5 py-0.5 rounded-full bg-primary/10 text-[10px] font-mono tabular-nums text-primary">
          {progressLabel}
        </span>
        {showHeaderStatus && (
          <span
            className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium capitalize ${
              isFlowFailed ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground'
            }`}
          >
            {statusLabel}
          </span>
        )}
      </button>

      {expanded && (
        <div className="relative flex flex-col -ml-0.5">
          {steps.slice(0, visibleCount).map((step, i) => {
            const stepKey = step.id || i;
            const isOpen = openIds.has(stepKey);
            const isLast = i === Math.min(visibleCount, steps.length) - 1;
            const isRunning = isStreaming && isLast;
            const title = step.title || `Step ${i + 1}`;
            const stepContent = typeof step.content === 'string' ? step.content : '';
            const isNotificationStep = isFlowNotificationStep(step);
            const stepConfig = getFlowStepConfig(step);
            const isLatestVisibleConnector = i === Math.min(visibleCount, steps.length) - 2;
            const nodeType = normalizeLabel(
              step.nodeType || (isNotificationStep ? stepConfig.label : '')
            );
            const statusText = normalizeLabel(step.status);
            const statusKey = statusText.toLowerCase();
            const isFailedStep = isFlowStepFailed(step);
            const showStatusChip =
              isFailedStep || (statusText && !['info', 'completed', 'running'].includes(statusKey));
            const isActiveStep =
              isRunning ||
              (!isFlowComplete &&
                [
                  'running',
                  'pending',
                  'in progress',
                  'started',
                  'awaiting input',
                  'active',
                ].includes(statusKey));
            const latestConnectorColor = getFlowConnectorColor(statusKey, isActiveStep);
            const showStepContent = Boolean(stepContent) && !isFailedStep;
            const lineCount = showStepContent ? stepContent.split('\n').length : 0;
            const isCollapsible = lineCount > JSON_LINE_THRESHOLD + 2;
            const hasExecutionPayload = stepHasExecutionPayload(step);
            const hasExpandableContent = showStepContent || hasExecutionPayload;
            const showApprovalControls =
              (step.id || i) === activeApprovalControlId &&
              isFlowApprovalRequestStep(step) &&
              typeof approvalControls?.onApprove === 'function' &&
              typeof approvalControls?.onReject === 'function' &&
              matchesAwaitingApproval(step, approvalControls?.awaitingApproval);

            const triggerRow = (
              <button
                type="button"
                data-testid={`chat-status-flow-step-trigger-${i}`}
                onClick={() => toggle(stepKey, step)}
                className="flex items-center justify-between gap-2 w-full max-w-full min-w-0 text-left
                  rounded-md -mx-1.5 px-1.5 py-0.5 transition-colors
                  cursor-pointer tl-hover overflow-hidden"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="text-xs font-medium text-foreground truncate min-w-0">
                    {title}
                  </span>
                  {nodeType && (
                    <span className="inline-flex max-w-28 flex-shrink-0 truncate rounded bg-muted px-1.5 py-0.5 text-[10px] capitalize text-muted-foreground">
                      {nodeType}
                    </span>
                  )}
                  {showStatusChip && (
                    <span
                      className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-mono capitalize ${
                        isFailedStep
                          ? 'bg-destructive/10 text-destructive'
                          : statusKey === 'pending'
                            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                            : 'bg-primary/10 text-primary'
                      }`}
                    >
                      {isFailedStep ? statusText || 'failed' : statusText}
                    </span>
                  )}
                </div>
                <span className="flex items-center gap-1 flex-shrink-0 text-muted-foreground transition-colors whitespace-nowrap">
                  {hasExpandableContent && showStepContent && isCollapsible && (
                    <span className="text-[10px] font-medium">
                      {isOpen ? 'Show less' : `Show ${lineCount} lines`}
                    </span>
                  )}
                  {hasExpandableContent &&
                    (isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />)}
                </span>
              </button>
            );

            return (
              <div
                key={stepKey}
                className="flex gap-3"
                style={{ animation: 'tlSlideIn 0.28s ease both' }}
              >
                <div
                  className="relative flex flex-col items-center flex-shrink-0"
                  style={{ width: 20 }}
                >
                  <div
                    className="flex items-center justify-center mt-3"
                    style={{ height: 20, position: 'relative', zIndex: 1 }}
                  >
                    <FlowStepMarker step={step} isRunning={isActiveStep} isOpen={isOpen} />
                  </div>
                  {!isLast && (
                    <div
                      className={`absolute ${isLatestVisibleConnector ? 'tl-dot-connector' : 'bg-border'}`}
                      style={{
                        width: 1.5,
                        top: 32,
                        bottom: -8,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        ...(isLatestVisibleConnector && isActiveStep
                          ? { animation: 'tlConnectorFlowDown .95s linear infinite' }
                          : undefined),
                        ...(isLatestVisibleConnector && latestConnectorColor
                          ? { '--tl-connector-color': latestConnectorColor }
                          : undefined),
                      }}
                    />
                  )}
                </div>
                <div className={`flex-1 min-w-0 pt-2.5 ${!isLast ? 'pb-5' : 'pb-4'}`}>
                  {isMobile || title.length > 50 ? (
                    <Tooltip>
                      <TooltipTrigger asChild>{triggerRow}</TooltipTrigger>
                      <TooltipContent side="top">{title}</TooltipContent>
                    </Tooltip>
                  ) : (
                    triggerRow
                  )}

                  {!isOpen && isNotificationStep && stepContent && (
                    <p className="mt-1 max-w-full truncate text-xs leading-5 text-foreground/75 dark:text-foreground/70">
                      {stepContent}
                    </p>
                  )}

                  {isOpen && showStepContent && (
                    <div
                      data-testid={`chat-status-flow-step-content-${i}`}
                      className={isNotificationStep ? 'mt-2' : undefined}
                    >
                      <StepContent
                        content={stepContent}
                        shikiTheme={shikiTheme}
                        isCollapsible={isCollapsible}
                        onCollapse={() => toggle(stepKey, step)}
                        isStreaming={isActiveStep}
                      />
                    </div>
                  )}

                  {isOpen && hasExecutionPayload && (
                    <FlowExecutionPayloadSections
                      nodeInput={step.nodeInput}
                      nodeOutput={step.nodeOutput}
                      isFailed={isFailedStep}
                      isStreaming={isActiveStep}
                      className="mt-2 space-y-2"
                    />
                  )}

                  {showApprovalControls && (
                    <div className="mt-2" data-testid="chat-status-human-approval-card">
                      <HumanApprovalCard
                        disabled={approvalControls?.disabled}
                        onApprove={approvalControls.onApprove}
                        onReject={approvalControls.onReject}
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

/* ── Pulse timeline (mirrors FlowProgressBlock layout & behaviour) ─────────── */
const PULSE_STEP_FALLBACK = {
  icon: Activity,
  label: 'step',
  iconClass: 'text-primary',
  bgClass: 'bg-primary/10',
  ringClass: 'ring-primary/15',
  animation: null,
};

// Legacy summarizer icon keys → lucide (same map as the pre-accordion PulseTimeline spine).
const PULSE_ICONS = {
  fileSearch: FileSearch,
  edit: PencilLine,
  filePlus: FilePlus,
  terminal: Terminal,
  search: Search,
  folderTree: FolderTree,
  listChecks: ListChecks,
  boxes: Boxes,
  wrench: Wrench,
  flag: Flag,
  hourglass: Hourglass,
  cpu: Cpu,
  play: Play,
  check: Check,
  scroll: ScrollText,
  sparkles: Sparkles,
  warn: RotateCcw,
  dot: Circle,
};

const PULSE_TONE_STYLES = {
  pri: {
    bgClass: 'bg-primary/10',
    ringClass: 'ring-primary/15',
    iconClassName: 'text-primary',
  },
  ok: {
    bgClass: 'bg-emerald-500/10',
    ringClass: 'ring-emerald-500/15',
    iconClassName: 'text-emerald-600 dark:text-emerald-400',
  },
  warn: {
    bgClass: 'bg-amber-500/10',
    ringClass: 'ring-amber-500/15',
    iconClassName: 'text-amber-600 dark:text-amber-400',
  },
  muted: {
    bgClass: 'bg-muted',
    ringClass: 'ring-border',
    iconClassName: 'text-muted-foreground',
  },
};

const PULSE_STEP_CONFIGS = {
  read: {
    icon: FileSearch,
    label: 'read',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-500/10',
    ringClass: 'ring-emerald-500/15',
  },
  search: {
    icon: Search,
    label: 'search',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-500/10',
    ringClass: 'ring-emerald-500/15',
  },
  edit: {
    icon: PencilLine,
    label: 'edit',
    iconClass: 'text-primary',
    bgClass: 'bg-primary/10',
    ringClass: 'ring-primary/15',
  },
  command: {
    icon: Terminal,
    label: 'command',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-500/10',
    ringClass: 'ring-emerald-500/15',
  },
  list: {
    icon: FolderTree,
    label: 'list',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-500/10',
    ringClass: 'ring-emerald-500/15',
  },
  plan: {
    icon: ListChecks,
    label: 'plan',
    iconClass: 'text-primary',
    bgClass: 'bg-primary/10',
    ringClass: 'ring-primary/15',
  },
  thought: {
    icon: Brain,
    label: 'reasoning',
    iconClass: '',
    iconClassName: '',
    bgClass: '',
    ringClass: '',
    // animation: 'tlSoftGlow 1.7s ease-in-out infinite',
    // iconAnimation: 'tlAgentFloat 1.4s ease-in-out infinite',
    effect: 'breathe',
  },
  directive: {
    icon: ScrollText,
    label: 'directive',
    iconClass: '',
    iconClassName: 'text-muted-foreground',
    bgClass: 'bg-muted',
    ringClass: 'ring-border',
  },
  milestone: {
    icon: Flag,
    label: 'milestone',
    iconClass: '',
    iconClassName: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-500/10',
    ringClass: 'ring-emerald-500/15',
  },
  warn: {
    icon: RotateCcw,
    label: 'warn',
    iconClass: '',
    iconClassName: 'text-amber-600 dark:text-amber-400',
    bgClass: 'bg-amber-500/10',
    ringClass: 'ring-amber-500/15',
  },
  mcp: {
    icon: Boxes,
    label: 'tool',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-500/10',
    ringClass: 'ring-emerald-500/15',
  },
  tool: {
    icon: Wrench,
    label: 'tool',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-500/10',
    ringClass: 'ring-emerald-500/15',
  },
  completion: {
    icon: CheckCircle2,
    label: 'completion',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-500/10',
    ringClass: 'ring-emerald-500/15',
  },
};

const getPulseStepConfig = (step) => {
  const kindKey = String(step?.pulseKind || step?.nodeType || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  const iconKey = String(step?.pulseIcon || '').trim();
  const toneKey = String(step?.pulseTone || '')
    .trim()
    .toLowerCase();

  const kindConfig = PULSE_STEP_CONFIGS[kindKey] || PULSE_STEP_FALLBACK;
  const iconFromPipeline = iconKey ? PULSE_ICONS[iconKey] : null;
  const toneStyle = PULSE_TONE_STYLES[toneKey] || {};
  const label = normalizeLabel(step?.nodeType || kindConfig.label);

  let baseConfig = {
    ...kindConfig,
    ...toneStyle,
    icon: iconFromPipeline || kindConfig.icon,
    iconClass: '',
    iconClassName:
      toneStyle.iconClassName || kindConfig.iconClassName || kindConfig.iconClass || '',
    label,
    // Soft rounded-square marker tile (echoes the outer stage-node glyphs); FlowProgress keeps
    // its circle since it never sets shapeClass.
    shapeClass: 'rounded-[7px]',
  };

  // Reasoning: primary-tinted marker + icon (Brain, not sparkles). The icon must use a
  // foreground-safe token: text-secondary is a BACKGROUND shade (near-invisible on dark).
  if (kindKey === 'thought') {
    baseConfig = {
      ...baseConfig,
      icon: Brain,
      bgClass: '',
      ringClass: 'ring-primary',
      iconClassName: 'text-primary',
    };
  }

  // Directive: sky/info-tinted marker (matches its info-card). Re-applied AFTER the tone spread
  // because directive steps carry tone:'muted', which would otherwise grey the tile out.
  if (kindKey === 'directive') {
    baseConfig = {
      ...baseConfig,
      bgClass: 'bg-sky-500/10',
      ringClass: 'ring-sky-500/15',
      iconClassName: 'text-sky-600 dark:text-sky-400',
    };
  }

  if (step?.status === 'failed') {
    return {
      ...PULSE_STEP_FALLBACK,
      icon: XCircle,
      label: normalizeLabel(step?.nodeType) || 'failed',
      iconClass: '',
      iconClassName: 'text-destructive',
      bgClass: 'bg-destructive/10',
      ringClass: 'ring-destructive/15',
      shapeClass: 'rounded-[7px]',
      animation: null,
    };
  }

  if (step?.status === 'cancelled') {
    return {
      ...PULSE_STEP_FALLBACK,
      icon: XCircle,
      label: normalizeLabel(step?.nodeType) || 'cancelled',
      iconClass: '',
      iconClassName: 'text-amber-600 dark:text-amber-400',
      bgClass: 'bg-amber-500/10',
      ringClass: 'ring-amber-500/15',
      shapeClass: 'rounded-[7px]',
      animation: null,
    };
  }

  if (step?.status === 'running') {
    return {
      ...baseConfig,
      markerImage: kindConfig.markerImage,
      animation: baseConfig.animation || 'tlSoftGlow 1.7s ease-in-out infinite',
      effect: baseConfig.effect || (kindKey === 'thought' ? 'breathe' : undefined),
    };
  }

  return {
    ...baseConfig,
    animation: null,
    effect: undefined,
    markerImage: undefined,
  };
};

/* ── Provisioning cluster ──────────────────────────────────────────────────────
   The run-lifecycle plumbing (session created → queued → runner claimed) carries
   almost no signal once a stage is past it, yet it used to take three full timeline
   rows at the top of every stage — pushing the actual agent work below the fold.
   Collapse the leading milestone steps into one "Provisioned" affordance; expand to
   inspect the individual events. */
const PULSE_PROVISION_ICONS = new Set(['flag', 'hourglass', 'cpu', 'play']);
const isPulseProvisionStep = (step) =>
  String(step?.pulseKind || step?.nodeType || '').toLowerCase() === 'milestone' &&
  PULSE_PROVISION_ICONS.has(String(step?.pulseIcon || '').trim());

// Pull the runner/pod name out of the "Runner claimed the job" step so the collapsed
// header can read "Provisioned on pulse-runner-3".
const pulseRunnerName = (steps) => {
  const claimed = steps.find((s) => String(s?.pulseIcon || '') === 'cpu');
  const text = `${claimed?.content || ''} ${claimed?.title || ''}`;
  const m = /[\w./-]*runner[\w./-]*/i.exec(text);
  return m ? m[0].trim() : '';
};

function PulseProvisionCluster({ steps, open, onToggle }) {
  const runner = pulseRunnerName(steps);
  const lastTime = steps.reduce((t, s) => s.pulseTime || t, '');
  return (
    <div className="mb-1.5">
      <button
        type="button"
        onClick={onToggle}
        data-testid="pulse-provision-cluster"
        className="flex w-full items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-2.5 py-2 text-left transition-colors hover:bg-muted/70"
      >
        <span className="grid size-6 shrink-0 place-items-center rounded-[7px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <Cpu className="h-3.5 w-3.5" />
        </span>
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-foreground">
            Provisioned
            {runner ? (
              <>
                {' on '}
                <span className="font-mono text-[11px] text-foreground">{runner}</span>
              </>
            ) : null}
          </span>
          <span className="block text-[11px] text-muted-foreground">
            session created → queued → claimed
          </span>
        </span>
        {lastTime ? (
          <span className="ml-auto shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
            {lastTime}
          </span>
        ) : null}
        <ChevronRight
          className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform${open ? ' rotate-90' : ''}`}
        />
      </button>
      {open ? (
        <div className="flex flex-col pl-[42px] pt-1">
          {steps.map((s, i) => (
            <div
              key={s.id || i}
              className="flex items-center gap-2.5 py-1 text-[11px] text-muted-foreground"
            >
              <span className="size-1.5 shrink-0 rounded-full bg-emerald-500/60" />
              <span className="min-w-0 truncate">
                {s.title}
                {s.content ? (
                  <span className="ml-1 font-mono text-foreground/70">· {s.content}</span>
                ) : null}
              </span>
              {s.pulseTime ? (
                <span className="ml-auto shrink-0 font-mono text-[10px] tabular-nums">
                  {s.pulseTime}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function PulseTimelineBlock({ steps, isStreaming, defaultOpen, pulseStatus = '' }) {
  const { resolvedTheme } = useTheme();
  const shikiTheme = resolvedTheme?.includes('dark')
    ? ['github-dark', 'github-dark']
    : ['github-light', 'github-light'];
  const isMobile = useIsMobile();

  // Split off the leading run-lifecycle prefix into a condensed cluster; the rest is the real
  // agent work. Guard rails: only condense with ≥2 leading milestones AND real work after, so a
  // stage that only logged lifecycle still shows its rows rather than an empty "Provisioned" box.
  let provisionLen = 0;
  while (provisionLen < steps.length && isPulseProvisionStep(steps[provisionLen]))
    provisionLen += 1;
  const condenseProvision = provisionLen >= 2 && provisionLen < steps.length;
  const provisionSteps = condenseProvision ? steps.slice(0, provisionLen) : [];
  const workSteps = condenseProvision ? steps.slice(provisionLen) : steps;
  const workCount = workSteps.length;

  const [provOpen, setProvOpen] = useState(false);
  const [userExpanded, setUserExpanded] = useState(null);
  const expanded =
    userExpanded !== null ? userExpanded : isStreaming ? true : (defaultOpen ?? false);
  const setExpanded = (val) => setUserExpanded(typeof val === 'function' ? val(expanded) : val);
  const [openState, setOpenState] = useState(() => ({
    userOpenIds: new Set(),
    hasUserInteracted: false,
  }));
  const [visibleCount, setVisibleCount] = useState(() => workCount);

  useEffect(() => {
    if (visibleCount >= workCount) return undefined;
    const t = setTimeout(() => setVisibleCount((v) => v + 1), visibleCount === 0 ? 150 : 260);
    return () => clearTimeout(t);
  }, [visibleCount, workCount]);

  const terminalCount = steps.filter((step) =>
    ['completed', 'failed', 'cancelled'].includes(String(step.status || '').toLowerCase())
  ).length;
  const progressLabel = `${terminalCount}/${steps.length}`;
  const normalizedPulseStatus = String(pulseStatus || '').trim() || (isStreaming ? 'running' : '');
  const statusLabel = normalizedPulseStatus ? normalizedPulseStatus.replaceAll('_', ' ') : 'active';
  const isPulseComplete = ['completed', 'failed', 'cancelled'].includes(
    normalizedPulseStatus.toLowerCase()
  );
  const showHeaderStatus = Boolean(statusLabel) && !isStreaming;

  const openIds = (() => {
    if (openState.hasUserInteracted) return openState.userOpenIds;
    if (isPulseComplete) return new Set();
    if (isStreaming && workCount > 0) {
      const lastStep = workSteps[workCount - 1];
      return new Set([lastStep.id || workCount - 1]);
    }
    return new Set();
  })();

  const toggle = (id) => {
    setOpenState((prev) => {
      const next = new Set(prev.userOpenIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { userOpenIds: next, hasUserInteracted: true };
    });
  };

  return (
    <div className="w-full">
      <style>{TL_KEYFRAMES}</style>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex items-center gap-2 py-2 px-2 mb-1 rounded-md w-full text-left
          cursor-pointer tl-hover transition-colors -ml-2.5"
      >
        <Activity
          size={16}
          className="text-primary flex-shrink-0"
          style={isStreaming ? { animation: 'rmPulse 1.8s ease-in-out infinite' } : undefined}
        />
        <span className="text-xs font-medium text-foreground">
          Agent Activity{isStreaming && <span className="tl-dots text-muted-foreground">...</span>}
        </span>
        <span className="ml-auto inline-flex items-center px-1.5 py-0.5 rounded-full bg-primary/10 text-[10px] font-mono tabular-nums text-primary">
          {progressLabel}
        </span>
        {showHeaderStatus && (
          <span className="inline-flex items-center rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium capitalize text-muted-foreground">
            {statusLabel}
          </span>
        )}
      </button>

      {expanded && (
        <div className="relative flex flex-col -ml-1">
          {condenseProvision ? (
            <PulseProvisionCluster
              steps={provisionSteps}
              open={provOpen}
              onToggle={() => setProvOpen((v) => !v)}
            />
          ) : null}
          {workSteps.slice(0, visibleCount).map((step, i) => {
            const stepKey = step.id || i;
            const isOpen = openIds.has(stepKey);
            const isLast = i === Math.min(visibleCount, workCount) - 1;
            const isRunning = isStreaming && isLast;
            const title = step.title || `Step ${i + 1}`;
            const stepContent = typeof step.content === 'string' ? step.content : '';
            const pulseTime = typeof step.pulseTime === 'string' ? step.pulseTime : '';
            const pulseTodos = Array.isArray(step.pulseTodos) ? step.pulseTodos : [];
            const hasTodoContent = pulseTodos.length > 0;
            // Repeated-event group (same event type + title back-to-back): ×N badge on the
            // row, expand shows each occurrence's own timestamp + message.
            const pulseRepeat = Number(step.pulseRepeat) || 0;
            const pulseOccurrences = Array.isArray(step.pulseOccurrences)
              ? step.pulseOccurrences
              : [];
            const isLatestVisibleConnector = i === Math.min(visibleCount, workCount) - 2;
            const connectorAnimated = isLatestVisibleConnector && isStreaming;
            const statusText = normalizeLabel(step.status);
            const statusKey = statusText.toLowerCase();
            const showStatusChip =
              statusText && !['info', 'completed', 'running'].includes(statusKey);
            const isActiveStep =
              isRunning ||
              (!isPulseComplete &&
                ['running', 'pending', 'in progress', 'started', 'active'].includes(statusKey));
            const latestConnectorColor = getFlowConnectorColor(statusKey, isActiveStep);
            const connectorColor = connectorAnimated
              ? getFlowConnectorColor('running', true)
              : latestConnectorColor;
            const lineCount = stepContent ? stepContent.split('\n').length : 0;
            const isCollapsible = lineCount > JSON_LINE_THRESHOLD + 2;
            const hasExpandableContent =
              Boolean(stepContent) || hasTodoContent || pulseOccurrences.length > 0;
            const showConnector = !isLast;

            const triggerRow = (
              <button
                type="button"
                data-testid={`chat-status-pulse-step-trigger-${i}`}
                onClick={hasExpandableContent ? () => toggle(stepKey) : undefined}
                className={`flex items-center justify-between gap-2 w-full max-w-full min-w-0 text-left
                  rounded-md -mx-1.5 px-1.5 py-0.5 transition-colors overflow-hidden ${
                    isActiveStep ? 'bg-primary/[0.07] ' : ''
                  }${hasExpandableContent ? 'cursor-pointer tl-hover' : 'cursor-default'}`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span
                    className={`text-xs font-medium truncate min-w-0 ${
                      isActiveStep ? 'text-primary' : 'text-foreground'
                    }`}
                  >
                    {title}
                  </span>
                  {pulseRepeat > 1 && (
                    <span
                      data-testid={`chat-status-pulse-step-repeat-${i}`}
                      title={`Repeated ${pulseRepeat} times`}
                      className="inline-flex flex-shrink-0 items-center rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground"
                    >
                      ×{pulseRepeat}
                    </span>
                  )}
                  {showStatusChip && (
                    <span
                      className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-mono capitalize ${
                        step.status === 'failed'
                          ? 'bg-destructive/10 text-destructive'
                          : step.status === 'pending'
                            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                            : 'bg-primary/10 text-primary'
                      }`}
                    >
                      {statusText}
                    </span>
                  )}
                </div>
                <span className="flex items-center gap-1.5 flex-shrink-0 text-muted-foreground whitespace-nowrap">
                  {pulseTime ? (
                    <span
                      className="font-mono text-[10px] tabular-nums text-muted-foreground"
                      title={pulseTime}
                    >
                      {pulseTime}
                    </span>
                  ) : null}
                  {hasExpandableContent && (
                    <>
                      {stepContent && isCollapsible && (
                        <span className="text-[10px] font-medium">
                          {isOpen ? 'Show less' : `Show ${lineCount} lines`}
                        </span>
                      )}
                      {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    </>
                  )}
                </span>
              </button>
            );

            return (
              <div
                key={stepKey}
                className="flex gap-3 min-w-0"
                style={{ animation: 'tlSlideIn 0.28s ease both' }}
              >
                <div
                  className="relative flex flex-col items-center flex-shrink-0"
                  style={{ width: 20, minWidth: 20 }}
                >
                  <div
                    className="flex items-center justify-center mt-3"
                    style={{ height: 20, minHeight: 20, position: 'relative', zIndex: 2 }}
                  >
                    <FlowStepMarker
                      step={step}
                      isRunning={isActiveStep}
                      isOpen={isOpen}
                      getConfig={getPulseStepConfig}
                    />
                  </div>
                  {showConnector && (
                    <div
                      className={`absolute ${isLatestVisibleConnector ? 'tl-dot-connector' : 'bg-border'}`}
                      style={{
                        width: 1.5,
                        top: 32,
                        bottom: -8,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        zIndex: 0,
                        ...(connectorAnimated
                          ? { animation: 'tlConnectorFlowDown .95s linear infinite' }
                          : undefined),
                        ...(isLatestVisibleConnector && connectorColor
                          ? { '--tl-connector-color': connectorColor }
                          : undefined),
                      }}
                    />
                  )}
                </div>
                <div className={`flex-1 min-w-0 pt-2.5 ${showConnector ? 'pb-5' : 'pb-4'}`}>
                  {isMobile || title.length > 50 ? (
                    <Tooltip>
                      <TooltipTrigger asChild>{triggerRow}</TooltipTrigger>
                      <TooltipContent side="top">{title}</TooltipContent>
                    </Tooltip>
                  ) : (
                    triggerRow
                  )}

                  {/* Agent reasoning renders INLINE (no click): thoughts are always shown via
                      PulseThoughtList below, so the old collapsed raw-markdown preview is gone. */}

                  {/* Plan: expanded → E1 progress checklist card; collapsed → E2 face (mini bar +
                      count + current item), which carries enough signal that the old
                      always-render-inline hack is gone. */}
                  {isOpen && hasTodoContent && (
                    <div data-testid={`chat-status-pulse-step-todos-${i}`} className="mt-1">
                      <PulsePlanCard todos={pulseTodos} />
                    </div>
                  )}
                  {!isOpen && step.pulseKind === 'plan' && hasTodoContent && (
                    <PulsePlanCollapsed todos={pulseTodos} />
                  )}

                  {/* Structured tool-call bodies (Pulse timeline): file-list card for read/list
                      groups, diff cards for edits, JSON-viewer disclosure for raw payloads. */}
                  {isOpen && step.pulseFiles?.length ? (
                    <PulseFileList
                      files={step.pulseFiles}
                      tag={step.pulseKind === 'list' ? 'listed' : 'read'}
                    />
                  ) : null}
                  {isOpen && step.pulseEdits?.length ? (
                    <PulseEditCards edits={step.pulseEdits} />
                  ) : null}
                  {isOpen && step.pulseRaw ? <PulseRawJson raw={step.pulseRaw} /> : null}
                  {/* Reasoning AND the Task directive render INLINE (chips + parsed markdown), no
                      expand click — an RCA "ASK" reads like "Agent reasoning · N thoughts" and the
                      "Task directive" shows its body. Other kinds keep thoughts behind the toggle. */}
                  {(step.pulseKind === 'thought' || step.pulseKind === 'directive' || isOpen) &&
                  step.pulseThoughts?.length ? (
                    step.pulseKind === 'directive' ? (
                      <div className="rounded-[9px] border border-border border-l-[2.5px] border-l-sky-500/45 bg-muted/30 px-3 py-2.5 text-[11.5px] leading-relaxed">
                        <PulseThoughtList thoughts={step.pulseThoughts} />
                      </div>
                    ) : (
                      <PulseThoughtList thoughts={step.pulseThoughts} />
                    )
                  ) : null}

                  {/* Repeated-event group: each occurrence's own timestamp + message. */}
                  {isOpen && pulseOccurrences.length > 0 && (
                    <div data-testid={`chat-status-pulse-step-occurrences-${i}`}>
                      <PulseThoughtList thoughts={pulseOccurrences} />
                    </div>
                  )}

                  {isOpen && stepContent && (
                    <div data-testid={`chat-status-pulse-step-content-${i}`}>
                      <StepContent
                        content={stepContent}
                        shikiTheme={shikiTheme}
                        isCollapsible={isCollapsible}
                        onCollapse={() => toggle(stepKey)}
                        isStreaming={isActiveStep}
                      />
                    </div>
                  )}
                  {/* Lifecycle-event structured payloads (backend eventMeta): "label: value"
                      detail lines as a key/value table and the file payload as file rows,
                      rendered BELOW the human summary message. */}
                  {isOpen && step.pulseMetaDetails?.length ? (
                    <PulseDetailList details={step.pulseMetaDetails} />
                  ) : null}
                  {isOpen && step.pulseMetaFiles?.length ? (
                    <PulseFileList
                      files={step.pulseMetaFiles}
                      tag={step.pulseMetaFilesTag || 'file'}
                      total={step.pulseMetaFilesTotal}
                    />
                  ) : null}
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
  progress = null,
  flowStatus = '',
  pulseStatus = '',
  approvalControls = null,
  onFlowStepOpen = null,
}) {
  if (!steps || steps.length === 0) return null;

  if (eventType === VITAL_EVENTS_GROUPS.REASONING)
    return <ReasoningBlock steps={steps} isStreaming={isStreaming} defaultOpen={defaultOpen} />;

  if (eventType === VITAL_EVENTS_GROUPS.FLOW_PROGRESS)
    return (
      <FlowProgressBlock
        steps={steps}
        isStreaming={isStreaming}
        defaultOpen={defaultOpen}
        progress={progress}
        flowStatus={flowStatus}
        approvalControls={approvalControls}
        onFlowStepOpen={onFlowStepOpen}
      />
    );

  if (eventType === VITAL_EVENTS_GROUPS.PULSE_TIMELINE)
    return (
      <PulseTimelineBlock
        steps={steps}
        isStreaming={isStreaming}
        defaultOpen={defaultOpen}
        pulseStatus={pulseStatus}
      />
    );

  return <ToolCallBlock steps={steps} isStreaming={isStreaming} defaultOpen={defaultOpen} />;
}

ChatStatusAccordion.propTypes = {
  steps: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string,
      content: PropTypes.string,
      title: PropTypes.string,
      eventType: PropTypes.string,
      group: PropTypes.string,
      isNotification: PropTypes.bool,
      nodeType: PropTypes.string,
      priority: PropTypes.string,
      status: PropTypes.string,
    })
  ).isRequired,
  eventType: PropTypes.oneOf(['REASONING', 'TOOL_CALL', 'FLOW_PROGRESS', 'PULSE_TIMELINE']),
  defaultOpen: PropTypes.bool,
  isStreaming: PropTypes.bool,
  progress: PropTypes.object,
  flowStatus: PropTypes.string,
  pulseStatus: PropTypes.string,
  approvalControls: PropTypes.shape({
    awaitingApproval: PropTypes.object,
    disabled: PropTypes.bool,
    onApprove: PropTypes.func,
    onReject: PropTypes.func,
  }),
  onFlowStepOpen: PropTypes.func,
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

FlowProgressBlock.propTypes = {
  steps: PropTypes.array.isRequired,
  isStreaming: PropTypes.bool.isRequired,
  defaultOpen: PropTypes.bool,
  progress: PropTypes.object,
  flowStatus: PropTypes.string,
  approvalControls: PropTypes.shape({
    awaitingApproval: PropTypes.object,
    disabled: PropTypes.bool,
    onApprove: PropTypes.func,
    onReject: PropTypes.func,
  }),
  onFlowStepOpen: PropTypes.func,
};

PulseTimelineBlock.propTypes = {
  steps: PropTypes.array.isRequired,
  isStreaming: PropTypes.bool.isRequired,
  defaultOpen: PropTypes.bool,
  pulseStatus: PropTypes.string,
};
