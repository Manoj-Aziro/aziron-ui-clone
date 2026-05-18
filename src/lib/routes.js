export const appRoutes = {
  marketplace: '/marketplace',
  agents: '/agents',
  flows: '/flows',
  agentEdit: (agentId) => `/agents/${agentId}/edit`,
  flowEdit: (flowId) => `/flows/${flowId}`,
};
