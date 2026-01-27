import { useMemo } from 'react';
import { useExternalStoreRuntime } from '@assistant-ui/react';

/**
 * Bridges Redux dashboard chat state to assistant-ui runtime.
 *
 * @param {Object} options
 * @param {Object|null} options.conversation - Current conversation from Redux
 * @param {Function} options.onSend - Callback to dispatch sendDashboardMessage
 * @param {boolean} options.isDisabled - Whether the composer should be disabled
 */
export function useDashboardChatRuntime({ conversation, onSend, isDisabled = false }) {
  const messages = conversation?.messages ?? [];
  const isRunning = conversation?.status === 'loading';

  const convertMessage = useMemo(
    () => (msg) => ({
      role: msg.role === 'user' ? 'user' : 'assistant',
      content: [{ type: 'text', text: msg.content ?? '' }],
      id: msg.id,
      createdAt: msg.createdAt ? new Date(msg.createdAt) : undefined,
      status: msg.error
        ? { type: 'error', error: msg.content }
        : { type: 'complete' },
    }),
    []
  );

  const runtime = useExternalStoreRuntime({
    messages,
    isRunning,
    isDisabled,
    convertMessage,
    onNew: async (message) => {
      const textPart = message.content?.find((p) => p.type === 'text');
      const text = textPart?.text ?? '';
      if (text.trim()) {
        onSend(text);
      }
    },
  });

  return runtime;
}
