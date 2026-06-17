import { useState } from 'react';
import PropTypes from 'prop-types';
import { Streamdown } from 'streamdown';
import { useTheme } from 'next-themes';
import { code } from '@streamdown/code';
import { IconChevronDown } from '@tabler/icons-react';

import {
  PAYLOAD_STREAMDOWN_CLASS,
  PAYLOAD_STREAMDOWN_CONTROLS,
  resolveExecutionPayloadSections,
  toCodeMarkdown,
  toPayloadMarkdown,
} from '@/utils/flow-execution-payload';

function PayloadSection({ label, children, defaultOpen = true, badge = 'json' }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-lg border border-border">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between px-3 py-2 transition-colors hover:bg-muted/30"
      >
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          {label}
        </span>
        <div className="flex items-center gap-2">
          <span className="rounded bg-muted px-1.5 py-px text-[9px] font-medium text-muted-foreground">
            {badge}
          </span>
          <IconChevronDown
            size={13}
            className="text-muted-foreground transition-transform"
            style={{ transform: open ? 'none' : 'rotate(-90deg)' }}
          />
        </div>
      </button>
      {open && <div className="border-t border-border px-2 pb-2">{children}</div>}
    </div>
  );
}

PayloadSection.propTypes = {
  label: PropTypes.string.isRequired,
  children: PropTypes.node.isRequired,
  defaultOpen: PropTypes.bool,
  badge: PropTypes.string,
};

export function FlowExecutionPayloadSections({
  nodeInput,
  nodeOutput,
  isFailed = false,
  isStreaming = false,
  className = 'mt-2 space-y-2',
}) {
  const { resolvedTheme } = useTheme();
  const shikiTheme = resolvedTheme?.includes('dark') ? ['dracula'] : ['github-light'];
  const sections = resolveExecutionPayloadSections({ nodeInput, nodeOutput, isFailed });

  if (!sections.hasExecutionPayload) {
    return null;
  }

  return (
    <div className={className} data-testid="flow-execution-payload-sections">
      {sections.hasNodeInputCode && (
        <PayloadSection label="node config code" defaultOpen badge={sections.nodeInputCodeLanguage}>
          <div className="max-h-56 overflow-auto rounded-md bg-background">
            <Streamdown
              className={PAYLOAD_STREAMDOWN_CLASS}
              controls={PAYLOAD_STREAMDOWN_CONTROLS}
              plugins={{ code }}
              animated={{ animation: 'fadeIn' }}
              isAnimating={isStreaming}
              shikiTheme={shikiTheme}
            >
              {toCodeMarkdown(sections.nodeInputConfigCode, sections.nodeInputCodeLanguage)}
            </Streamdown>
          </div>
        </PayloadSection>
      )}

      {sections.hasStreamInput && (
        <PayloadSection label="Node Input" defaultOpen>
          <div className="max-h-56 overflow-auto rounded-md bg-background text-[11px] leading-relaxed">
            <Streamdown
              className={PAYLOAD_STREAMDOWN_CLASS}
              controls={PAYLOAD_STREAMDOWN_CONTROLS}
              plugins={{ code }}
              animated={{ animation: 'fadeIn' }}
              isAnimating={isStreaming}
              shikiTheme={shikiTheme}
            >
              {toPayloadMarkdown(nodeInput)}
            </Streamdown>
          </div>
        </PayloadSection>
      )}

      {sections.hasStreamOutput && (
        <PayloadSection label="Node Output" defaultOpen>
          <div className="max-h-56 overflow-auto rounded-md bg-background text-[11px] leading-relaxed">
            <Streamdown
              className={PAYLOAD_STREAMDOWN_CLASS}
              controls={PAYLOAD_STREAMDOWN_CONTROLS}
              plugins={{ code }}
              animated={{ animation: 'fadeIn' }}
              isAnimating={isStreaming}
              shikiTheme={shikiTheme}
            >
              {toPayloadMarkdown(sections.resolvedNodeOutput)}
            </Streamdown>
          </div>
        </PayloadSection>
      )}
    </div>
  );
}

FlowExecutionPayloadSections.propTypes = {
  nodeInput: PropTypes.oneOfType([PropTypes.object, PropTypes.string]),
  nodeOutput: PropTypes.oneOfType([PropTypes.object, PropTypes.string]),
  isFailed: PropTypes.bool,
  isStreaming: PropTypes.bool,
  className: PropTypes.string,
};

export default FlowExecutionPayloadSections;
