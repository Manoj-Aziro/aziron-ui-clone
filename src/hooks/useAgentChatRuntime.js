import { useMemo } from 'react';
import { useExternalStoreRuntime } from '@assistant-ui/react';

/**
 * Bridges Redux agent chat state to assistant-ui runtime.
 *
 * @param {Object} options
 * @param {Object} options.chatState - Agent chat state from Redux { messages, status }
 * @param {Function} options.onSend - Callback to dispatch sendAgentMessage
 * @param {boolean} options.isDisabled - Whether the composer should be disabled
 */
export function useAgentChatRuntime({ chatState, onSend, isDisabled = false }) {
  const messages = chatState?.messages ?? [];
  const isRunning = chatState?.status === 'loading';

  const convertMessage = useMemo(
    () => (msg) => ({
      role: msg.sender === 'user' ? 'user' : 'assistant',
      content: [{ type: 'text', text: msg.data ?? '' }],
      id: msg.id,
      createdAt: msg.metadata?.timestamp ? new Date(msg.metadata.timestamp) : undefined,
      status: msg.error
        ? { type: 'error', error: msg.data }
        : { type: 'complete' },
      metadata: {
        custom: {
          fileAttachments: msg.fileAttachments,
          model: msg.model,
          eventType: msg.metadata?.eventType,
          streaming: msg.metadata?.streaming,
        },
      },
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
