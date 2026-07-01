export const appRoutes = {
  marketplace: '/marketplace',
  agents: '/agents',
  flows: '/flows',
  skills: '/skills',
  agentEdit: (agentId) => `/agents/${agentId}/edit`,
  flowEdit: (flowId) => `/flows/${flowId}`,
  skillEdit: (skillId) => `/skills/${skillId}/edit`,
};
