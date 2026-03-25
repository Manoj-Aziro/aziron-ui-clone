import PropTypes from 'prop-types';
import { BaseEdge, EdgeLabelRenderer, Handle, Position, getBezierPath } from '@xyflow/react';
import {
  IconBook2,
  IconPlus,
  IconTrash,
  IconPlayerPlay,
  IconCopyPlus,
  IconBrain,
} from '@tabler/icons-react';
import { cn } from '@/lib/utils';
import { NODE_LIBRARY_MAP } from './node-library';

/**
 * Base node component for the flow builder
 */
import { AgentIcon } from '../agent-icon';

export function BaseNode({ data, selected }) {
  const Icon = data.icon || NODE_LIBRARY_MAP[data.nodeType]?.icon || IconBook2;
  const connectedSourceHandles = new Set(
    Array.isArray(data.connectedSourceHandles) ? data.connectedSourceHandles : []
  );

  const handleDelete = (e) => {
    e.stopPropagation();
    data?.onDelete?.();
  };

  const handleCopy = (e) => {
    e.stopPropagation();
    data?.onCopy?.();
  };

  const handlePlay = (e) => {
    e.stopPropagation();
    data?.onPlay?.();
  };

  const handleAddLeft = (e) => {
    e.stopPropagation();
    data?.onAddBranchLeft?.();
  };

  const handleAddRight = (e) => {
    e.stopPropagation();
    data?.onAddBranchRight?.();
  };

  // Special rendering for agent node
  const isAgent = data.nodeType === 'agent';
  const isIfElse = data.nodeType === 'if_else';
  const isHumanApproval = data.nodeType === 'human_approval';
  const renderTargetHandles = data.showTargetHandle;
  const renderSourceHandles = data.showSourceHandle;
  const branchSourceHandles = isIfElse
    ? [
        { id: 'true', label: 'True', position: Position.Right, className: 'flow-node__handle--right' },
        { id: 'false', label: 'False', position: Position.Bottom, className: 'flow-node__handle--bottom' },
      ]
    : isHumanApproval
      ? [
          {
            id: 'approved',
            label: 'Approve',
            position: Position.Right,
            className: 'flow-node__handle--right',
          },
          {
            id: 'rejected',
            label: 'Reject',
            position: Position.Bottom,
            className: 'flow-node__handle--bottom',
          },
        ]
      : [];

  return (
    <div className={cn('flow-node', selected && 'flow-node--selected')} data-status={data.status}>
      {renderTargetHandles ? (
        <>
          <Handle
            type="target"
            id="target"
            position={Position.Left}
            className="flow-node__handle flow-node__handle--left"
          />
          <Handle
            type="target"
            id="target-right"
            position={Position.Right}
            className="flow-node__handle flow-node__handle--right"
          />
          <Handle
            type="target"
            id="target-top"
            position={Position.Top}
            className="flow-node__handle flow-node__handle--top"
          />
          <Handle
            type="target"
            id="target-bottom"
            position={Position.Bottom}
            className="flow-node__handle flow-node__handle--bottom"
          />
        </>
      ) : null}
      <div className="flow-node__body">
        <div className="flow-node__icon">
          {isAgent ? (
            data.agentAvatar ? (
              <AgentIcon avatar={data.agentAvatar} />
            ) : (
              <IconBrain size={18} stroke={1.8} />
            )
          ) : Icon ? (
            <Icon size={18} stroke={1.8} />
          ) : null}
        </div>
        <div className="flow-node__content">
          <span className="flow-node__label">
            {isAgent ? data.agentName || 'Agent' : data.label}
          </span>
          <span className="flow-node__status">
            <span className="flow-node__status-indicator" />
            {data.status}
          </span>
        </div>
      </div>
      {renderSourceHandles ? (
        <>
          {branchSourceHandles.length > 0 ? (
            <>
              <Handle
                type="source"
                id="source"
                position={Position.Right}
                className="flow-node__handle flow-node__handle--right"
              />
              <Handle
                type="source"
                id="source-left"
                position={Position.Left}
                className="flow-node__handle flow-node__handle--left"
              />
              <Handle
                type="source"
                id="source-top"
                position={Position.Top}
                className="flow-node__handle flow-node__handle--top"
              />
              <Handle
                type="source"
                id="source-bottom"
                position={Position.Bottom}
                className="flow-node__handle flow-node__handle--bottom"
              />
              {branchSourceHandles.map((handle) => {
                const isConnected = connectedSourceHandles.has(handle.id);

                return (
                  <div
                    key={handle.id}
                    className={cn(
                      'flow-node__branch-handle',
                      handle.position === Position.Right && 'flow-node__branch-handle--right',
                      handle.position === Position.Bottom && 'flow-node__branch-handle--bottom'
                    )}
                  >
                    {!isConnected ? (
                      <span className="flow-node__branch-label">{handle.label}</span>
                    ) : null}
                    <Handle
                      type="source"
                      id={handle.id}
                      position={handle.position}
                      className={cn('flow-node__handle', handle.className)}
                    />
                  </div>
                );
              })}
            </>
          ) : (
            <>
              <Handle
                type="source"
                id="source"
                position={Position.Right}
                className="flow-node__handle flow-node__handle--right"
              />
              <Handle
                type="source"
                id="source-left"
                position={Position.Left}
                className="flow-node__handle flow-node__handle--left"
              />
              <Handle
                type="source"
                id="source-top"
                position={Position.Top}
                className="flow-node__handle flow-node__handle--top"
              />
              <Handle
                type="source"
                id="source-bottom"
                position={Position.Bottom}
                className="flow-node__handle flow-node__handle--bottom"
              />
            </>
          )}
        </>
      ) : null}
      {!data.isStarter && (
        <button
          type="button"
          className="flow-node__add-branch-btn flow-node__add-branch-btn--left"
          onClick={handleAddLeft}
          title="Add branch from left"
        >
          <IconPlus size={14} stroke={2} />
        </button>
      )}
      {!data.isTerminal && (
        <button
          type="button"
          className="flow-node__add-branch-btn flow-node__add-branch-btn--right"
          onClick={handleAddRight}
          title="Add branch to right"
        >
          <IconPlus size={14} stroke={2} />
        </button>
      )}
      {selected && (
        <div className="flow-node__actions">
          <button
            type="button"
            className="flow-node__action-btn flow-node__action-btn--delete"
            onClick={handleDelete}
            title="Delete node"
          >
            <IconTrash size={22} stroke={1.8} />
          </button>
          <button
            type="button"
            className="flow-node__action-btn flow-node__action-btn--copy"
            onClick={handleCopy}
            title="Duplicate node"
          >
            <IconCopyPlus size={22} stroke={1.8} />
          </button>
          <button
            type="button"
            className="flow-node__action-btn flow-node__action-btn--play"
            onClick={handlePlay}
            title="Run node"
          >
            <IconPlayerPlay size={22} stroke={1.8} />
          </button>
        </div>
      )}
    </div>
  );
}

