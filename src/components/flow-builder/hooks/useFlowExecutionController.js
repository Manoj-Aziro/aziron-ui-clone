import { useCallback } from 'react';
import { toast } from 'sonner';

import { analyzeDependencies, evaluateFormulaExpression, toFormulaNumber } from '../utils';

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
        nds.map((n) =>
          n.id === currentNode.id ? { ...n, data: { ...n.data, status: 'Executing' } } : n
        )
      );

      setCurrentExecutingNode({
        ...currentNode,
        data: { ...currentNode.data, status: 'Executing' },
      });

      setSelectedNode((prev) => {
        if (prev?.id === currentNode.id) {
          return { ...prev, data: { ...prev.data, status: 'Executing' } };
        }
        return prev;
      });

      await new Promise((resolve) => setTimeout(resolve, 1500));

      const calculatedOutputs = { ...currentNode.data.outputs };
      const resolvedInputs = { ...currentNode.data.inputs };
      const formula = currentNode.data.config?.formula;

      if (formula) {
        try {
          const context = { input: {}, nodes: {} };

          if (currentNode.data.inputs) {
            Object.entries(currentNode.data.inputs).forEach(([key, input]) => {
              if (input.source === 'node' && input.sourceNode && input.sourceOutput) {
                const sourceNode = currentNodes.find((n) => n.id === input.sourceNode);
                if (sourceNode?.data?.outputs?.[input.sourceOutput]) {
                  const resolvedValue = sourceNode.data.outputs[input.sourceOutput].value;
                  context.input[key] = resolvedValue;
                  resolvedInputs[key] = { ...input, value: resolvedValue };
                } else {
                  context.input[key] = input.value;
                }
              } else {
                context.input[key] = input.value;
              }
            });
          }

          currentNodes.forEach((n) => {
            if (n.id !== currentNode.id && n.data.outputs) {
              context.nodes[n.id] = { outputs: {} };
              Object.entries(n.data.outputs).forEach(([key, output]) => {
                context.nodes[n.id].outputs[key] = output.value;
              });
            }
          });

          let evaluableFormula = formula;
          evaluableFormula = evaluableFormula.replace(/\{\{\s*input\.(\w+)\s*\}\}/g, (_, key) =>
            String(toFormulaNumber(context.input[key]))
          );
          evaluableFormula = evaluableFormula.replace(
            /\{\{\s*nodes\.([^.]+)\.outputs\.(\w+)\s*\}\}/g,
            (_, nodeId, outputKey) =>
              String(toFormulaNumber(context.nodes[nodeId]?.outputs?.[outputKey]))
          );

          const result = evaluateFormulaExpression(evaluableFormula);

          const firstOutputKey = Object.keys(calculatedOutputs)[0];
          if (firstOutputKey) {
            calculatedOutputs[firstOutputKey] = {
              ...calculatedOutputs[firstOutputKey],
              value: result,
            };
          }
        } catch (error) {
          console.error('Formula evaluation error:', error);
          toast.error(`Error in ${currentNode.data.label}: ${error.message}`);
        }
      }

      setNodes((nds) =>
        nds.map((n) =>
          n.id === currentNode.id
            ? {
                ...n,
                data: {
                  ...n.data,
                  status: 'Completed',
                  outputs: calculatedOutputs,
                  inputs: resolvedInputs,
                },
              }
            : n
        )
      );

      currentNodes = currentNodes.map((n) =>
        n.id === currentNode.id
          ? {
              ...n,
              data: {
                ...n.data,
                status: 'Completed',
                outputs: calculatedOutputs,
                inputs: resolvedInputs,
              },
            }
          : n
      );

      setSelectedNode((prev) => {
        if (prev?.id === currentNode.id) {
          return {
            ...prev,
            data: {
              ...prev.data,
              status: 'Completed',
              outputs: calculatedOutputs,
              inputs: resolvedInputs,
            },
          };
        }
        return prev;
      });

      setExecutedNodes((prev) => [
        ...prev,
        {
          ...currentNode,
          data: {
            ...currentNode.data,
            status: 'Completed',
            outputs: calculatedOutputs,
            inputs: resolvedInputs,
          },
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
