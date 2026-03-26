import { memo } from 'react';
import PropTypes from 'prop-types';
import { IconPlayerPlay } from '@tabler/icons-react';
import { X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { cn } from '@/lib/utils';

import { NodeConfigPanel } from './NodeConfigPanel';

const shouldRenderInput = (input = {}) =>
  (input.value !== null && input.value !== undefined && input.value !== '') ||
  input.source === 'node' ||
  input.required;

const formatNodeValue = (value) =>
  value !== null && value !== undefined ? JSON.stringify(value) : 'null';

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
  onSubmit: _onSubmit,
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
  const selectedVersionOption = canSelectVersion
    ? versions.find((version) => String(version.value) === String(selectedVersion))
    : null;
  const selectedVersionLabel = selectedVersionOption?.shortLabel || flowVersionLabel;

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
              <SelectTrigger className="h-8 min-w-[150px] max-w-[220px] px-2 text-xs">
                <span className="truncate">
                  {selectedVersionLabel || (isVersionLoading ? 'Loading...' : 'Select')}
                </span>
              </SelectTrigger>
              <SelectContent>
                {versions.map((version) => (
                  <SelectItem
                    key={String(version.value)}
                    value={String(version.value)}
                    className="py-2 text-xs"
                  >
                    <div className="flex w-full items-center justify-between gap-3">
                      <span className="truncate">{version.shortLabel || version.label}</span>
                      {version.createdAtLabel ? (
                        <span className="shrink-0 text-[10px] text-muted-foreground">
                          {version.createdAtLabel}
                        </span>
                      ) : null}
                    </div>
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
      shortLabel: PropTypes.string,
      createdAtLabel: PropTypes.string,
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
        width: '304px',
        borderRight: '1px solid var(--flow-border-color)',
        overflowY: 'auto',
        maxHeight: '100vh',
      }}
      ref={sidebarRef}
    >
      <div className="space-y-4 p-4">
        <div className="space-y-1">
          <p className="flow-builder__sidebar-label">
            {isDebugMode ? 'Debug Trace' : 'Execution Trace'}
          </p>
          <h2 className="flow-builder__sidebar-title">Run activity</h2>
        </div>

        {executedNodes.map((node, idx) => (
          <div key={node.id} className="flow-builder__sidebar-response">
            <label className="flow-builder__sidebar-label">
              {isDebugMode ? `Debugged Node ${idx + 1}` : `Executed Node ${idx + 1}`}
            </label>
            <p className="mt-2 text-base font-semibold text-foreground">
              {node.data?.label || 'Untitled'}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{node.data?.description || ''}</p>
            <p className="mt-2 text-xs font-medium text-muted-foreground">
              Status: {node.data?.status || 'Completed'}
            </p>

            {node.data?.inputs && Object.keys(node.data.inputs).length > 0 && (
              <div className="mt-3 rounded-xl border border-border/70 bg-muted/35 p-3 text-xs">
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
              <div className="mt-3 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs">
                <p className="font-medium mb-1">Formula:</p>
                <p className="font-mono text-[10px] break-all">{node.data.config.formula}</p>
              </div>
            )}

            {node.data?.outputs && Object.keys(node.data.outputs).length > 0 && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs">
                <p className="font-medium mb-1">Outputs:</p>
                {Object.entries(node.data.outputs).map(([key, output]) => (
                  <div key={key} className="ml-2 mb-1">
                    <span className="text-muted-foreground">{key}:</span>{' '}
                    <span className="font-mono font-semibold text-emerald-700">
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
            <label className="flow-builder__sidebar-label">
              {isDebugMode ? 'Debugging Node' : 'Currently Executing'}
            </label>
            <p className="mt-2 text-base font-semibold text-foreground">
              {currentExecutingNode.data?.label || 'Untitled'}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {currentExecutingNode.data?.description || ''}
            </p>
            <p className="mt-2 text-xs font-medium text-muted-foreground">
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
            className="absolute right-4 top-4 z-20 h-8 w-8 rounded-xl border border-border/70 bg-background/90 text-muted-foreground shadow-sm backdrop-blur hover:bg-accent/70 hover:text-foreground"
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
