import { useCallback } from 'react';
import { toast } from 'sonner';

import { analyzeDependencies, evaluateFormulaExpression, toFormulaNumber } from '../utils';

const withNodeStatus = (node, status, extraData = {}) => ({
  ...node,
  data: {
    ...node.data,
    status,
    ...extraData,
  },
});

const getFormulaContext = (currentNode, currentNodes, resolvedInputs) => {
  const context = { input: {}, nodes: {} };

  Object.entries(currentNode.data.inputs || {}).forEach(([key, input]) => {
    if (input.source === 'node' && input.sourceNode && input.sourceOutput) {
      const sourceNode = currentNodes.find((node) => node.id === input.sourceNode);
      const resolvedOutput = sourceNode?.data?.outputs?.[input.sourceOutput];
      if (resolvedOutput) {
        context.input[key] = resolvedOutput.value;
        resolvedInputs[key] = { ...input, value: resolvedOutput.value };
        return;
      }
    }

    context.input[key] = input.value;
  });

  currentNodes.forEach((node) => {
    if (node.id === currentNode.id || !node.data.outputs) {
      return;
    }

    context.nodes[node.id] = { outputs: {} };
    Object.entries(node.data.outputs).forEach(([key, output]) => {
      context.nodes[node.id].outputs[key] = output.value;
    });
  });

  return context;
};

const evaluateNodeFormula = (formula, context) => {
  let evaluableFormula = formula;
  evaluableFormula = evaluableFormula.replace(/\{\{\s*input\.(\w+)\s*\}\}/g, (_, key) =>
    String(toFormulaNumber(context.input[key]))
  );
  evaluableFormula = evaluableFormula.replace(
    /\{\{\s*nodes\.([^.]+)\.outputs\.(\w+)\s*\}\}/g,
    (_, nodeId, outputKey) => String(toFormulaNumber(context.nodes[nodeId]?.outputs?.[outputKey]))
  );

  return evaluateFormulaExpression(evaluableFormula);
};

const resolveNodeExecutionData = (currentNode, currentNodes) => {
  const calculatedOutputs = { ...currentNode.data.outputs };
  const resolvedInputs = { ...currentNode.data.inputs };
  const formula = currentNode.data.config?.formula;

  if (!formula) {
    return { calculatedOutputs, resolvedInputs };
  }

  const context = getFormulaContext(currentNode, currentNodes, resolvedInputs);
  const result = evaluateNodeFormula(formula, context);
  const firstOutputKey = Object.keys(calculatedOutputs)[0];
  if (firstOutputKey) {
    calculatedOutputs[firstOutputKey] = {
      ...calculatedOutputs[firstOutputKey],
      value: result,
    };
  }

  return { calculatedOutputs, resolvedInputs };
};

export function useFlowExecutionController({
  isExecuting,
  onExecute,
  nodes,
  edges,
  setIsExecutingSidebarOpen,
  setIsExecuting,
  setExecutedNodes,
  setNodes,
  setCurrentExecutingNode,
  setSelectedNode,
}) {
  const handleExecuteFlow = useCallback(async () => {
    if (isExecuting && !onExecute) {
      return;
    }

    if (onExecute) {
      try {
        await onExecute();
      } catch (error) {
        console.error('Flow execute error:', error);
        toast.error(error?.message || 'Failed to execute flow');
      }

      return;
    }

    setIsExecutingSidebarOpen(true);
    setIsExecuting(true);
    setExecutedNodes([]);

    setNodes((nds) => nds.map((n) => ({ ...n, data: { ...n.data, status: 'Idle' } })));

    const {
      executionOrder: orderedIds,
      hasCycle,
      unresolvedNodeIds = [],
    } = analyzeDependencies(nodes, edges);
    if (hasCycle || orderedIds.length !== nodes.length) {
      setIsExecuting(false);
      setCurrentExecutingNode(null);
      setIsExecutingSidebarOpen(false);
      const cycleNodes = unresolvedNodeIds.length
        ? ` Nodes involved: ${unresolvedNodeIds.join(', ')}.`
        : '';
      toast.error(`Cannot execute flow with cyclic dependencies.${cycleNodes}`);
      return;
    }

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const nodesToExecute = orderedIds
      .map((id) => nodeById.get(id))
      .filter((n) => n && !n.data?.isTerminal);

    let currentNodes = [...nodes];

    for (const node of nodesToExecute) {
      const currentNode = currentNodes.find((n) => n.id === node.id) || node;

      setNodes((nds) =>
        nds.map((n) => (n.id === currentNode.id ? withNodeStatus(n, 'Executing') : n))
      );

      setCurrentExecutingNode(withNodeStatus(currentNode, 'Executing'));

      setSelectedNode((prev) => {
        if (prev?.id === currentNode.id) {
          return withNodeStatus(prev, 'Executing');
        }
        return prev;
      });

      await new Promise((resolve) => setTimeout(resolve, 1500));

      let calculatedOutputs;
      let resolvedInputs;
      try {
        ({ calculatedOutputs, resolvedInputs } = resolveNodeExecutionData(
          currentNode,
          currentNodes
        ));
      } catch (error) {
        calculatedOutputs = { ...currentNode.data.outputs };
        resolvedInputs = { ...currentNode.data.inputs };
        console.error('Formula evaluation error:', error);
        toast.error(`Error in ${currentNode.data.label}: ${error.message}`);
      }

      const completedData = { outputs: calculatedOutputs, inputs: resolvedInputs };

      setNodes((nds) =>
        nds.map((n) =>
          n.id === currentNode.id ? withNodeStatus(n, 'Completed', completedData) : n
        )
      );

      currentNodes = currentNodes.map((n) =>
        n.id === currentNode.id ? withNodeStatus(n, 'Completed', completedData) : n
      );

      setSelectedNode((prev) => {
        if (prev?.id === currentNode.id) {
          return withNodeStatus(prev, 'Completed', completedData);
        }
        return prev;
      });

      setExecutedNodes((prev) => [
        ...prev,
        {
          ...withNodeStatus(currentNode, 'Completed', completedData),
        },
      ]);
    }

    setIsExecuting(false);
    setCurrentExecutingNode(null);
    toast.success('Flow execution completed');
  }, [
    edges,
    isExecuting,
    nodes,
    onExecute,
    setCurrentExecutingNode,
    setExecutedNodes,
    setIsExecuting,
    setIsExecutingSidebarOpen,
    setNodes,
    setSelectedNode,
  ]);

  return { handleExecuteFlow };
}
