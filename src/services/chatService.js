import { postMessage as postChatMessage } from '@/services/apiService';

const MOCK_LATENCY_MS = 4000;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const createMockMarkdownResponse = (message) => {
  const id = `chatcmpl_${Math.random().toString(36).slice(2)}`;

  return {
    id,
    content:
      `You said: "${message}"\n\n` +
      'This is a mock response. When the backend is available, this message will be replaced with the real agent reply.\n\n' +
      'Features available now:\n' +
      '- Markdown rendering (including code blocks)\n' +
      '- Quick prompts\n' +
      '- Auto-scroll and loading indicators\n\n' +
      '```js\n// Example highlighted code block\nexport function hello(name) {\n  return `Hello, ${name}!`;\n}\n```',
    model: 'gpt-4.1-2025-04-14',
    usage: {
      prompt_tokens: 64,
      completion_tokens: 120,
      total_tokens: 184,
    },
  };
};

const createMockAdaptiveCardResponse = (message) => {
  const id = `chatcmpl_${Math.random().toString(36).slice(2)}`;
  const payload = {
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
    type: 'AdaptiveCard',
    version: '1.5',
    body: [
      {
        type: 'TextBlock',
        text: 'Conversation Summary',
        size: 'Medium',
        weight: 'Bolder',
      },
      {
        type: 'TextBlock',
        text: 'Here is a structured snapshot of the latest exchange.',
        wrap: true,
        spacing: 'Small',
      },
      {
        type: 'FactSet',
        facts: [
          { title: 'User Query', value: message || '—' },
          { title: 'Status', value: 'In progress' },
          { title: 'Owner', value: 'Aziron Assistant' },
        ],
      },
      {
        type: 'TextBlock',
        text: 'Need anything else? Reply with additional instructions.',
        wrap: true,
        spacing: 'Medium',
      },
    ],
  };

  return {
    id,
    content: JSON.stringify(payload),
    model: 'gpt-4.1-2025-04-14',
    usage: {
      prompt_tokens: 48,
      completion_tokens: 90,
      total_tokens: 138,
    },
  };
};

let lastMockWasCard = true;

const mockSendMessage = async ({ message }) => {
  await delay(MOCK_LATENCY_MS);
  lastMockWasCard = !lastMockWasCard;
  return lastMockWasCard
    ? createMockAdaptiveCardResponse(message)
    : createMockMarkdownResponse(message);
};

export async function sendMessage({ agentId, message, orchestration_mode = 'buffer' }) {
  const response = await postChatMessage(agentId, {
    agentId,
    message,
    orchestration_mode,
  });

  return response?.data ?? response;
}

export default { sendMessage };
