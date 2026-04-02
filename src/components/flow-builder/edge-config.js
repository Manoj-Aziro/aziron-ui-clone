import { MarkerType } from '@xyflow/react';

export const defaultEdgeOptions = {
  type: 'addable-edge',
  style: { stroke: 'var(--flow-edge-color)', strokeWidth: 2 },
  markerEnd: {
    type: MarkerType.ArrowClosed,
    color: 'var(--flow-edge-color)',
    width: 16,
    height: 16,
  },
};
