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
import { IconPlus, IconTrash, IconPlayerPlay, IconCopyPlus, IconBrain } from '@tabler/icons-react';
import { cn } from '@/lib/utils';
import { NODE_LIBRARY_MAP } from '../node-library';
import { AgentIcon } from '../../agent-icon';
import {
  BRANCH_HANDLE_POSITION_MAP,
  getHashedAccentIndex,
  ICON_ACCENTS,
  getUniqueDynamicIcon,
} from '../utils';

const resolveNodeIconAccentColor = ({ id, icon, nodeType, nodeIndex }) => {
  const hasConfiguredIcon = Boolean(icon);
  const hasLibraryIcon = Boolean(NODE_LIBRARY_MAP[nodeType]?.icon);
  if (id && hasConfiguredIcon === false && hasLibraryIcon === false) {
    const baseIndex = getHashedAccentIndex(id);
    if (nodeIndex !== undefined) {
      const adjustedIndex = (baseIndex + Math.floor(nodeIndex / 3)) % ICON_ACCENTS.length;
      return ICON_ACCENTS[adjustedIndex];
    }

    return ICON_ACCENTS[baseIndex];
  }

  return null;
};

const TARGET_HANDLE_CONFIGS = [
  { id: 'target', position: Position.Left, className: 'flow-node__handle flow-node__handle--left' },
  {
    id: 'target-right',
    position: Position.Right,
    className: 'flow-node__handle flow-node__handle--right',
  },
  {
    id: 'target-top',
    position: Position.Top,
    className: 'flow-node__handle flow-node__handle--top',
  },
  {
    id: 'target-bottom',
    position: Position.Bottom,
    className: 'flow-node__handle flow-node__handle--bottom',
  },
];

const SOURCE_HANDLE_CONFIGS = [
  {
    id: 'source',
    position: Position.Right,
    className: 'flow-node__handle flow-node__handle--right',
  },
  {
    id: 'source-left',
    position: Position.Left,
    className: 'flow-node__handle flow-node__handle--left',
  },
  {
    id: 'source-top',
    position: Position.Top,
    className: 'flow-node__handle flow-node__handle--top',
  },
  {
    id: 'source-bottom',
    position: Position.Bottom,
    className: 'flow-node__handle flow-node__handle--bottom',
  },
];

const IF_ELSE_BRANCH_SOURCE_HANDLES = [
  { id: 'true', label: 'True', defaultSide: 'right' },
  { id: 'false', label: 'False', defaultSide: 'bottom' },
];

const HUMAN_APPROVAL_BRANCH_SOURCE_HANDLES = [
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
];

const getNodeTypeLabel = ({ isAgent, isHumanApproval, isIfElse, libraryMeta }) => {
  if (isAgent) return 'AI Agent';
  if (isHumanApproval) return 'Approval';
  if (isIfElse) return 'Condition';
  return libraryMeta.category || 'Flow';
};

const getBranchSourceHandles = (nodeType) => {
  if (nodeType === 'if_else') return IF_ELSE_BRANCH_SOURCE_HANDLES;
  if (nodeType === 'human_approval') return HUMAN_APPROVAL_BRANCH_SOURCE_HANDLES;
  return [];
};

const getIconAccentStyle = (iconAccentColor) => {
  if (iconAccentColor) {
    return {
      color: iconAccentColor,
      borderColor: `${iconAccentColor}33`, // 20% opacity
      background: `linear-gradient(180deg, ${iconAccentColor}0A 0%, ${iconAccentColor}15 100%)`, // Subtle gradient with accent
    };
  }

  return {};
};

function getAgentIconContent(agentAvatar) {
  if (agentAvatar) {
    return <AgentIcon avatar={agentAvatar} />;
  }

  return <IconBrain size={18} stroke={1.8} />;
}

function getNodeLabel({ agentName, isAgent, label }) {
  if (isAgent) {
    return agentName || 'Agent';
  }

  return label;
}

function getEdgeStrokeColor(edgeStatus) {
  if (edgeStatus === 'executing') {
    return '#2563EB';
  }

  if (edgeStatus === 'completed') {
    return '#067647';
  }

  if (edgeStatus === 'failed') {
    return 'hsl(0, 75%, 58%)';
  }

  return 'rgba(100, 116, 139, 0.9)';
}

function getEdgeStrokeWidth(edgeStatus) {
  if (edgeStatus === 'idle') {
    return 2.5;
  }

  return 3;
}

function getConnectedSourceHandles(data) {
  if (Array.isArray(data.connectedSourceHandles)) {
    return data.connectedSourceHandles;
  }

  return [];
}

function FlowHandleGroup({ handles, type }) {
  return (
    <>
      {handles.map(({ id, position, className }) => (
        <Handle key={id} type={type} id={id} position={position} className={className} />
      ))}
    </>
  );
}

