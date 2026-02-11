import { CHAT_RUNTIME, CHAT_RUNTIME_MODES } from '@/constants';

const DONE_TOKEN = '[DONE]';
const EMPTY_RESPONSE_FALLBACK =
  '⚠️ The agent did not return any content. Please try again or adjust your request.';

const FINAL_EVENT_TYPES = new Set(['agent_response_complete', 'final_response']);

const createId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}`;
const isPlainObject = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const getLastUserText = (messages = []) => {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role !== 'user' || !Array.isArray(message.parts)) continue;
    const text = message.parts
      .filter((part) => part?.type === 'text' && typeof part.text === 'string')
      .map((part) => part.text)
      .join('\n')
      .trim();

    if (text) {
      return text;
    }
  }

  return '';
};

const extractContent = (parsed) => {
  if (typeof parsed?.content === 'string') return parsed.content;
  if (typeof parsed?.message === 'string') return parsed.message;
  return '';
};

const parseEventType = (parsed) => parsed?.event_type || parsed?.type || '';
const buildMessageMetadata = (parsed) => {
  const metadata = {
    ...(parsed?.metadata || {}),
  };

  if (parsed?.conversation_id) {
    metadata.conversationId = parsed.conversation_id;
  }

  if (parsed?.model) {
    metadata.model = parsed.model;
  }

  const eventType = parseEventType(parsed);
  if (eventType) {
    metadata.eventType = eventType;
  }

  if (parsed?.timestamp) {
    metadata.timestamp = parsed.timestamp;
  }

  if (typeof parsed?.done === 'boolean') {
    metadata.done = parsed.done;
  }

  return metadata;
};

const closeCurrentMessage = (controller, state) => {
  if (!state.current.textPartId) {
    return;
  }

  controller.enqueue({
    type: 'text-end',
    id: state.current.textPartId,
  });

  state.current = {
    messageId: null,
    textPartId: null,
  };
};

const startMessage = (controller, state, messageId, metadata) => {
  if (!messageId) return;

  if (state.current.messageId && state.current.messageId !== messageId) {
    closeCurrentMessage(controller, state);
  }

  if (state.current.messageId === messageId) {
    return;
  }

  const textPartId = createId('text');

  controller.enqueue({
    type: 'start',
    messageId,
    messageMetadata: metadata,
  });

  controller.enqueue({
    type: 'text-start',
    id: textPartId,
  });

  state.current = {
    messageId,
    textPartId,
  };
  state.streamHasMessages = true;
};

const appendMessageText = (controller, state, content) => {
  if (!content || !state.current.textPartId) return;

  controller.enqueue({
    type: 'text-delta',
    id: state.current.textPartId,
    delta: content,
  });
};

const emitFallbackMessage = (controller, state) => {
  const fallbackMessageId = createId('assistant');
  startMessage(controller, state, fallbackMessageId, {});
  appendMessageText(controller, state, EMPTY_RESPONSE_FALLBACK);
  closeCurrentMessage(controller, state);
};

const finishStream = (controller, state, finishReason = 'stop') => {
  if (state.closed) return;

  closeCurrentMessage(controller, state);

  if (!state.streamHasMessages) {
    emitFallbackMessage(controller, state);
  }

  controller.enqueue({
    type: 'finish',
    finishReason,
  });

  state.closed = true;
  controller.close();
};

const processSseLine = ({ line, controller, state, onConversationId }) => {
  const trimmedLine = line.trim();
  if (!trimmedLine || trimmedLine.startsWith(':') || trimmedLine.startsWith('event:')) {
    return false;
  }

  if (!trimmedLine.startsWith('data:')) {
    return false;
  }

  const data = trimmedLine.substring(5).trim();
  if (!data) return false;
  if (data === DONE_TOKEN) {
    finishStream(controller, state, 'stop');
    return true;
  }

  try {
    const parsed = JSON.parse(data);
    if (parsed?.conversation_id && typeof parsed.conversation_id === 'string') {
      onConversationId?.(parsed.conversation_id);
    }

    const eventType = parseEventType(parsed);
    const content = extractContent(parsed);
    const metadata = buildMessageMetadata(parsed);
    const messageId =
      parsed?.id && typeof parsed.id === 'string' ? parsed.id : createId('assistant');

    if (eventType === 'error' || parsed?.error) {
      const errorText = parsed?.error || content || 'Agent streaming failed';
      startMessage(controller, state, messageId, metadata);
      appendMessageText(controller, state, errorText);
      closeCurrentMessage(controller, state);
      controller.enqueue({ type: 'error', errorText });
      return false;
    }

    if (typeof content === 'string' && content.length > 0) {
      startMessage(controller, state, messageId, metadata);
      appendMessageText(controller, state, content);
    }

    if (eventType === 'stream_complete') {
      if (state.current.messageId === messageId) {
        closeCurrentMessage(controller, state);
      }
      return false;
    }

    if (eventType !== 'agent_response_chunk' && state.current.messageId === messageId) {
      closeCurrentMessage(controller, state);
    }

    if (FINAL_EVENT_TYPES.has(eventType) || parsed?.done === true) {
      finishStream(controller, state, 'stop');
      return true;
    }
  } catch {
    // Ignore malformed lines and continue parsing the stream.
  }

  return false;
};

const buildUiMessageChunkStream = ({ responseStream, onConversationId }) => {
  const reader = responseStream.getReader();
  const decoder = new TextDecoder();

  return new globalThis.ReadableStream({
    async start(controller) {
      const state = {
        current: {
          messageId: null,
          textPartId: null,
        },
        streamHasMessages: false,
        closed: false,
      };

      try {
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();

          if (done) {
            break;
          }

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const shouldClose = processSseLine({
              line,
              controller,
              state,
              onConversationId,
            });

            if (shouldClose) {
              return;
            }
          }
        }

        if (buffer.trim()) {
          processSseLine({
            line: buffer,
            controller,
            state,
            onConversationId,
          });
        }

        finishStream(controller, state, 'stop');
      } catch (error) {
        controller.enqueue({
          type: 'error',
          errorText: error?.message || 'Failed to process streaming response',
        });
        finishStream(controller, state, 'error');
      } finally {
        reader.releaseLock();
      }
    },
  });
};

export const createAgentSSETransport = ({
  baseUrl = import.meta.env.VITE_BACKEND_BASE_URL || 'http://localhost:8080',
  getAgentId,
  getToken,
  getConversationId,
  onConversationId,
  orchestration_mode = 'buffer',
}) => ({
  async sendMessages({ messages, abortSignal, body }) {
    const agentId = getAgentId?.();
    const token = getToken?.();
    const conversationId = body?.conversationId ?? getConversationId?.() ?? null;
    const message = getLastUserText(messages);

    if (!agentId) {
      throw new Error('Missing agent id for AI chat transport');
    }

    if (!token) {
      throw new Error('Missing auth token for AI chat transport');
    }

    const baseStreamUrl = `${baseUrl}/api/v1/agents/${agentId}/stream`;
    const streamEndpoint = conversationId ? `${baseStreamUrl}/${conversationId}` : baseStreamUrl;

    const response = await fetch(streamEndpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message,
        orchestration_mode,
      }),
      signal: abortSignal,
    });

    if (!response.ok || !response.body) {
      throw new Error(`Agent streaming failed: ${response.status} ${response.statusText}`);
    }

    return buildUiMessageChunkStream({
      responseStream: response.body,
      onConversationId,
    });
  },

  async reconnectToStream() {
    return null;
  },
});

const getTextFromUiMessage = (uiMessage) => {
  if (!Array.isArray(uiMessage?.parts)) return '';

  return uiMessage.parts
    .filter((part) => part?.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text)
    .join('')
    .trim();
};

const toFilePart = (attachment, index) => {
  const mediaType =
    typeof attachment?.type === 'string' && attachment.type
      ? attachment.type
      : 'application/octet-stream';
  const filename =
    typeof attachment?.name === 'string' && attachment.name ? attachment.name : `file-${index + 1}`;
  const url =
    (typeof attachment?.data === 'string' && attachment.data) ||
    (typeof attachment?.preview === 'string' && attachment.preview) ||
    '';

  if (!url) {
    return null;
  }

  return {
    type: 'file',
    mediaType,
    filename,
    url,
  };
};

const toSidebarFileAttachment = (filePart, index) => ({
  id: `file_${index + 1}`,
  name: filePart?.filename || `file-${index + 1}`,
  type: filePart?.mediaType || 'application/octet-stream',
  data: filePart?.url || '',
});

export const mapUiMessageToSidebarMessage = (uiMessage) => {
  const sender = uiMessage?.role === 'assistant' ? 'agent' : 'user';
  const text = getTextFromUiMessage(uiMessage);
  const metadata = isPlainObject(uiMessage?.metadata) ? uiMessage.metadata : {};
  const customMetadata = isPlainObject(metadata.custom) ? metadata.custom : {};
  const azironMetadata = isPlainObject(customMetadata.aziron) ? customMetadata.aziron : {};
  const fileParts = Array.isArray(uiMessage?.parts)
    ? uiMessage.parts.filter((part) => part?.type === 'file')
    : [];
  const derivedFileAttachments = fileParts.map(toSidebarFileAttachment);
  const fileAttachments = Array.isArray(azironMetadata.fileAttachments)
    ? azironMetadata.fileAttachments
    : derivedFileAttachments;

  return {
    id: uiMessage?.id || createId('msg'),
    sender,
    data: text,
    model: azironMetadata.model || metadata.model,
    error: Boolean(azironMetadata.error),
    aborted: Boolean(azironMetadata.aborted),
    fileAttachments,
    metadata,
  };
};

const toText = (value) => (typeof value === 'string' ? value : value ? JSON.stringify(value) : '');

export const mapSidebarMessagesToUiMessages = (messages = []) =>
  messages
    .filter((message) => message?.sender === 'user' || message?.sender === 'agent')
    .map((message) => {
      const text = toText(message.data);
      const fileParts =
        message.sender === 'user' && Array.isArray(message.fileAttachments)
          ? message.fileAttachments.map(toFilePart).filter(Boolean)
          : [];
      const messageMetadata = isPlainObject(message.metadata) ? message.metadata : {};
      const messageCustom = isPlainObject(messageMetadata.custom) ? messageMetadata.custom : {};
      const azironCustom = isPlainObject(messageCustom.aziron) ? messageCustom.aziron : {};
      const normalizedFileAttachments = Array.isArray(message.fileAttachments)
        ? message.fileAttachments
        : [];
      const parts = [
        ...(text
          ? [
              {
                type: 'text',
                text,
                state: 'done',
              },
            ]
          : []),
        ...fileParts,
      ];

      return {
        id: message.id || createId('msg'),
        role: message.sender === 'agent' ? 'assistant' : 'user',
        metadata: {
          ...messageMetadata,
          custom: {
            ...messageCustom,
            aziron: {
              ...azironCustom,
              model: message.model ?? azironCustom.model,
              error: Boolean(message.error),
              aborted: Boolean(message.aborted),
              fileAttachments: normalizedFileAttachments,
            },
          },
        },
        parts,
      };
    });

export const isAssistantRuntimeEnabled = () => CHAT_RUNTIME === CHAT_RUNTIME_MODES.ASSISTANT;
