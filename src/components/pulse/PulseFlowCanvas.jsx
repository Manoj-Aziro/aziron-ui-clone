import { useMemo } from 'react';
import PropTypes from 'prop-types';
import { ReactFlow, ReactFlowProvider, Background, BackgroundVariant } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { nodeTypes, edgeTypes } from '@/components/flow-builder/comp/FlowNodes';
import '@/components/flow-builder/flow-builder.css';
import { pulseGraphToReactFlow } from '@/lib/pulse/flowGraph';

// Read-only rendering of a Pulse flow graph on the shared @xyflow canvas. Reused by the flow detail
// (static preview) and the flow-run detail (live per-stage status). Nodes are not draggable; an
// optional onNodeClick deep-links a stage node to its session.
function Canvas({ graph, stageByNode, currentNodeId, onNodeClick, height }) {
  const { nodes, edges } = useMemo(
    () => pulseGraphToReactFlow(graph, { stageByNode, currentNodeId }),
    [graph, stageByNode, currentNodeId]
  );

  return (
    <div style={{ height: height || 360 }} className="overflow-hidden rounded-xl border bg-card">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ padding: 0.24, includeHiddenNodes: true, maxZoom: 1 }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={!!onNodeClick}
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_, node) => onNodeClick?.(node)}
        minZoom={0.2}
        className="flow-builder__react-flow"
      >
        <Background variant={BackgroundVariant.Dots} gap={36} size={3} color="rgb(203,213,225)" />
      </ReactFlow>
    </div>
  );
}

Canvas.propTypes = {
  graph: PropTypes.object,
  stageByNode: PropTypes.object,
  currentNodeId: PropTypes.string,
  onNodeClick: PropTypes.func,
  height: PropTypes.number,
};

export default function PulseFlowCanvas(props) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}

PulseFlowCanvas.propTypes = Canvas.propTypes;
