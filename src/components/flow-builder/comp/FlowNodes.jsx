import { useEffect, useMemo } from 'react';
import PropTypes from 'prop-types';
import {
  BaseEdge,
  Handle,
  Position,
  getBezierPath,
  useUpdateNodeInternals,
  useReactFlow,
} from '@xyflow/react';
import {
  IconBook2,
  IconPlus,
  IconTrash,
  IconPlayerPlay,
  IconCopyPlus,
  IconBrain,
} from '@tabler/icons-react';
import { cn } from '@/lib/utils';
import { NODE_LIBRARY_MAP } from '../node-library';
import { AgentIcon } from '../../agent-icon';
import {
  BRANCH_HANDLE_POSITION_MAP,
  FALLBACK_ICONS,
  getHashedAccentIndex,
  getHashedIconIndex,
  ICON_ACCENTS,
  getUniqueDynamicIcon,
} from '../utils';

export function BaseNode({ id, data, selected }) {
  const { getNodes } = useReactFlow();

  // Use useMemo to get a consistent fallback icon for this node based on its ID and nodeIndex
  const fallbackIcon = useMemo(() => {
    if (!id) return IconBook2;

    const baseIndex = getHashedIconIndex(id);

    // If we have nodeIndex, add it to the hash to create more variation
    // and reduce likelihood of consecutive repeats
    if (data?.nodeIndex !== undefined) {
      const adjustedIndex = (baseIndex + Math.floor(data.nodeIndex / 2)) % FALLBACK_ICONS.length;
      return FALLBACK_ICONS[adjustedIndex];
    }

    return FALLBACK_ICONS[baseIndex];
  }, [id, data.nodeIndex]);

  // Get consistent accent color for this node
  const iconAccentColor = useMemo(() => {
    if (!id || data.icon || NODE_LIBRARY_MAP[data.nodeType]?.icon) return null;

    const baseIndex = getHashedAccentIndex(id);

    // Add variation based on nodeIndex to avoid consecutive color repeats
    if (data?.nodeIndex !== undefined) {
      const adjustedIndex = (baseIndex + Math.floor(data.nodeIndex / 3)) % ICON_ACCENTS.length;
      return ICON_ACCENTS[adjustedIndex];
    }

    return ICON_ACCENTS[baseIndex];
  }, [id, data.icon, data.nodeType, data.nodeIndex]);

  // Get the dynamic icon based on type and title (which now handles library fallbacks and deduplication)
  const dynamicIcon = useMemo(() => {
    return getUniqueDynamicIcon(id, data.label, data.nodeType, getNodes());
    // We intentionally omit getNodes to avoid re-rendering on every flow change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, data.label, data.nodeType]);

  const Icon = data.icon || dynamicIcon;
  const libraryMeta = NODE_LIBRARY_MAP[data.nodeType] || {};
  const updateNodeInternals = useUpdateNodeInternals();
  const connectedSourceHandles = new Set(
    Array.isArray(data.connectedSourceHandles) ? data.connectedSourceHandles : []
  );
  const branchSourceHandlePositions = data.branchSourceHandlePositions || {};
  const branchHandleSignature = JSON.stringify(branchSourceHandlePositions);

  useEffect(() => {
    if (!id) {
      return;
    }

    updateNodeInternals(id);
  }, [branchHandleSignature, id, updateNodeInternals]);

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
  const nodeTypeLabel = isAgent
    ? 'AI Agent'
    : isHumanApproval
      ? 'Approval'
      : isIfElse
        ? 'Condition'
        : libraryMeta.category || 'Flow';
  const statusLabel = data.status || 'Idle';
  const shouldShowStatus = String(statusLabel).toLowerCase() !== 'idle';
  const renderTargetHandles = data.showTargetHandle;
  const renderSourceHandles = data.showSourceHandle;
  const branchSourceHandles = isIfElse
    ? [
        { id: 'true', label: 'True', defaultSide: 'right' },
        { id: 'false', label: 'False', defaultSide: 'bottom' },
      ]
    : isHumanApproval
      ? [
          {
            id: 'approved',
            label: 'Approve',
            defaultSide: 'right',
          },
          {
            id: 'rejected',
            label: 'Reject',
            defaultSide: 'bottom',
          },
        ]
      : [];

  return (
    <div
      className={cn('flow-node', selected && 'flow-node--selected')}
      data-status={data.status}
      data-node-type={data.nodeType}
    >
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
        <div
          className={cn(
            'flow-node__icon',
            statusLabel === 'Executing' && 'flow-node__icon--executing'
          )}
          style={
            iconAccentColor
              ? {
                  color: iconAccentColor,
                  borderColor: `${iconAccentColor}33`, // 20% opacity
                  background: `linear-gradient(180deg, ${iconAccentColor}0A 0%, ${iconAccentColor}15 100%)`, // Subtle gradient with accent
                }
              : {}
          }
        >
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
          {shouldShowStatus ? (
            <span className="flow-node__status text-foreground">
              <span className="flow-node__status-indicator" />
              {statusLabel === 'Executing' ? (
                <span className="flow-node__status-text">
                  Executing
                  <span className="flow-node__status-dots" aria-hidden="true">
                    <span className="flow-node__status-dot" />
                    <span className="flow-node__status-dot" />
                    <span className="flow-node__status-dot" />
                  </span>
                </span>
              ) : (
                statusLabel
              )}
            </span>
          ) : (
            <span className="flow-node__type-chip">{nodeTypeLabel}</span>
          )}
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
                const resolvedSide =
                  branchSourceHandlePositions[handle.id] || handle.defaultSide || 'right';
                const resolvedPosition = BRANCH_HANDLE_POSITION_MAP[resolvedSide] || Position.Right;

                return (
                  <div
                    key={handle.id}
                    className={cn(
                      'flow-node__branch-handle',
                      `flow-node__branch-handle--${resolvedSide}`
                    )}
                  >
                    {!isConnected ? (
                      <span className="flow-node__branch-label">{handle.label}</span>
                    ) : null}
                    <Handle
                      type="source"
                      id={handle.id}
                      position={resolvedPosition}
                      className={cn('flow-node__handle', `flow-node__handle--${resolvedSide}`)}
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
      {!data.isStarter && data.onAddBranchLeft && (
        <button
          type="button"
          className="flow-node__add-branch-btn flow-node__add-branch-btn--left"
          onClick={handleAddLeft}
          title="Add branch from left"
        >
          <IconPlus size={14} stroke={2} />
        </button>
      )}
      {!data.isTerminal && data.onAddBranchRight && (
        <button
          type="button"
          className="flow-node__add-branch-btn flow-node__add-branch-btn--right"
          onClick={handleAddRight}
          title="Add branch to right"
        >
          <IconPlus size={14} stroke={2} />
        </button>
      )}
      {data.onDelete && (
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
  id: PropTypes.string,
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
    branchSourceHandlePositions: PropTypes.objectOf(PropTypes.string),
    nodeIndex: PropTypes.number,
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
  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  // Apply status-based styling
  const edgeStatus = data?.status || 'idle';
  let strokeColor = 'rgba(100, 116, 139, 0.9)';
  if (edgeStatus === 'executing') {
    strokeColor = '#2563EB';
  } else if (edgeStatus === 'completed') {
    strokeColor = '#067647';
  } else if (edgeStatus === 'failed') {
    strokeColor = 'hsl(0, 75%, 58%)';
  }

  const strokeWidth = edgeStatus === 'idle' ? 2.5 : 3;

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
          refX="8"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill={strokeColor} />
        </marker>
      </defs>
      <BaseEdge id={id} path={edgePath} markerEnd={customMarkerEnd} style={customStyle} />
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
