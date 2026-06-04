import {
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  ShieldAlert,
} from 'lucide-react';
import PropTypes from 'prop-types';
import { useState } from 'react';
import { Streamdown } from 'streamdown';
import { code } from '@streamdown/code';
import { useTheme } from 'next-themes';

import { cn } from '@/lib/utils';

// ── JSON detection ────────────────────────────────────────────────────────────

function splitContentAtJson(text) {
  if (typeof text !== 'string') return { textPart: text, jsonPart: null };

  // Find the first { or [ that begins a valid JSON blob
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch !== '{' && ch !== '[') continue;
    const candidate = text.slice(i);
    try {
      JSON.parse(candidate);
      return { textPart: text.slice(0, i).trimEnd(), jsonPart: candidate };
    } catch {
      // not valid JSON starting here — keep scanning
    }
  }
  return { textPart: text, jsonPart: null };
}

// ── Content renderer — handles plain text + `- ` list items ─────────────────

function renderContent(text) {
  if (!text) return null;

  const lines = text.split('\n');
  const nodes = [];
  let listBuffer = [];
  let keyIdx = 0;

  const flushList = () => {
    if (listBuffer.length === 0) return;
    nodes.push(
      <ul key={`ul-${keyIdx++}`} className="my-1 ml-4 space-y-0.5 list-disc">
        {listBuffer.map((item, i) => (
          <li key={i} className="text-sm text-foreground leading-relaxed">
            {item}
          </li>
        ))}
      </ul>
    );
    listBuffer = [];
  };

  for (const line of lines) {
    if (line.startsWith('- ')) {
      listBuffer.push(line.slice(2));
    } else {
      flushList();
      const trimmed = line.trim();
      if (!trimmed) {
        nodes.push(<div key={`sp-${keyIdx++}`} className="h-1" />);
      } else {
        nodes.push(
          <p key={`p-${keyIdx++}`} className="text-sm text-foreground leading-relaxed">
            {trimmed}
          </p>
        );
      }
    }
  }
  flushList();

  return <>{nodes}</>;
}

// ── Icon + styling by event type ─────────────────────────────────────────────

function getEventConfig(eventType) {
  switch (eventType) {
    case 'payment_triage_started':
      return {
        icon: <Bell className="h-3.5 w-3.5" />,
        iconClass: 'bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400',
      };
    case 'payment_l1_guidance':
      return {
        icon: <Bell className="h-3.5 w-3.5" />,
        iconClass: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-400',
      };
    case 'payment_l2_escalation':
      return {
        icon: <Bell className="h-3.5 w-3.5" />,
        iconClass: 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-400',
      };
    case 'approval_requested':
      return {
        icon: <ShieldAlert className="h-3.5 w-3.5" />,
        iconClass: 'bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400',
      };
    case 'flow_completed':
      return {
        icon: <CheckCircle2 className="h-3.5 w-3.5" />,
        iconClass: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400',
      };
    default:
      return {
        icon: <Bell className="h-3.5 w-3.5" />,
        iconClass: 'bg-muted text-muted-foreground',
      };
  }
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function FlowNotificationCard({ message }) {
  const { resolvedTheme } = useTheme();
  const shikiTheme = resolvedTheme?.includes('dark') ? ['dracula'] : ['github-light'];

  const content = message?.data ?? '';
  const eventType = message?.metadata?.eventType ?? 'notification';
  const nodeName = message?.metadata?.nodeName ?? '';
  const [expanded, setExpanded] = useState(false);

  // "↩ Resuming" — render as a minimal inline pill, not a full card
  if (eventType === 'execution_resumed') {
    return (
      <div className="flex items-center gap-1.5 py-1 text-xs text-foreground/75 dark:text-foreground/70">
        <CornerDownRight className="h-3 w-3 flex-shrink-0" />
        <span>{content || `Resuming: ${nodeName}`}</span>
      </div>
    );
  }

  const { icon, iconClass } = getEventConfig(eventType);
  const { textPart, jsonPart } = splitContentAtJson(content);

  let parsedJson = null;
  if (jsonPart) {
    try {
      parsedJson = JSON.parse(jsonPart);
    } catch {
      // malformed — fall through and show as raw text
    }
  }

  return (
    <div className="w-full rounded-xl border border-border/50 bg-muted/20 dark:bg-zinc-900/40 dark:border-zinc-800 overflow-hidden">
      {/* header */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border/30 dark:border-zinc-800">
        <div
          className={cn(
            'flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full',
            iconClass
          )}
        >
          {icon}
        </div>
        {nodeName && (
          <span className="text-xs font-medium text-foreground truncate">{nodeName}</span>
        )}
      </div>

      {/* text body */}
      {textPart && <div className="px-3 py-2.5 space-y-0.5">{renderContent(textPart)}</div>}

      {/* JSON section */}
      {parsedJson !== null && (
        <div className="border-t border-border/30 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex w-full items-center gap-1.5 px-3 py-2 text-xs text-foreground/70 hover:text-foreground hover:bg-muted/40 transition-colors"
          >
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5 flex-shrink-0" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 flex-shrink-0" />
            )}
            <span>{expanded ? 'Hide details' : 'Show details'}</span>
          </button>
          {expanded && (
            <div className="px-3 pb-3 max-h-96 overflow-y-auto">
              <Streamdown plugins={{ code }} shikiTheme={shikiTheme}>
                {`\`\`\`json\n${JSON.stringify(parsedJson, null, 2)}\n\`\`\``}
              </Streamdown>
            </div>
          )}
        </div>
      )}

      {/* fallback: jsonPart that failed to parse — show as raw text */}
      {jsonPart && parsedJson === null && (
        <div className="px-3 pb-2.5 text-sm text-foreground whitespace-pre-wrap">{jsonPart}</div>
      )}
    </div>
  );
}

FlowNotificationCard.propTypes = {
  message: PropTypes.shape({
    data: PropTypes.string,
    metadata: PropTypes.shape({
      eventType: PropTypes.string,
      nodeName: PropTypes.string,
    }),
  }),
};
