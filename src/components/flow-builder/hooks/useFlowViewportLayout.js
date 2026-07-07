import { useCallback, useEffect, useMemo } from 'react';

import {
  FLOW_INITIAL_FIT_MIN_ZOOM,
  FLOW_WRAP_START_X,
  FLOW_WRAP_START_Y,
  MIN_HORIZONTAL_NODE_GAP,
  WRAP_AFTER_COLUMNS,
  WRAP_ROW_GAP,
} from '../constants';
import { analyzeDependencies } from '../utils';

const compareNodePositionSignature = (left, right) => left.localeCompare(right);

export function useFlowViewportLayout({
  flowId,
  nodes,
  edges,
  runningNodeId,
  reactFlowInstance,
  setNodes,
  hasAppliedInitialFitRef,
  hasAppliedWideFlowWrapRef,
}) {
  const nodeLayoutSignature = useMemo(
    () =>
      nodes
        .map((node) => `${node.id}:${Math.round(node.position.x)}:${Math.round(node.position.y)}`)
        .sort(compareNodePositionSignature)
        .join('|'),
    [nodes]
  );

  const fitAllNodesToViewport = useCallback(
    (instance, duration = 360) => {
      if (!instance || nodes.length === 0) {
        return;
      }

      instance.fitView({
        padding: 0.24,
        includeHiddenNodes: true,
        minZoom: FLOW_INITIAL_FIT_MIN_ZOOM,
        maxZoom: 1,
        duration,
      });
    },
    [nodes.length]
  );

  useEffect(() => {
    hasAppliedInitialFitRef.current = false;
    hasAppliedWideFlowWrapRef.current = false;
  }, [flowId, hasAppliedInitialFitRef, hasAppliedWideFlowWrapRef]);

  useEffect(() => {
    if (hasAppliedWideFlowWrapRef.current) {
      return;
    }

    if (runningNodeId || nodes.length < WRAP_AFTER_COLUMNS + 1) {
      return;
    }

    const xPositions = nodes.map((node) => Number(node.position?.x) || 0);
    const yPositions = nodes.map((node) => Number(node.position?.y) || 0);
    const minX = Math.min(...xPositions);
    const maxX = Math.max(...xPositions);
    const minY = Math.min(...yPositions);
    const maxY = Math.max(...yPositions);

    const isSingleRow = maxY - minY <= 40;
    const isTooWide = maxX - minX > WRAP_AFTER_COLUMNS * (MIN_HORIZONTAL_NODE_GAP - 40);

    if (!isSingleRow || !isTooWide) {
      hasAppliedWideFlowWrapRef.current = true;
      return;
    }

    const { executionOrder: orderedIds } = analyzeDependencies(nodes, edges);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const nodePositionByOrder = new Map();
    orderedIds.forEach((id, index) => nodePositionByOrder.set(id, index));

    const orderedByFlow = [
      ...orderedIds.map((id) => nodeById.get(id)).filter(Boolean),
      ...nodes
        .filter((node) => !nodePositionByOrder.has(node.id))
        .sort((a, b) => {
          const ax = Number(a.position?.x) || 0;
          const bx = Number(b.position?.x) || 0;
          return ax !== bx ? ax - bx : a.id.localeCompare(b.id);
        }),
    ];

    if (orderedByFlow.length === nodes.length) {
      const positionMap = new Map();
      orderedByFlow.forEach((node, index) => {
        const row = Math.floor(index / WRAP_AFTER_COLUMNS);
        const col = index % WRAP_AFTER_COLUMNS;
        const visualCol = row % 2 === 1 ? WRAP_AFTER_COLUMNS - 1 - col : col;
        positionMap.set(node.id, {
          x: FLOW_WRAP_START_X + visualCol * MIN_HORIZONTAL_NODE_GAP,
          y: FLOW_WRAP_START_Y + row * WRAP_ROW_GAP,
        });
      });

      hasAppliedWideFlowWrapRef.current = true;
      hasAppliedInitialFitRef.current = false;

      setNodes((currentNodes) =>
        currentNodes.map((node) => {
          const nextPosition = positionMap.get(node.id);
          if (!nextPosition) {
            return node;
          }
          return { ...node, position: nextPosition };
        })
      );
    }
  }, [edges, hasAppliedInitialFitRef, hasAppliedWideFlowWrapRef, nodes, runningNodeId, setNodes]);

  useEffect(() => {
    if (!reactFlowInstance || nodes.length === 0 || runningNodeId) {
      return;
    }

    if (hasAppliedInitialFitRef.current) {
      return;
    }

    hasAppliedInitialFitRef.current = true;

    const initialFitTimeout = globalThis.setTimeout(() => {
      fitAllNodesToViewport(reactFlowInstance, 420);
    }, 80);

    const settleFitTimeout = globalThis.setTimeout(() => {
      fitAllNodesToViewport(reactFlowInstance, 260);
    }, 260);

    return () => {
      globalThis.clearTimeout(initialFitTimeout);
      globalThis.clearTimeout(settleFitTimeout);
    };
  }, [
    fitAllNodesToViewport,
    hasAppliedInitialFitRef,
    nodeLayoutSignature,
    nodes.length,
    reactFlowInstance,
    runningNodeId,
  ]);
}
