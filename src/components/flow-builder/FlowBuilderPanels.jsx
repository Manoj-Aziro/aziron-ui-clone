import { memo } from 'react';
import PropTypes from 'prop-types';
import { IconPlayerPlay } from '@tabler/icons-react';
import { Loader2, RefreshCcw, X } from 'lucide-react';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

import { NodeConfigPanel } from './NodeConfigPanel';

const shouldRenderInput = (input = {}) =>
  (input.value !== null && input.value !== undefined && input.value !== '') ||
  input.source === 'node' ||
  input.required;

const formatNodeValue = (value) =>
  value !== null && value !== undefined ? JSON.stringify(value) : 'null';

const formatExecutionTimestamp = (value) => {
  if (!value) {
    return 'Unknown time';
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return String(value);
  }

  return parsedDate.toLocaleString();
};

const formatExecutionStatus = (status) => {
  if (!status) {
    return 'Unknown';
  }

  return String(status)
    .replace(/[_-]/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

const getExecutionStatusClassName = (status) => {
  const normalizedStatus = String(status || '')
    .trim()
    .toLowerCase();

  if (['completed', 'success', 'succeeded'].includes(normalizedStatus)) {
    return 'flow-builder__execution-status-chip--completed';
  }

  if (['failed', 'error', 'cancelled'].includes(normalizedStatus)) {
    return 'flow-builder__execution-status-chip--failed';
  }

  if (['running', 'in progress', 'processing'].includes(normalizedStatus)) {
    return 'flow-builder__execution-status-chip--running';
  }

  return 'flow-builder__execution-status-chip--idle';
};

export const FlowBuilderTopBar = memo(function FlowBuilderTopBar({
  flowName,
  flowVersionLabel,
  isEditMode,
  isEditingFlowName,
  editingFlowName,
  onEditingFlowNameChange,
  onFlowNameKeyDown,
  onFlowNameSave,
  onFlowNameCancel,
  onFlowNameEdit,
  onExecuteFlow,
  onSubmit,
  onSaveVersion,
  isSaveVersionDisabled,
  versions,
  selectedVersion,
  onVersionChange,
  isVersionLoading,
  isExecuting,
  isExecuteDisabled,
}) {
  const canSelectVersion =
    Array.isArray(versions) && versions.length > 0 && typeof onVersionChange === 'function';

  return (
    <div className="flex justify-between p-3 border-b border-border">
      <div className="flex items-center">
        {isEditingFlowName ? (
          <div className="flex items-center gap-2">
            <Input
              value={editingFlowName}
              onChange={(e) => onEditingFlowNameChange(e.target.value)}
              onKeyDown={onFlowNameKeyDown}
              onBlur={onFlowNameSave}
              className="text-lg h-7 min-w-[180px]"
              autoFocus
              placeholder="Enter flow name"
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={onFlowNameSave}
              className="h-8 px-2 text-green-600"
            >
              ✓
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onFlowNameCancel}
              className="h-8 px-2 text-red-600"
            >
              ✕
            </Button>
          </div>
        ) : (
          <h2
            className="text-lg font-semibold cursor-pointer hover:text-blue-600 transition-colors"
            onClick={onFlowNameEdit}
            title="Click to edit flow name"
          >
            {flowName}
          </h2>
        )}
      </div>
      <div className="flex flex-row items-center gap-x-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Version
          </span>
          {canSelectVersion ? (
            <Select
              value={selectedVersion ? String(selectedVersion) : undefined}
              onValueChange={onVersionChange}
              disabled={isVersionLoading}
            >
              <SelectTrigger className="h-8 min-w-[110px] px-2 text-xs">
                <SelectValue placeholder={isVersionLoading ? 'Loading...' : 'Select'} />
              </SelectTrigger>
              <SelectContent>
                {versions.map((version) => (
                  <SelectItem key={String(version.value)} value={String(version.value)}>
                    {version.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <span className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground">
              {flowVersionLabel}
            </span>
          )}
        </div>
        <Button
          variant="outline"
          type="button"
          size="sm"
          className="h-8 px-2 text-xs gap-1 [&_svg]:size-3.5"
          onClick={onExecuteFlow}
          disabled={isExecuteDisabled}
        >
          {isExecuting ? (
            'Executing...'
          ) : (
            <>
              <IconPlayerPlay stroke={2} />
              Execute
            </>
          )}
        </Button>
        <Button
          variant="outline"
          type="button"
          size="sm"
          className="h-8 px-2 text-xs"
          onClick={onSubmit}
        >
          {isEditMode ? 'Update' : 'Save'}
        </Button>
        {isEditMode && (
          <Button
            variant="outline"
            type="button"
            size="sm"
            className="h-8 px-2 text-xs"
            onClick={onSaveVersion}
            disabled={isSaveVersionDisabled}
          >
            Save Version
          </Button>
        )}
      </div>
    </div>
  );
});

FlowBuilderTopBar.propTypes = {
  flowName: PropTypes.string.isRequired,
  flowVersionLabel: PropTypes.string,
  isEditMode: PropTypes.bool,
  isEditingFlowName: PropTypes.bool.isRequired,
  editingFlowName: PropTypes.string.isRequired,
  onEditingFlowNameChange: PropTypes.func.isRequired,
  onFlowNameKeyDown: PropTypes.func.isRequired,
  onFlowNameSave: PropTypes.func.isRequired,
  onFlowNameCancel: PropTypes.func.isRequired,
  onFlowNameEdit: PropTypes.func.isRequired,
  onExecuteFlow: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
  onSaveVersion: PropTypes.func,
  isSaveVersionDisabled: PropTypes.bool,
  versions: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
      label: PropTypes.string.isRequired,
    })
  ),
  selectedVersion: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onVersionChange: PropTypes.func,
  isVersionLoading: PropTypes.bool,
  isExecuting: PropTypes.bool.isRequired,
  isExecuteDisabled: PropTypes.bool.isRequired,
};

FlowBuilderTopBar.defaultProps = {
  flowVersionLabel: 'v1.0.0',
  isEditMode: false,
  onSaveVersion: undefined,
  isSaveVersionDisabled: false,
  versions: [],
  selectedVersion: null,
  onVersionChange: undefined,
  isVersionLoading: false,
};

export const FlowExecutionHistoryBar = memo(function FlowExecutionHistoryBar({
  executions,
  selectedExecutionId,
  isLoading,
  isConversationLoading,
  error,
  onRefresh,
  onSelectExecution,
}) {
  const hasExecutions = Array.isArray(executions) && executions.length > 0;

  return (
    <section className="flow-builder__execution-history-dock">
      <Accordion type="single" collapsible className="flow-builder__execution-history-accordion">
        <AccordionItem value="execution-history" className="flow-builder__execution-history-item">
          <div className="flow-builder__execution-history-header">
            <AccordionTrigger className="flow-builder__execution-history-trigger hover:no-underline">
              <div className="flow-builder__execution-history-title-wrap">
                <p className="flow-builder__execution-history-label">Execution history</p>
                <p className="flow-builder__execution-history-title">
                  {hasExecutions ? `${executions.length} run(s)` : 'No runs yet'}
                </p>
              </div>
            </AccordionTrigger>

            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="h-7 px-2 text-[11px] gap-1"
            >
              <RefreshCcw className={isLoading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
              {isLoading ? 'Refreshing' : 'Refresh'}
            </Button>
          </div>

          <AccordionContent className="flow-builder__execution-history-content">
            {error ? <p className="flow-builder__execution-history-error">{error}</p> : null}

            {!hasExecutions && !isLoading && !error ? (
              <p className="flow-builder__execution-history-empty">
                No executions found for this flow.
              </p>
            ) : null}

            {hasExecutions ? (
              <div className="flow-builder__execution-history-table-wrap">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date & Time</TableHead>
                      <TableHead>Execution ID</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {executions.map((execution, index) => {
                      const isSelected = selectedExecutionId === execution.id;
                      const fallbackExecutionId = `execution-${index + 1}`;
                      const executionIdLabel = execution.id || fallbackExecutionId;
                      const statusLabel = formatExecutionStatus(execution.status);
                      const createdAtLabel = formatExecutionTimestamp(execution.createdAt);

                      return (
                        <TableRow
                          key={execution.id || fallbackExecutionId}
                          className={cn(
                            'flow-builder__execution-history-row',
                            isSelected && 'flow-builder__execution-history-row--active',
                            isConversationLoading && 'flow-builder__execution-history-row--loading'
                          )}
                          onClick={() => {
                            if (isConversationLoading) {
                              return;
                            }
                            onSelectExecution(execution);
                          }}
                        >
                          <TableCell>{createdAtLabel}</TableCell>
                          <TableCell className="font-mono text-xs sm:text-sm">
                            {executionIdLabel}
                          </TableCell>
                          <TableCell>
                            <span
                              className={cn(
                                'flow-builder__execution-status-chip',
                                getExecutionStatusClassName(execution.status)
                              )}
                            >
                              {statusLabel}
                            </span>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            ) : null}

            {isConversationLoading ? (
              <p className="flow-builder__execution-history-loading">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading execution conversation...
              </p>
            ) : null}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </section>
  );
});

FlowExecutionHistoryBar.propTypes = {
  executions: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string,
      label: PropTypes.string,
      status: PropTypes.string,
      createdAt: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    })
  ),
  selectedExecutionId: PropTypes.string,
  isLoading: PropTypes.bool,
  isConversationLoading: PropTypes.bool,
  error: PropTypes.string,
  onRefresh: PropTypes.func.isRequired,
  onSelectExecution: PropTypes.func.isRequired,
};

FlowExecutionHistoryBar.defaultProps = {
  executions: [],
  selectedExecutionId: null,
  isLoading: false,
  isConversationLoading: false,
  error: null,
};

export const FlowExecutionSidebar = memo(function FlowExecutionSidebar({
  isOpen,
  sidebarRef,
  executedNodes,
  currentExecutingNode,
  isDebugMode,
}) {
  if (!isOpen) {
    return null;
  }

  const showCurrentExecutingNode =
    currentExecutingNode &&
    (!executedNodes.length ||
      executedNodes[executedNodes.length - 1].id !== currentExecutingNode.id);

  return (
    <aside
      className="flow-builder__sidebar"
      style={{
        left: 0,
        width: '280px',
        borderRight: '1px solid var(--flow-border-color)',
        overflowY: 'auto',
        maxHeight: '100vh',
      }}
      ref={sidebarRef}
    >
      <div className="space-y-4">
        {executedNodes.map((node, idx) => (
          <div key={node.id} className="flow-builder__sidebar-response">
            <label className="text-sm font-medium text-white">
              {isDebugMode ? `Debugged Node ${idx + 1}` : `Executed Node ${idx + 1}`}
            </label>
            <p className="text-lg mt-2 font-semibold">{node.data?.label || 'Untitled'}</p>
            <p className="text-sm mt-1 text-muted-foreground">{node.data?.description || ''}</p>
            <p className="text-xs mt-1 text-muted-foreground">
              Status: {node.data?.status || 'Completed'}
            </p>

            {node.data?.inputs && Object.keys(node.data.inputs).length > 0 && (
              <div className="mt-3 p-2 bg-secondary/50 rounded text-xs">
                <p className="font-medium mb-1">Inputs:</p>
                {Object.entries(node.data.inputs)
                  .filter(([, input]) => shouldRenderInput(input))
                  .map(([key, input]) => (
                    <div key={key} className="ml-2 mb-1">
                      <span className="text-muted-foreground">{key}:</span>{' '}
                      <span className="font-mono">{formatNodeValue(input.value)}</span>
                      {input.source === 'node' && input.sourceNode && (
                        <span className="text-muted-foreground text-[10px] ml-1">
                          (from {input.sourceNode})
                        </span>
                      )}
                    </div>
                  ))}
              </div>
            )}

            {node.data?.config?.formula && (
              <div className="mt-2 p-2 bg-primary/10 rounded text-xs">
                <p className="font-medium mb-1">Formula:</p>
                <p className="font-mono text-[10px] break-all">{node.data.config.formula}</p>
              </div>
            )}

            {node.data?.outputs && Object.keys(node.data.outputs).length > 0 && (
              <div className="mt-2 p-2 bg-green-500/10 rounded text-xs">
                <p className="font-medium mb-1">Outputs:</p>
                {Object.entries(node.data.outputs).map(([key, output]) => (
                  <div key={key} className="ml-2 mb-1">
                    <span className="text-muted-foreground">{key}:</span>{' '}
                    <span className="font-mono font-semibold text-green-400">
                      {formatNodeValue(output.value)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {showCurrentExecutingNode && (
          <div className="flow-builder__sidebar-response">
            <label className="text-sm font-medium text-white">
              {isDebugMode ? 'Debugging Node' : 'Currently Executing'}
            </label>
            <p className="text-lg mt-2 font-semibold">
              {currentExecutingNode.data?.label || 'Untitled'}
            </p>
            <p className="text-sm mt-1 text-muted-foreground">
              {currentExecutingNode.data?.description || ''}
            </p>
            <p className="text-xs mt-1 text-muted-foreground">
              Status: {currentExecutingNode.data?.status || 'Executing'}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
});

FlowExecutionSidebar.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  sidebarRef: PropTypes.shape({ current: PropTypes.any }),
  executedNodes: PropTypes.array.isRequired,
  currentExecutingNode: PropTypes.object,
  isDebugMode: PropTypes.bool.isRequired,
};

FlowExecutionSidebar.defaultProps = {
  sidebarRef: undefined,
  currentExecutingNode: null,
};

export const FlowNodeDetailsSidebar = memo(function FlowNodeDetailsSidebar({
  selectedNode,
  currentExecutingNode,
  onClose,
  nodes,
  edges,
  onUpdateNode,
}) {
  if (!selectedNode && !currentExecutingNode) {
    return null;
  }

  return (
    <aside
      className={cn(
        'flow-builder__sidebar relative',
        !selectedNode && 'flow-builder__sidebar--collapsed'
      )}
      style={{ right: 0, overflowY: 'auto', maxHeight: '100vh' }}
    >
      {selectedNode ? (
        <>
          <Button
            variant="ghost"
            size="icon"
            type="button"
            className="absolute right-3 top-3 z-20 h-7 w-7 rounded-full bg-background/80 backdrop-blur"
            onClick={onClose}
            aria-label="Close node details"
          >
            <X className="h-4 w-4" />
          </Button>
          <NodeConfigPanel
            node={selectedNode}
            nodes={nodes}
            edges={edges}
            onUpdateNode={onUpdateNode}
          />
        </>
      ) : (
        <div className="p-4">
          <p className="flow-builder__sidebar-label">Execution in progress</p>
          <h2 className="flow-builder__sidebar-title">Node execution details</h2>
        </div>
      )}
    </aside>
  );
});

FlowNodeDetailsSidebar.propTypes = {
  selectedNode: PropTypes.object,
  currentExecutingNode: PropTypes.object,
  onClose: PropTypes.func.isRequired,
  nodes: PropTypes.array.isRequired,
  edges: PropTypes.array.isRequired,
  onUpdateNode: PropTypes.func.isRequired,
};

FlowNodeDetailsSidebar.defaultProps = {
  selectedNode: null,
  currentExecutingNode: null,
};
