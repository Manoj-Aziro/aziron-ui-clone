export const APP_NAME = 'Aziron UI';
export const APP_DESCRIPTION =
  'Automate complex tasks by connecting agents, APIs, and services in one place. Build powerful workflows with drag-and-drop simplicity and AI-driven intelligence.';

export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/api/v1/auth/login',
  },
  AGENTS: {
    GET: '/api/v1/agents',
  },
  CHAT: {
    POST_MESSAGE: (agentId) => `/api/v1/agents/${agentId}/message`,
  },
};