FlowHandleGroup.propTypes = {
  handles: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      position: PropTypes.string.isRequired,
      className: PropTypes.string.isRequired,
    })
  ).isRequired,
  type: PropTypes.oneOf(['source', 'target']).isRequired,
};

function NodeIconContent({ Icon, agentAvatar, isAgent }) {
  if (isAgent) {
    return getAgentIconContent(agentAvatar);
  }

  if (Icon) {
    return <Icon size={18} stroke={1.8} />;
  }

  return null;
}

NodeIconContent.propTypes = {
  Icon: PropTypes.elementType,
  agentAvatar: PropTypes.string,
  isAgent: PropTypes.bool,
};

function NodeStatus({ shouldShowStatus, statusLabel, nodeTypeLabel }) {
  if (!shouldShowStatus) {
    return <span className="flow-node__type-chip">{nodeTypeLabel}</span>;
  }

  let statusContent = statusLabel;
  if (statusLabel === 'Executing') {
    statusContent = (
      <span className="flow-node__status-text">
        <span>Executing</span>
        <span className="flow-node__status-dots" aria-hidden="true">
          <span className="flow-node__status-dot" />
          <span className="flow-node__status-dot" />
          <span className="flow-node__status-dot" />
        </span>
      </span>
    );
  }

  return (
    <span className="flow-node__status text-foreground">
      <span className="flow-node__status-indicator" />
      {statusContent}
    </span>
  );
}

NodeStatus.propTypes = {
  shouldShowStatus: PropTypes.bool,
  statusLabel: PropTypes.string,
  nodeTypeLabel: PropTypes.string,
};

