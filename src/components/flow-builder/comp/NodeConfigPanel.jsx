import { memo, useState, useMemo } from 'react';
import PropTypes from 'prop-types';
import { Streamdown } from 'streamdown';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useTheme } from 'next-themes';
import { code } from '@streamdown/code';
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';
import { IconChevronDown, IconChevronUp, IconBook2, IconX } from '@tabler/icons-react';
import { NODE_LIBRARY_MAP } from '../node-library';
import { AgentIcon } from '../../agent-icon';
import { FALLBACK_ICONS, ICON_ACCENTS, getHashedIconIndex, getHashedAccentIndex } from '../utils';

/**
 * Node Configuration Panel Component
 * Displays and edits node inputs, outputs, and configuration
 */
export function NodeConfigPanel({ node, onUpdateNode, onClose }) {
  const { resolvedTheme } = useTheme();
  const shikiTheme = resolvedTheme?.includes('dark') ? ['dracula'] : ['github-light'];
  const [showConfig, setShowConfig] = useState(true);
  const [showExecutionPayload, setShowExecutionPayload] = useState(true);

  // Get node icon using same logic as canvas nodes (must be before early return)
  const fallbackIcon = useMemo(() => {
    if (!node?.id) return IconBook2;

    const baseIndex = getHashedIconIndex(node.id);

    if (node.data?.nodeIndex !== undefined) {
      const adjustedIndex =
        (baseIndex + Math.floor(node.data.nodeIndex / 2)) % FALLBACK_ICONS.length;
      return FALLBACK_ICONS[adjustedIndex];
    }

    return FALLBACK_ICONS[baseIndex];
  }, [node?.id, node?.data?.nodeIndex]);

  const iconAccentColor = useMemo(() => {
    if (!node?.id || node?.data?.icon || NODE_LIBRARY_MAP[node?.data?.nodeType]?.icon) return null;

    const baseIndex = getHashedAccentIndex(node.id);

    if (node.data?.nodeIndex !== undefined) {
      const adjustedIndex = (baseIndex + Math.floor(node.data.nodeIndex / 3)) % ICON_ACCENTS.length;
      return ICON_ACCENTS[adjustedIndex];
    }

    return ICON_ACCENTS[baseIndex];
  }, [node?.id, node?.data?.icon, node?.data?.nodeType, node?.data?.nodeIndex]);

  if (!node) {
    return (
      <div className="p-4">
        <p className="text-sm text-muted-foreground">Select a node to configure</p>
      </div>
    );
  }

  // Initialize inputs if not present
  const nodeInputs = node.data?.inputs || {};
  const nodeOutputs = node.data?.outputs || {};
  const nodeConfig = node.data?.config || {};
  const isIfElse = node.data?.nodeType === 'if_else';
  const hasInputFields = Object.keys(nodeInputs).length > 0;
  const hasOutputFields = Object.keys(nodeOutputs).length > 0;
  const shouldShowConfigSection = hasInputFields || hasOutputFields;
  const nodeExecutionDetails = node.data?.executionDetails || null;
  const nodeStatus = String(node.data?.status || '').toLowerCase();
  const isPayloadStreaming = nodeStatus === 'streaming';
  const isFailedStatus = ['failed', 'error'].includes(nodeStatus);
  const hasStreamInput = nodeExecutionDetails?.nodeInput !== undefined;
  const hasStreamOutput =
    (nodeExecutionDetails?.nodeOutput !== undefined && nodeExecutionDetails?.nodeOutput !== null) ||
    (isFailedStatus && !!nodeExecutionDetails);
  const hasExecutionPayload = hasStreamInput || hasStreamOutput;
  const nodeInputConfigCode =
    nodeExecutionDetails?.nodeInput &&
    typeof nodeExecutionDetails.nodeInput === 'object' &&
    nodeExecutionDetails.nodeInput !== null
      ? nodeExecutionDetails.nodeInput?.node_config?.code
      : '';
  const nodeInputCodeLanguage =
    (nodeExecutionDetails?.nodeInput &&
    typeof nodeExecutionDetails.nodeInput === 'object' &&
    nodeExecutionDetails.nodeInput !== null
      ? nodeExecutionDetails.nodeInput?.node_config?.language
      : '') || 'code';
  const hasNodeInputCode = typeof nodeInputConfigCode === 'string' && nodeInputConfigCode.trim();
  const payloadStreamdownClass =
    'prose prose-sm max-w-none dark:prose-invert flow-builder__payload-wrap stream-code-container';
  const payloadStreamdownControls = {
    code: true,
    table: false,
    mermaid: false,
  };

  const tryFormatJsonString = (value) => {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return value;
    const isJsonLike =
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'));
    if (!isJsonLike) return null;
    try {
      const parsed = JSON.parse(trimmed);
      return JSON.stringify(parsed, null, 2);
    } catch {
      return null;
    }
  };

  const formatExecutionPayload = (payload) => {
    if (payload === undefined) {
      return 'Not available';
    }
    if (payload === null) {
      return 'null';
    }

    if (typeof payload === 'string') {
      const formattedString = tryFormatJsonString(payload);
      return formattedString ?? payload;
    }

    try {
      return JSON.stringify(payload, null, 2);
    } catch {
      return String(payload);
    }
  };

  const toPayloadMarkdown = (payload) => {
    const formatted = formatExecutionPayload(payload);
    return `\`\`\`json\n${formatted}\n\`\`\``;
  };

  const toCodeMarkdown = (code, language) => {
    const resolvedLanguage = typeof language === 'string' ? language.trim() : '';
    const trimmedCode =
      typeof code === 'string' ? code.replace(/^\n+/, '').replace(/\n+$/, '') : code;
    return `\`\`\`${resolvedLanguage || 'javascript'}\n${trimmedCode}\n\`\`\``;
  };

  const handleUpdateConfig = (field, value) => {
    const updatedConfig = {
      ...nodeConfig,
      [field]: value,
    };

    onUpdateNode({
      ...node,
      data: {
        ...node.data,
        config: updatedConfig,
      },
    });
  };

  const isAgent = node.data?.nodeType === 'agent';
  const NodeIcon = node.data?.icon || NODE_LIBRARY_MAP[node.data?.nodeType]?.icon || fallbackIcon;
  const libraryMeta = NODE_LIBRARY_MAP[node.data?.nodeType] || {};
  const nodeCategory = isAgent ? 'AI Agent' : libraryMeta.category || 'Node';

  // Status badge configuration
  const statusConfig = {
    idle: { bg: 'bg-slate-100', text: 'text-slate-600', label: 'Idle' },
    executing: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Executing' },
    completed: { bg: 'bg-green-100', text: 'text-green-700', label: 'Completed' },
    failed: { bg: 'bg-red-100', text: 'text-red-700', label: 'Failed' },
    error: { bg: 'bg-red-100', text: 'text-red-700', label: 'Error' },
  };
  const currentStatus = String(node.data?.status || 'idle').toLowerCase();
  const statusInfo = statusConfig[currentStatus] || statusConfig.idle;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Node Header with Icon, Badge, and Status */}
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <div
          className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg border"
          style={
            iconAccentColor
              ? {
                  color: iconAccentColor,
                  borderColor: `${iconAccentColor}33`,
                  background: `linear-gradient(180deg, ${iconAccentColor}0A 0%, ${iconAccentColor}15 100%)`,
                }
              : {
                  background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                  borderColor: 'rgba(102, 126, 234, 0.3)',
                  color: '#fff',
                }
          }
        >
          {isAgent && node.data?.agentAvatar ? (
            <AgentIcon avatar={node.data.agentAvatar} />
          ) : (
            <NodeIcon size={20} stroke={1.8} />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="truncate text-sm font-semibold text-foreground">
            {isAgent ? node.data?.agentName || 'Agent' : node.data?.label || 'Untitled Node'}
          </p>
          <span className="text-xs text-muted-foreground">{nodeCategory}</span>
        </div>
        <span
          className={cn(
            'flex-shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold',
            statusInfo.bg,
            statusInfo.text
          )}
        >
          {statusInfo.label}
        </span>
        {onClose && (
          <button
            onClick={onClose}
            className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Close node details"
          >
            <IconX size={14} stroke={2} />
          </button>
        )}
      </div>

      <Separator />

      {/* Latest Stream Execution Payload */}
      {hasExecutionPayload && (
        <div className="overflow-y-auto">
          {hasNodeInputCode && (
            <IOSection label="node config code" defaultOpen code={nodeInputCodeLanguage}>
              <div className="overflow-auto rounded-[8px] border border-border">
                <div className="max-h-56 overflow-y-auto overflow-x-auto bg-background">
                  <Streamdown
                    className={payloadStreamdownClass}
                    controls={payloadStreamdownControls}
                    plugins={{
                      code,
                    }}
                    animated={{ animation: 'fadeIn' }}
                    isAnimating={isPayloadStreaming}
                    shikiTheme={shikiTheme}
                  >
                    {toCodeMarkdown(nodeInputConfigCode, nodeInputCodeLanguage)}
                  </Streamdown>
                </div>
              </div>
            </IOSection>
          )}

          {hasStreamInput && (
            <IOSection label="Node Input" defaultOpen>
              <div className="overflow-hidden rounded-xl border border-border">
                <div className="max-h-56 overflow-y-auto overflow-x-auto bg-background text-[11px] leading-relaxed">
                  <Streamdown
                    className={payloadStreamdownClass}
                    controls={payloadStreamdownControls}
                    plugins={{
                      code,
                    }}
                    animated={{ animation: 'fadeIn' }}
                    isAnimating={isPayloadStreaming}
                    shikiTheme={shikiTheme}
                  >
                    {toPayloadMarkdown(nodeExecutionDetails.nodeInput)}
                  </Streamdown>
                </div>
              </div>
            </IOSection>
          )}

          {hasStreamOutput && (
            <IOSection label="Node Output" defaultOpen>
              <div className="overflow-hidden rounded-xl border border-border">
                <div className="max-h-56 overflow-y-auto overflow-x-auto bg-background text-[11px] leading-relaxed">
                  <Streamdown
                    className={payloadStreamdownClass}
                    controls={payloadStreamdownControls}
                    plugins={{
                      code,
                    }}
                    animated={{ animation: 'fadeIn' }}
                    isAnimating={isPayloadStreaming}
                    shikiTheme={shikiTheme}
                  >
                    {toPayloadMarkdown(
                      nodeExecutionDetails?.nodeOutput !== undefined
                        ? nodeExecutionDetails.nodeOutput
                        : {
                            error: 'Execution failed',
                            details: nodeExecutionDetails,
                          }
                    )}
                  </Streamdown>
                </div>
              </div>
            </IOSection>
          )}
        </div>
      )}

      {shouldShowConfigSection && (
        <>
          <Separator />

          {/* Configuration Section */}
          <div>
            <button
              type="button"
              className="flex items-center justify-between w-full text-sm font-medium"
              onClick={() => setShowConfig(!showConfig)}
            >
              <span>Configuration</span>
              {showConfig ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
            </button>
            {showConfig && (
              <div className="mt-2 space-y-2">
                {isIfElse && (
                  <div>
                    <Label className="text-xs">Condition</Label>
                    <Textarea
                      className="h-20 text-xs font-mono"
                      value={nodeConfig.condition || ''}
                      onChange={(e) => handleUpdateConfig('condition', e.target.value)}
                      placeholder="e.g., variables.auto_remediable == true"
                    />
                  </div>
                )}

                <div>
                  <Label className="text-xs">Operation</Label>
                  <Input
                    className="h-8 text-xs"
                    value={nodeConfig.operation || ''}
                    onChange={(e) => handleUpdateConfig('operation', e.target.value)}
                    placeholder="e.g., add, multiply, calculate"
                  />
                </div>

                <div>
                  <Label className="text-xs">Formula</Label>
                  <Textarea
                    className="h-20 text-xs font-mono"
                    value={nodeConfig.formula || ''}
                    onChange={(e) => handleUpdateConfig('formula', e.target.value)}
                    placeholder="e.g., {{ input.a }} + {{ input.b }}"
                  />
                </div>

                <div>
                  <Label className="text-xs">Timeout (ms)</Label>
                  <Input
                    className="h-8 text-xs"
                    type="number"
                    value={nodeConfig.timeout || 30000}
                    onChange={(e) =>
                      handleUpdateConfig('timeout', parseInt(e.target.value) || 30000)
                    }
                  />
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

NodeConfigPanel.propTypes = {
  node: PropTypes.object,
  onUpdateNode: PropTypes.func.isRequired,
  onClose: PropTypes.func,
};

export const MemoNodeConfigPanel = memo(NodeConfigPanel);

function IOSection({ label, children, defaultOpen = true, code = 'json' }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border-b border-border">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-2.5 transition-colors hover:bg-muted/30"
      >
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          {label}
        </span>

        <div className="flex items-center gap-2">
          <span className="rounded bg-muted px-1.5 py-px text-[9px] font-medium text-muted-foreground">
            {code}
          </span>

          <IconChevronDown
            size={13}
            className="text-muted-foreground transition-transform"
            style={{ transform: open ? 'none' : 'rotate(-90deg)' }}
          />
        </div>
      </button>

      {open && <div className="px-3 pb-3">{children}</div>}
    </div>
  );
}
