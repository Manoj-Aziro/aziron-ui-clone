import { useState } from 'react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';
import { Streamdown } from 'streamdown';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { IconPlus, IconTrash, IconChevronDown, IconChevronUp } from '@tabler/icons-react';

/**
 * Node Configuration Panel Component
 * Displays and edits node inputs, outputs, dependencies, and configuration
 */
export function NodeConfigPanel({ node, nodes, edges, onUpdateNode }) {
  const [showInputs, setShowInputs] = useState(true);
  const [showOutputs, setShowOutputs] = useState(true);
  const [showDependencies, setShowDependencies] = useState(true);
  const [showConfig, setShowConfig] = useState(true);
  const [showExecutionPayload, setShowExecutionPayload] = useState(true);

  if (!node) {
    return (
      <div className="p-4">
        <p className="text-sm text-muted-foreground">Select a node to configure</p>
      </div>
    );
  }

  // Get node dependencies from edges
  const incomingEdges = edges.filter((edge) => edge.target === node.id);
  const dependencies = incomingEdges.map((edge) => {
    const sourceNode = nodes.find((n) => n.id === edge.source);
    return {
      id: edge.source,
      name: sourceNode?.data?.label || 'Unknown',
      type: sourceNode?.data?.nodeType || 'unknown',
      outputs: sourceNode?.data?.outputs || {},
    };
  });

  // Initialize inputs if not present
  const nodeInputs = node.data?.inputs || {};
  const nodeOutputs = node.data?.outputs || {};
  const nodeConfig = node.data?.config || {};
  const nodeExecutionDetails = node.data?.executionDetails || null;
  const hasStreamInput = nodeExecutionDetails?.nodeInput !== undefined;
  const hasStreamOutput = nodeExecutionDetails?.nodeOutput !== undefined;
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
    'prose prose-sm max-w-none dark:prose-invert flow-builder__payload-streamdown';
  const payloadStreamdownControls = {
    code: false,
    table: false,
    mermaid: false,
  };

  const formatExecutionPayload = (payload) => {
    if (payload === undefined) {
      return 'Not available';
    }
    if (payload === null) {
      return 'null';
    }
    if (typeof payload === 'string') {
      return payload;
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
    return `\`\`\`${resolvedLanguage || 'javascript'}\n${code}\n\`\`\``;
  };

  // Helper to auto-suggest mappings for unmapped inputs
  const suggestMappings = () => {
    if (dependencies.length === 0) return;

    const updatedInputs = { ...nodeInputs };
    let hasChanges = false;

    // For each input that is configured to come from a node but missing sourceNode
    Object.entries(updatedInputs).forEach(([key, input]) => {
      if (input.source === 'node' && !input.sourceNode && dependencies.length > 0) {
        // Auto-assign first dependency
        const firstDep = dependencies[0];
        const outputKeys = Object.keys(firstDep.outputs);

        updatedInputs[key] = {
          ...input,
          sourceNode: firstDep.id,
          sourceOutput: outputKeys[0] || 'result',
        };
        hasChanges = true;
      }
    });

    if (hasChanges) {
      onUpdateNode({
        ...node,
        data: {
          ...node.data,
          inputs: updatedInputs,
        },
      });
      toast.success('Auto-mapped inputs from dependencies');
    }
  };

  const handleAddInput = () => {
    const newInputKey = `input_${Object.keys(nodeInputs).length + 1}`;
    const updatedInputs = {
      ...nodeInputs,
      [newInputKey]: {
        type: 'string',
        required: false,
        default: '',
        description: '',
        source: 'user',
        value: null,
      },
    };

    onUpdateNode({
      ...node,
      data: {
        ...node.data,
        inputs: updatedInputs,
      },
    });
  };

  const handleUpdateInput = (key, field, value) => {
    const currentInput = nodeInputs[key];
    const updatedInput = {
      ...currentInput,
      [field]: value,
    };

    // If type is being changed, convert the value accordingly
    if (field === 'type' && currentInput.value !== null && currentInput.value !== undefined) {
      if (value === 'number') {
        // Convert to number
        const numValue = parseFloat(currentInput.value);
        updatedInput.value = isNaN(numValue) ? null : numValue;
      } else if (value === 'boolean') {
        // Convert to boolean
        updatedInput.value = currentInput.value === 'true' || currentInput.value === true;
      } else if (value === 'string') {
        // Convert to string
        updatedInput.value = String(currentInput.value);
      }
    }

    const updatedInputs = {
      ...nodeInputs,
      [key]: updatedInput,
    };

    onUpdateNode({
      ...node,
      data: {
        ...node.data,
        inputs: updatedInputs,
      },
    });
  };

  const handleDeleteInput = (key) => {
    const updatedInputs = { ...nodeInputs };
    delete updatedInputs[key];

    onUpdateNode({
      ...node,
      data: {
        ...node.data,
        inputs: updatedInputs,
      },
    });
  };

  const handleAddOutput = () => {
    const newOutputKey = `output_${Object.keys(nodeOutputs).length + 1}`;
    const updatedOutputs = {
      ...nodeOutputs,
      [newOutputKey]: {
        type: 'string',
        description: '',
        value: null,
      },
    };

    onUpdateNode({
      ...node,
      data: {
        ...node.data,
        outputs: updatedOutputs,
      },
    });
  };

  const handleUpdateOutput = (key, field, value) => {
    const updatedOutputs = {
      ...nodeOutputs,
      [key]: {
        ...nodeOutputs[key],
        [field]: value,
      },
    };

    onUpdateNode({
      ...node,
      data: {
        ...node.data,
        outputs: updatedOutputs,
      },
    });
  };

  const handleDeleteOutput = (key) => {
    const updatedOutputs = { ...nodeOutputs };
    delete updatedOutputs[key];

    onUpdateNode({
      ...node,
      data: {
        ...node.data,
        outputs: updatedOutputs,
      },
    });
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
              <div className="mt-1.5 space-y-1.5">
                <div className="p-1.5 border rounded text-xs">
                  <p className="text-muted-foreground">
                    Event:{' '}
                    <span className="font-medium text-foreground">
                      {nodeExecutionDetails.eventType}
                    </span>
                  </p>
                  <p className="text-muted-foreground">
                    Updated:{' '}
                    <span className="font-medium text-foreground">
                      {nodeExecutionDetails.timestamp || 'N/A'}
                    </span>
                  </p>
                </div>

                {hasNodeInputCode && (
                  <div>
                    <Label className="text-xs">node_config.code</Label>
                    <div className="mt-1 max-h-56 overflow-auto rounded border bg-muted/40 p-1.5">
                      <Streamdown
                        className={payloadStreamdownClass}
                        controls={payloadStreamdownControls}
                      >
                        {toCodeMarkdown(nodeInputConfigCode, nodeInputCodeLanguage)}
                      </Streamdown>
                    </div>
                  </div>
                )}

                {hasStreamInput && (
                  <div>
                    <Label className="text-xs">node_input</Label>
                    <div className="mt-1 max-h-56 overflow-auto rounded border bg-muted/40 p-1.5 text-[11px] leading-relaxed">
                      <Streamdown
                        className={payloadStreamdownClass}
                        controls={payloadStreamdownControls}
                      >
                        {toPayloadMarkdown(nodeExecutionDetails.nodeInput)}
                      </Streamdown>
                    </div>
                  </div>
                )}

                {hasStreamOutput && (
                  <div>
                    <Label className="text-xs">node_output</Label>
                    <div className="mt-1 max-h-56 overflow-auto rounded border bg-muted/40 p-1.5 text-[11px] leading-relaxed">
                      <Streamdown
                        className={payloadStreamdownClass}
                        controls={payloadStreamdownControls}
                      >
                        {toPayloadMarkdown(nodeExecutionDetails.nodeOutput)}
                      </Streamdown>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          <Separator />
        </>
      )}

      {/* Dependencies Section */}
      <div>
        <button
          type="button"
          className="flex items-center justify-between w-full text-sm font-medium"
          onClick={() => setShowDependencies(!showDependencies)}
        >
          <span>Dependencies ({dependencies.length})</span>
          {showDependencies ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
        </button>
        {showDependencies && (
          <div className="mt-2 space-y-2">
            {dependencies.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No dependencies - This node can run immediately
              </p>
            ) : (
              <>
                {dependencies.map((dep) => (
                  <div key={dep.id} className="p-2 border rounded text-sm">
                    <div className="font-medium">{dep.name}</div>
                    <div className="text-muted-foreground text-xs">Type: {dep.type}</div>
                    <div className="text-muted-foreground text-xs">
                      Outputs: {Object.keys(dep.outputs).length}
                    </div>
                  </div>
                ))}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={suggestMappings}
                  className="w-full mt-2"
                >
                  Auto-Map Inputs
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      <Separator />

      {/* Input Mappings Visualization */}
      {dependencies.length > 0 && (
        <>
          <div>
            <h4 className="text-sm font-medium mb-2">Data Flow Mappings</h4>
            <div className="space-y-2 p-3 bg-muted/50 rounded-lg">
              {dependencies.map((dep) => {
                const mappedInputs = Object.entries(nodeInputs).filter(
                  ([, input]) => input.source === 'node' && input.sourceNode === dep.id
                );

                return (
                  <div key={dep.id} className="text-xs space-y-1">
                    <div className="font-medium text-muted-foreground">{dep.name}</div>
                    {mappedInputs.length === 0 ? (
                      <div className="text-muted-foreground italic pl-2">
                        No mappings configured
                      </div>
                    ) : (
                      mappedInputs.map(([inputKey, input]) => (
                        <div key={inputKey} className="flex items-center gap-2 pl-2">
                          <span className="px-1.5 py-0.5 bg-blue-500/20 text-blue-400 rounded">
                            {input.sourceOutput || 'result'}
                          </span>
                          <span>→</span>
                          <span className="px-1.5 py-0.5 bg-green-500/20 text-green-400 rounded">
                            {inputKey}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <Separator />
        </>
      )}

      {/* Inputs Section */}
      <div>
        <button
          type="button"
          className="flex items-center justify-between w-full text-sm font-medium"
          onClick={() => setShowInputs(!showInputs)}
        >
          <span>Inputs ({Object.keys(nodeInputs).length})</span>
          {showInputs ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
        </button>
        {showInputs && (
          <div className="mt-2 space-y-3">
            {Object.entries(nodeInputs).map(([key, input]) => (
              <div key={key} className="p-3 border rounded space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium">{key}</Label>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteInput(key)}
                    className="h-6 w-6 p-0"
                  >
                    <IconTrash size={14} />
                  </Button>
                </div>

                <div className="space-y-2">
                  <div>
                    <Label className="text-xs">Type</Label>
                    <Select
                      value={input.type || 'string'}
                      onValueChange={(value) => handleUpdateInput(key, 'type', value)}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="string">String</SelectItem>
                        <SelectItem value="number">Number</SelectItem>
                        <SelectItem value="boolean">Boolean</SelectItem>
                        <SelectItem value="object">Object</SelectItem>
                        <SelectItem value="array">Array</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-xs">Source</Label>
                    <Select
                      value={input.source || 'user'}
                      onValueChange={(value) => handleUpdateInput(key, 'source', value)}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="user">User Input</SelectItem>
                        <SelectItem value="node">From Node</SelectItem>
                        <SelectItem value="global">Global Variable</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {input.source === 'node' && (
                    <>
                      <div>
                        <Label className="text-xs">Source Node</Label>
                        <Select
                          value={input.sourceNode || ''}
                          onValueChange={(value) => handleUpdateInput(key, 'sourceNode', value)}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder="Select node" />
                          </SelectTrigger>
                          <SelectContent>
                            {dependencies.map((dep) => (
                              <SelectItem key={dep.id} value={dep.id}>
                                {dep.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="text-xs">Source Output Field</Label>
                        {input.sourceNode &&
                          (() => {
                            const sourceNode = nodes.find((n) => n.id === input.sourceNode);
                            const sourceOutputs = sourceNode?.data?.outputs || {};
                            const outputKeys = Object.keys(sourceOutputs);

                            return outputKeys.length > 0 ? (
                              <Select
                                value={input.sourceOutput || ''}
                                onValueChange={(value) =>
                                  handleUpdateInput(key, 'sourceOutput', value)
                                }
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue placeholder="Select output field" />
                                </SelectTrigger>
                                <SelectContent>
                                  {outputKeys.map((outputKey) => (
                                    <SelectItem key={outputKey} value={outputKey}>
                                      {outputKey} ({sourceOutputs[outputKey].type})
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <Input
                                className="h-8 text-xs"
                                value={input.sourceOutput || ''}
                                onChange={(e) =>
                                  handleUpdateInput(key, 'sourceOutput', e.target.value)
                                }
                                placeholder="output field name"
                              />
                            );
                          })()}
                      </div>
                    </>
                  )}

                  {input.source === 'user' && (
                    <div>
                      <Label className="text-xs">Value</Label>
                      {input.type === 'boolean' ? (
                        <Select
                          value={input.value === null ? 'null' : String(input.value)}
                          onValueChange={(value) =>
                            handleUpdateInput(
                              key,
                              'value',
                              value === 'null' ? null : value === 'true'
                            )
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="true">True</SelectItem>
                            <SelectItem value="false">False</SelectItem>
                            <SelectItem value="null">Not Set</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : (
                        <Input
                          className="h-8 text-xs"
                          type={input.type === 'number' ? 'number' : 'text'}
                          value={input.value ?? ''}
                          onChange={(e) =>
                            handleUpdateInput(
                              key,
                              'value',
                              input.type === 'number'
                                ? e.target.value === ''
                                  ? null
                                  : parseFloat(e.target.value)
                                : e.target.value
                            )
                          }
                          placeholder={`Enter ${input.type} value`}
                        />
                      )}
                    </div>
                  )}

                  <div>
                    <Label className="text-xs">Description</Label>
                    <Textarea
                      className="h-16 text-xs"
                      value={input.description || ''}
                      onChange={(e) => handleUpdateInput(key, 'description', e.target.value)}
                      placeholder="Input description"
                    />
                  </div>
                </div>
              </div>
            ))}

            <Button variant="outline" size="sm" onClick={handleAddInput} className="w-full">
              <IconPlus size={14} className="mr-1" />
              Add Input
            </Button>
          </div>
        )}
      </div>

      <Separator />

      {/* Outputs Section */}
      <div>
        <button
          type="button"
          className="flex items-center justify-between w-full text-sm font-medium"
          onClick={() => setShowOutputs(!showOutputs)}
        >
          <span>Outputs ({Object.keys(nodeOutputs).length})</span>
          {showOutputs ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
        </button>
        {showOutputs && (
          <div className="mt-2 space-y-3">
            {Object.entries(nodeOutputs).map(([key, output]) => (
              <div key={key} className="p-3 border rounded space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium">{key}</Label>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteOutput(key)}
                    className="h-6 w-6 p-0"
                  >
                    <IconTrash size={14} />
                  </Button>
                </div>

                <div className="space-y-2">
                  <div>
                    <Label className="text-xs">Type</Label>
                    <Select
                      value={output.type || 'string'}
                      onValueChange={(value) => handleUpdateOutput(key, 'type', value)}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="string">String</SelectItem>
                        <SelectItem value="number">Number</SelectItem>
                        <SelectItem value="boolean">Boolean</SelectItem>
                        <SelectItem value="object">Object</SelectItem>
                        <SelectItem value="array">Array</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-xs">Description</Label>
                    <Textarea
                      className="h-16 text-xs"
                      value={output.description || ''}
                      onChange={(e) => handleUpdateOutput(key, 'description', e.target.value)}
                      placeholder="Output description"
                    />
                  </div>

                  {output.value !== null && output.value !== undefined && (
                    <div>
                      <Label className="text-xs">Current Value</Label>
                      <div className="p-2 bg-muted rounded text-xs font-mono">
                        {typeof output.value === 'object'
                          ? JSON.stringify(output.value, null, 2)
                          : String(output.value)}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            <Button variant="outline" size="sm" onClick={handleAddOutput} className="w-full">
              <IconPlus size={14} className="mr-1" />
              Add Output
            </Button>
          </div>
        )}
      </div>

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
                onChange={(e) => handleUpdateConfig('timeout', parseInt(e.target.value) || 30000)}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

NodeConfigPanel.propTypes = {
  node: PropTypes.object,
  nodes: PropTypes.array.isRequired,
  edges: PropTypes.array.isRequired,
  onUpdateNode: PropTypes.func.isRequired,
};