function BranchSourceHandles({ branchHandlePositions, connectedHandles, handles }) {
  return (
    <>
      <FlowHandleGroup handles={SOURCE_HANDLE_CONFIGS} type="source" />
      {handles.map((handle) => {
        const isConnected = connectedHandles.has(handle.id);
        const resolvedSide = branchHandlePositions[handle.id] || handle.defaultSide || 'right';
        const resolvedPosition = BRANCH_HANDLE_POSITION_MAP[resolvedSide] || Position.Right;
        let branchLabel = null;
        if (isConnected === false) {
          branchLabel = <span className="flow-node__branch-label">{handle.label}</span>;
        }

        return (
          <div
            key={handle.id}
            className={cn('flow-node__branch-handle', `flow-node__branch-handle--${resolvedSide}`)}
          >
            {branchLabel}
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
  );
}

BranchSourceHandles.propTypes = {
  branchHandlePositions: PropTypes.objectOf(PropTypes.string).isRequired,
  connectedHandles: PropTypes.instanceOf(Set).isRequired,
  handles: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
      defaultSide: PropTypes.string,
    })
  ).isRequired,
};

function NodeSourceHandles({ branchHandlePositions, branchHandles, connectedHandles }) {
  if (branchHandles.length > 0) {
    return (
      <BranchSourceHandles
        branchHandlePositions={branchHandlePositions}
        connectedHandles={connectedHandles}
        handles={branchHandles}
      />
    );
  }

  return <FlowHandleGroup handles={SOURCE_HANDLE_CONFIGS} type="source" />;
}

NodeSourceHandles.propTypes = {
  branchHandlePositions: PropTypes.objectOf(PropTypes.string).isRequired,
  branchHandles: BranchSourceHandles.propTypes.handles,
  connectedHandles: PropTypes.instanceOf(Set).isRequired,
};

function BranchAddButtons({ data, onAddLeft, onAddRight }) {
  const showLeftButton = data.isStarter !== true && data.onAddBranchLeft;
  const showRightButton = data.isTerminal !== true && data.onAddBranchRight;

  return (
    <>
      {showLeftButton && (
        <button
          type="button"
          className="flow-node__add-branch-btn flow-node__add-branch-btn--left"
          onClick={onAddLeft}
          title="Add branch from left"
        >
          <IconPlus size={14} stroke={2} />
        </button>
      )}
      {showRightButton && (
        <button
          type="button"
          className="flow-node__add-branch-btn flow-node__add-branch-btn--right"
          onClick={onAddRight}
          title="Add branch to right"
        >
          <IconPlus size={14} stroke={2} />
        </button>
      )}
    </>
  );
}

BranchAddButtons.propTypes = {
  data: PropTypes.shape({
    isStarter: PropTypes.bool,
    isTerminal: PropTypes.bool,
    onAddBranchLeft: PropTypes.func,
    onAddBranchRight: PropTypes.func,
  }).isRequired,
  onAddLeft: PropTypes.func,
  onAddRight: PropTypes.func,
};

function NodeActions({ data, onCopy, onDelete, onPlay }) {
  if (data.onDelete) {
    return (
      <div className="flow-node__actions">
        <button
          type="button"
          className="flow-node__action-btn flow-node__action-btn--delete"
          onClick={onDelete}
          title="Delete node"
        >
          <IconTrash size={22} stroke={1.8} />
        </button>
        <button
          type="button"
          className="flow-node__action-btn flow-node__action-btn--copy"
          onClick={onCopy}
          title="Duplicate node"
        >
          <IconCopyPlus size={22} stroke={1.8} />
        </button>
        <button
          type="button"
          className="flow-node__action-btn flow-node__action-btn--play"
          onClick={onPlay}
          title="Run node"
        >
          <IconPlayerPlay size={22} stroke={1.8} />
        </button>
      </div>
    );
  }

  return null;
}

NodeActions.propTypes = {
  data: PropTypes.shape({
    onDelete: PropTypes.func,
  }).isRequired,
  onCopy: PropTypes.func,
  onDelete: PropTypes.func,
  onPlay: PropTypes.func,
};

export function BaseNode({ id, data, selected }) {
  const { getNodes } = useReactFlow();

  // Get consistent accent color for this node
  const iconAccentColor = useMemo(
    () =>
      resolveNodeIconAccentColor({
        id,
        icon: data.icon,
        nodeType: data.nodeType,
        nodeIndex: data.nodeIndex,
      }),
    [id, data.icon, data.nodeType, data.nodeIndex]
  );

  // Get the dynamic icon based on type and title (which now handles library fallbacks and deduplication)
  const dynamicIcon = useMemo(() => {
    return getUniqueDynamicIcon(id, data.label, data.nodeType, getNodes());
    // We intentionally omit getNodes to avoid re-rendering on every flow change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, data.label, data.nodeType]);

  const Icon = data.icon || dynamicIcon;
  const libraryMeta = NODE_LIBRARY_MAP[data.nodeType] || {};
  const updateNodeInternals = useUpdateNodeInternals();
  const connectedSourceHandles = new Set(getConnectedSourceHandles(data));
  const branchSourceHandlePositions = data.branchSourceHandlePositions || {};
  const branchHandleSignature = JSON.stringify(branchSourceHandlePositions);

  useEffect(() => {
    if (id) {
      updateNodeInternals(id);
    }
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
  const nodeTypeLabel = getNodeTypeLabel({
    isAgent,
    isHumanApproval: data.nodeType === 'human_approval',
    isIfElse: data.nodeType === 'if_else',
    libraryMeta,
  });
  const statusLabel = data.status || 'Idle';
  const shouldShowStatus = String(statusLabel).toLowerCase() !== 'idle';
  const renderTargetHandles = data.showTargetHandle;
  const renderSourceHandles = data.showSourceHandle;
  const branchSourceHandles = getBranchSourceHandles(data.nodeType);
  const nodeLabel = getNodeLabel({
    agentName: data.agentName,
    isAgent,
    label: data.label,
  });

  return (
    <div
      className={cn('flow-node', selected && 'flow-node--selected')}
      data-status={data.status}
      data-node-type={data.nodeType}
    >
      {renderTargetHandles && <FlowHandleGroup handles={TARGET_HANDLE_CONFIGS} type="target" />}
      <div className="flow-node__body">
        <div
          className={cn(
            'flow-node__icon',
            statusLabel === 'Executing' && 'flow-node__icon--executing'
          )}
          style={getIconAccentStyle(iconAccentColor)}
        >
          <NodeIconContent Icon={Icon} agentAvatar={data.agentAvatar} isAgent={isAgent} />
        </div>
        <div className="flow-node__content">
          <span className="flow-node__label">{nodeLabel}</span>
          <NodeStatus
            shouldShowStatus={shouldShowStatus}
            statusLabel={statusLabel}
            nodeTypeLabel={nodeTypeLabel}
          />
        </div>
      </div>
      {renderSourceHandles && (
        <NodeSourceHandles
          branchHandlePositions={branchSourceHandlePositions}
          branchHandles={branchSourceHandles}
          connectedHandles={connectedSourceHandles}
        />
      )}
      <BranchAddButtons data={data} onAddLeft={handleAddLeft} onAddRight={handleAddRight} />
      <NodeActions data={data} onCopy={handleCopy} onDelete={handleDelete} onPlay={handlePlay} />
    </div>
  );
}

BaseNode.propTypes = {
  id: PropTypes.string,
  data: PropTypes.shape({
    agentAvatar: PropTypes.string,
    agentName: PropTypes.string,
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
  const strokeColor = getEdgeStrokeColor(edgeStatus);
  const strokeWidth = getEdgeStrokeWidth(edgeStatus);

  const customStyle = {
    ...style,
    stroke: strokeColor,
    strokeWidth,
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
