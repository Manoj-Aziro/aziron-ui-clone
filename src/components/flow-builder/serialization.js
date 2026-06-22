const NON_SERIALIZABLE_NODE_DATA_KEYS = new Set([
  'icon',
  'onDelete',
  'onCopy',
  'onPlay',
  'onAddBranchLeft',
  'onAddBranchRight',
  'onRequestInsert',
]);

function sanitizeNodeDataForRedux(data) {
  if (!data || typeof data !== 'object') {
    return data ?? {};
  }

  return Object.fromEntries(
    Object.entries(data).filter(([key]) => !NON_SERIALIZABLE_NODE_DATA_KEYS.has(key))
  );
}

export function sanitizeFlowNodeForRedux(node) {
  if (!node || typeof node !== 'object') {
    return null;
  }

  return {
    ...node,
    data: sanitizeNodeDataForRedux(node.data),
  };
}

export function buildSerializableFlowOverviewSteps(nodes) {
  return (Array.isArray(nodes) ? nodes : []).map((node) => ({
    id: node?.id ?? null,
    type: node?.type ?? null,
    position: node?.position ?? null,
    data: {
      label: node?.data?.label ?? node?.data?.agentName ?? 'Untitled Node',
      nodeType: node?.data?.nodeType ?? null,
      status: node?.data?.status ?? 'Idle',
      description: node?.data?.description ?? '',
    },
  }));
}
