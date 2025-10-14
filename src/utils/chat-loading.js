export const LOADING_MESSAGES = [
  'Thinking...',
  'Generating response...',
  'Synthesizing ideas...',
  'Working on it...',
];

export function getLoadingMessage(userMessageCount = 0) {
  if (!Array.isArray(LOADING_MESSAGES) || LOADING_MESSAGES.length === 0) {
    return 'Thinking...';
  }

  const index = Math.abs(Number(userMessageCount)) % LOADING_MESSAGES.length;
  return LOADING_MESSAGES[index];
}