BaseNode.propTypes = {
  data: PropTypes.shape({
    icon: PropTypes.elementType,
    nodeType: PropTypes.string,
    label: PropTypes.string,
    status: PropTypes.string,
    showTargetHandle: PropTypes.bool,
    showSourceHandle: PropTypes.bool,
    onDelete: PropTypes.func,
    onCopy: PropTypes.func,
    onPlay: PropTypes.func,
    onAddBranchLeft: PropTypes.func,
    onAddBranchRight: PropTypes.func,
    isStarter: PropTypes.bool,
    isTerminal: PropTypes.bool,
    connectedSourceHandles: PropTypes.arrayOf(PropTypes.string),
  }).isRequired,
  selected: PropTypes.bool,
};

/**
 * Addable edge component with a plus button to insert nodes
 */
export function AddableEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  data,
}) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  // Apply status-based styling
  const edgeStatus = data?.status || 'idle';
  let strokeColor = 'hsl(0, 0%, 50%)';
  if (edgeStatus === 'executing') {
    strokeColor = '#2563EB';
  } else if (edgeStatus === 'completed') {
    strokeColor = '#067647';
  } else if (edgeStatus === 'failed') {
    strokeColor = 'hsl(0, 75%, 58%)';
  }

  const strokeWidth = edgeStatus === 'idle' ? 2 : 3;

  const customStyle = {
    ...style,
    stroke: strokeColor,
    strokeWidth: strokeWidth,
  };
  if (edgeStatus === 'executing') {
    customStyle.strokeDasharray = '1 8';
    customStyle.strokeLinecap = 'round';
    customStyle.strokeDashoffset = 0;
    customStyle.animation = 'edgeFlow 1.15s linear infinite';
  }

  // Create a unique marker ID based on edge status
  const markerId = `arrow-${edgeStatus}-${id}`;
  const customMarkerEnd = `url(#${markerId})`;
  const edgeLabel = typeof data?.label === 'string' ? data.label.trim() : '';

  return (
    <g
      data-status={edgeStatus}
      className={cn(
        'flow-builder__addable-edge',
        edgeStatus === 'executing' && 'flow-builder__addable-edge--executing'
      )}
    >
      <defs>
        <marker
          id={markerId}
          viewBox="0 0 10 10"
          refX="5"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill={strokeColor} />
        </marker>
      </defs>
      <BaseEdge id={id} path={edgePath} markerEnd={customMarkerEnd} style={customStyle} />
      {edgeLabel ? (
        <EdgeLabelRenderer>
          <div
            className="flow-builder__edge-label nodrag nopan"
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
          >
            {edgeLabel}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </g>
  );
}

AddableEdge.propTypes = {
  id: PropTypes.string.isRequired,
  sourceX: PropTypes.number.isRequired,
  sourceY: PropTypes.number.isRequired,
  targetX: PropTypes.number.isRequired,
  targetY: PropTypes.number.isRequired,
  sourcePosition: PropTypes.string.isRequired,
  targetPosition: PropTypes.string.isRequired,
  style: PropTypes.object,
  data: PropTypes.shape({
    status: PropTypes.string,
    label: PropTypes.string,
    onRequestInsert: PropTypes.func,
  }),
};

export const nodeTypes = { 'base-node': BaseNode };
export const edgeTypes = { 'addable-edge': AddableEdge };
