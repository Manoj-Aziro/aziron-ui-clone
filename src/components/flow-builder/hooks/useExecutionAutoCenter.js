import { useCallback, useEffect } from 'react';

export function useExecutionAutoCenter({
  flowExecutionStatus,
  flowExecutionId,
  reactFlowInstance,
  runningNodeId,
  nodes,
  canvasViewportRef,
  lastCenteredNodeIdRef,
  autoCenterTimeoutRef,
}) {
  useEffect(() => {
    const hasFinishedExecution = ['completed', 'failed', 'error', 'cancelled'].includes(
      flowExecutionStatus
    );

    if (flowExecutionId || hasFinishedExecution) {
      lastCenteredNodeIdRef.current = null;
    }
  }, [flowExecutionId, flowExecutionStatus, lastCenteredNodeIdRef]);

  const areAllNodesVisibleInCanvas = useCallback(() => {
    if (!reactFlowInstance || !canvasViewportRef.current || nodes.length === 0) {
      return false;
    }

    const viewport = reactFlowInstance.getViewport?.();
    if (!viewport || !Number.isFinite(viewport.zoom) || viewport.zoom <= 0) {
      return false;
    }

    const canvasWidth = canvasViewportRef.current.clientWidth;
    const canvasHeight = canvasViewportRef.current.clientHeight;

    if (!canvasWidth || !canvasHeight) {
      return false;
    }

    const margin = 14;
    let minScreenX = Number.POSITIVE_INFINITY;
    let maxScreenX = Number.NEGATIVE_INFINITY;
    let minScreenY = Number.POSITIVE_INFINITY;
    let maxScreenY = Number.NEGATIVE_INFINITY;

    nodes.forEach((node) => {
      const x = Number(node.position?.x) || 0;
      const y = Number(node.position?.y) || 0;
      const width = node.measured?.width || node.width || 220;
      const height = node.measured?.height || node.height || 72;

      const left = x * viewport.zoom + viewport.x;
      const top = y * viewport.zoom + viewport.y;
      const right = (x + width) * viewport.zoom + viewport.x;
      const bottom = (y + height) * viewport.zoom + viewport.y;

      minScreenX = Math.min(minScreenX, left);
      maxScreenX = Math.max(maxScreenX, right);
      minScreenY = Math.min(minScreenY, top);
      maxScreenY = Math.max(maxScreenY, bottom);
    });

    return (
      minScreenX >= margin &&
      minScreenY >= margin &&
      maxScreenX <= canvasWidth - margin &&
      maxScreenY <= canvasHeight - margin
    );
  }, [canvasViewportRef, nodes, reactFlowInstance]);

  useEffect(() => {
    if (!reactFlowInstance || !runningNodeId) {
      return;
    }

    if (areAllNodesVisibleInCanvas()) {
      return;
    }

    if (lastCenteredNodeIdRef.current === runningNodeId) {
      return;
    }

    lastCenteredNodeIdRef.current = runningNodeId;

    const node =
      reactFlowInstance.getNode?.(runningNodeId) || nodes.find((item) => item.id === runningNodeId);
    if (!node?.position) {
      return;
    }

    const width = node.measured?.width || node.width || 220;
    const height = node.measured?.height || node.height || 72;
    const centerX = node.position.x + width / 2;
    const centerY = node.position.y + height / 2;
    const currentZoom = reactFlowInstance.getViewport?.()?.zoom || 1;

    if (autoCenterTimeoutRef.current) {
      globalThis.clearTimeout(autoCenterTimeoutRef.current);
    }

    autoCenterTimeoutRef.current = globalThis.setTimeout(() => {
      if (typeof reactFlowInstance.setCenter === 'function') {
        reactFlowInstance.setCenter(centerX, centerY, {
          duration: 520,
          zoom: currentZoom,
        });
        return;
      }

      reactFlowInstance.fitView?.({
        nodes: [node],
        padding: 0.4,
        duration: 520,
        includeHiddenNodes: true,
        minZoom: currentZoom,
        maxZoom: currentZoom,
      });
    }, 120);

    return () => {
      if (autoCenterTimeoutRef.current) {
        globalThis.clearTimeout(autoCenterTimeoutRef.current);
        autoCenterTimeoutRef.current = null;
      }
    };
  }, [
    areAllNodesVisibleInCanvas,
    autoCenterTimeoutRef,
    lastCenteredNodeIdRef,
    nodes,
    reactFlowInstance,
    runningNodeId,
  ]);
}
