import { useState } from 'react';
import PropTypes from 'prop-types';
import { Streamdown } from 'streamdown';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useTheme } from 'next-themes';
import { code } from '@streamdown/code';

import { Separator } from '@/components/ui/separator';
import { IconChevronDown, IconChevronUp } from '@tabler/icons-react';

/**
 * Node Configuration Panel Component
 * Displays and edits node inputs, outputs, dependencies, and configuration
 */
export function NodeConfigPanel({ node, nodes, edges, onUpdateNode }) {
  const { resolvedTheme } = useTheme();
  const shikiTheme = resolvedTheme?.includes('dark') ? ['dracula'] : ['github-light'];
  const [showConfig, setShowConfig] = useState(true);
  const [showExecutionPayload, setShowExecutionPayload] = useState(true);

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
  const isFailedStatus = ['failed', 'error'].includes(nodeStatus);
  const hasStreamInput = nodeExecutionDetails?.nodeInput !== undefined;
  const hasStreamOutput =
    nodeExecutionDetails?.nodeOutput !== undefined || (isFailedStatus && !!nodeExecutionDetails);
  const hasExecutionPayload = hasStreamInput || hasStreamOutput;
  const nodeInputConfigCode =
    nodeExecutionDetails?.nodeInput &&
    typeof nodeExecutionDetails.nodeInput === 'object' &&
    nodeExecutionDetails.nodeInput !== null
      ? nodeExecutionDetails.nodeInput?.node_config?.code
      : '';
  const nodeInputCodeLanguage =
    nodeExecutionDetails?.nodeInput &&
    typeof nodeExecutionDetails.nodeInput === 'object' &&
    nodeExecutionDetails.nodeInput !== null
      ? nodeExecutionDetails.nodeInput?.node_config?.language
      : '';
  const hasNodeInputCode = typeof nodeInputConfigCode === 'string' && nodeInputConfigCode.trim();
  const payloadStreamdownClass =
    'prose prose-sm max-w-none dark:prose-invert flow-builder__payload-wrap';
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

  return (
    <div className="space-y-3 p-3">
      {/* Node Info */}
      <div>
        <h3 className="text-lg font-semibold">{node.data?.label || 'Untitled Node'}</h3>
        <p className="text-sm text-muted-foreground mt-0.5">
          {node.data?.description || 'No description'}
        </p>
        <div className="flex gap-2 mt-1.5">
          <span className="px-2 py-1 text-xs rounded border bg-background">
            {node.data?.nodeType || 'Unknown'}
          </span>
          <span className="px-2 py-1 text-xs rounded bg-secondary text-secondary-foreground">
            {node.data?.status || 'Idle'}
          </span>
        </div>
      </div>

      <Separator />

      {/* Latest Stream Execution Payload */}
      {hasExecutionPayload && (
        <>
          <div>
            <button
              type="button"
              className="flex items-center justify-between w-full text-sm font-medium"
              onClick={() => setShowExecutionPayload(!showExecutionPayload)}
            >
              <span>Latest Stream Payload</span>
              {showExecutionPayload ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
            </button>
            {showExecutionPayload && (
              <div className="mt-1.5">
                {hasNodeInputCode && (
                  <div>
                    <Label className="text-xs">node_config.code</Label>
                    <div className="mt-1 max-h-56 overflow-auto rounded border bg-muted/40 p-1.5">
                      <Streamdown
                        className={payloadStreamdownClass}
                        controls={payloadStreamdownControls}
                        plugins={{
                          code,
                        }}
                        shikiTheme={shikiTheme}
                      >
                        {toCodeMarkdown(nodeInputConfigCode, nodeInputCodeLanguage)}
                      </Streamdown>
                    </div>
                  </div>
                )}

                {hasStreamInput && (
                  <div className={hasNodeInputCode ? 'mt-3' : ''}>
                    <Label className="text-xs">Node Input</Label>
                    <div className="mt-1 max-h-56 overflow-auto rounded border border-border bg-muted/40 p-1.5 text-[11px] leading-relaxed">
                      <Streamdown
                        className={payloadStreamdownClass}
                        controls={payloadStreamdownControls}
                        plugins={{
                          code,
                        }}
                        shikiTheme={shikiTheme}
                      >
                        {toPayloadMarkdown(nodeExecutionDetails.nodeInput)}
                      </Streamdown>
                    </div>
                  </div>
                )}

                {hasStreamInput && hasStreamOutput && (
                  <div className="py-5">
                    <Separator />
                  </div>
                )}

                {hasStreamOutput && (
                  <div>
                    <Label className="text-xs">Node Output</Label>
                    <div className="mt-1 max-h-56 overflow-auto rounded border border-border bg-muted/40 p-1.5 text-[11px] leading-relaxed">
                      <Streamdown
                        className={payloadStreamdownClass}
                        controls={payloadStreamdownControls}
                        plugins={{
                          code,
                        }}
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
                )}
              </div>
            )}
          </div>
        </>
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
  nodes: PropTypes.array.isRequired,
  edges: PropTypes.array.isRequired,
  onUpdateNode: PropTypes.func.isRequired,
};
