import { postMessage as postChatMessage } from '@/services/apiService';

export async function sendMessage({ agentId, message, orchestration_mode = 'buffer' }) {
  const response = await postChatMessage(agentId, {
    agentId,
    message,
    orchestration_mode,
  });

  return response?.data ?? response;
}

export default { sendMessage };
