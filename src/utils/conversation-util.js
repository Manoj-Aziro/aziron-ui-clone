import { VITAL_EVENTS_GROUPS } from '../constants';

/**
 * Utility functions for conversation message processing
 */

/**
 * Helper function to extract reasoning from thinking event content
 */
function extractReasoning(content) {
  if (!content || typeof content !== 'string') {
    return content;
  }

  try {
    // Try to find JSON block in the content
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch && jsonMatch[1]) {
      const parsed = JSON.parse(jsonMatch[1].trim());
      if (parsed.reasoning) {
        return parsed.reasoning;
      }
    }

    // Try to find JSON object directly
    const objectMatch = content.match(/\{[\s\S]*\}/);
    if (objectMatch) {
      const parsed = JSON.parse(objectMatch[0]);
      if (parsed.reasoning) {
        return parsed.reasoning;
      }
    }
  } catch (error) {
    // If parsing fails, return original content
    console.debug('Failed to extract reasoning from content:', error);
  }

  return content;
}

/**
 * Helper function to format tool event title
 */
function formatToolEventTitle(metadata) {
  const toolName = metadata?.tool_name || 'tool';
  return `Executing ${toolName}`;
}

/**
 * Helper function to extract and format tool result from content
 */
function formatToolResult(content) {
  if (!content || typeof content !== 'string') {
    return content;
  }

  try {
    // Parse the JSON content
    const parsed = JSON.parse(content);

    // Extract the result property
    const result = parsed.result;

    if (!Object.prototype.hasOwnProperty.call(parsed, 'result')) {
      return content;
    }

    // Format as JSON code block for streamdown to detect
    const formattedResult = JSON.stringify(result, null, 2);
    return `\`\`\`json\n${formattedResult}\n\`\`\``;
  } catch (error) {
    // If parsing fails, return original content
    console.debug('Failed to format tool result:', error);
    return content;
  }
}

/**
 * Group thinking and tool events by their association with user messages
 * @param {Array} messages - Normalized messages array
 * @returns {Array} Messages with grouped events
 */
function groupConversationEvents(messages) {
  const result = [];
  let currentUserMessageIndex = -1;
  const eventGroupsByMessage = {}; // Structure: { messageIndex: { eventType: [events], finalResponse: msg } }

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];

    // Track the current user message index
    if (msg.sender === 'user') {
      currentUserMessageIndex = i;
      result.push({ ...msg, originalIndex: i }); // Track original index to avoid indexOf later
      continue;
    }

    // Check if this is a final response event (role === 'assistant' && metadata.event_type === 'final_response')
    const isFinalResponseEvent =
      msg.role === 'assistant' && msg.metadata?.event_type === 'final_response';

    // Check if this is a thinking event (metadata.event_type === 'thinking' or metadata.eventType === 'thinking'/'agent_thinking')
    const isThinkingEvent =
      msg.sender === 'agent' &&
      (msg.metadata?.event_type === 'thinking' ||
        msg.metadata?.eventType === 'thinking' ||
        msg.metadata?.eventType === 'agent_thinking');

    // Check if this is a tool event (role === 'tool')
    const isToolEvent = msg.role === 'tool';

    // If this is a final response, associate it with the current user message
    if (isFinalResponseEvent) {
      if (!eventGroupsByMessage[currentUserMessageIndex]) {
        eventGroupsByMessage[currentUserMessageIndex] = {};
      }
      eventGroupsByMessage[currentUserMessageIndex].finalResponse = msg;
      continue;
    }

    let eventType;
    if (isThinkingEvent) {
      eventType = VITAL_EVENTS_GROUPS.REASONING;
    } else if (isToolEvent) {
      eventType = VITAL_EVENTS_GROUPS.TOOL_CALL;
    } else {
      // Regular agent answer (not thinking, not tool, not final_response)
      eventType = VITAL_EVENTS_GROUPS.AGENT_ANSWER;
    }

    // If this is an actual agent response (not an event), add it directly
    if (eventType === VITAL_EVENTS_GROUPS.AGENT_ANSWER) {
      result.push(msg);
      continue;
    }

    // Group events by their associated user message and event type
    if (!eventGroupsByMessage[currentUserMessageIndex]) {
      eventGroupsByMessage[currentUserMessageIndex] = {};
    }
    if (!eventGroupsByMessage[currentUserMessageIndex][eventType]) {
      eventGroupsByMessage[currentUserMessageIndex][eventType] = [];
    }
    eventGroupsByMessage[currentUserMessageIndex][eventType].push(msg);
  }

  // Create grouped event objects and insert them after their associated user message
  const finalResult = [];
  for (let i = 0; i < result.length; i++) {
    const currentMsg = result[i];
    const { originalIndex, ...msgWithoutIndex } = currentMsg;

    // Push message without the temporary originalIndex property
    finalResult.push(msgWithoutIndex);

    // If this is a user message and has associated events, add the grouped events
    if (currentMsg.sender === 'user' && eventGroupsByMessage[originalIndex]) {
      const messageIndex = originalIndex;
      // Add thinking events first (if any)
      if (eventGroupsByMessage[messageIndex][VITAL_EVENTS_GROUPS.REASONING]) {
        const thinkingEvents = eventGroupsByMessage[messageIndex][VITAL_EVENTS_GROUPS.REASONING];
        finalResult.push({
          type: `${VITAL_EVENTS_GROUPS.REASONING}-group`,
          eventType: VITAL_EVENTS_GROUPS.REASONING,
          id: `${VITAL_EVENTS_GROUPS.REASONING}-group-${messageIndex}-${thinkingEvents[0].id}`,
          eventGroupSteps: thinkingEvents.map((step) => ({
            id: step.id,
            content: extractReasoning(step.data),
            timestamp: step.metadata?.timestamp,
          })),
        });
      }

      // Then add tool execution events (if any)
      if (eventGroupsByMessage[messageIndex][VITAL_EVENTS_GROUPS.TOOL_CALL]) {
        const toolEvents = eventGroupsByMessage[messageIndex][VITAL_EVENTS_GROUPS.TOOL_CALL];
        finalResult.push({
          type: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group`,
          eventType: VITAL_EVENTS_GROUPS.TOOL_CALL,
          id: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group-${messageIndex}-${toolEvents[0].id}`,
          eventGroupSteps: toolEvents.map((step) => ({
            id: step.id,
            title: formatToolEventTitle(step.metadata),
            content: formatToolResult(step.data),
            timestamp: step.metadata?.timestamp,
          })),
        });
      }

      // Finally, add the final response (if any) - this should appear after thinking and tool events
      if (eventGroupsByMessage[messageIndex].finalResponse) {
        finalResult.push(eventGroupsByMessage[messageIndex].finalResponse);
      }
    }
  }

  return finalResult;
}

/**
 * TEMPORARY PATCH: Filter messages to show only user messages that have corresponding
 * final_response assistant messages, and the final_response assistant messages themselves
 * @param {Array} messages - Normalized messages array
 * @returns {Array} Filtered messages
 */
function filterFinalResponseMessages(messages) {
  // First pass: identify which user messages have final_response replies
  const userMessagesWithFinalResponse = new Set();
  let currentUserMessageId = null;

  for (const msg of messages) {
    if (msg.sender === 'user') {
      currentUserMessageId = msg.id;
    } else if (
      msg.sender === 'agent' &&
      msg.role === 'assistant' &&
      msg.metadata?.event_type === 'final_response' &&
      currentUserMessageId
    ) {
      userMessagesWithFinalResponse.add(currentUserMessageId);
    }
  }

  // Second pass: filter messages
  currentUserMessageId = null;

  return messages.filter((msg) => {
    if (msg.sender === 'user') {
      currentUserMessageId = msg.id;
      // Only keep user messages that have a final_response reply
      return userMessagesWithFinalResponse.has(msg.id);
    }

    // Keep assistant messages with final_response event type
    if (
      msg.sender === 'agent' &&
      msg.role === 'assistant' &&
      msg.metadata?.event_type === 'final_response' &&
      currentUserMessageId &&
      userMessagesWithFinalResponse.has(currentUserMessageId)
    ) {
      return true;
    }

    // Filter out everything else (thinking events, tool events, etc.)
    return false;
  });
}

/**
 * Normalize conversation messages from API response
 * @param {Object} conversationData - Raw conversation data from API
 * @returns {Array} Normalized messages array
 */
export function normalizeConversationMessages(conversationData) {
  if (!conversationData || !Array.isArray(conversationData.messages)) {
    return [];
  }

  const normalized = [...conversationData.messages]
    .sort((a, b) => {
      if (typeof a.sequence === 'number' && typeof b.sequence === 'number') {
        return a.sequence - b.sequence;
      }
      const aTime = new Date(a?.created_at ?? 0).getTime();
      const bTime = new Date(b?.created_at ?? 0).getTime();
      return aTime - bTime;
    })
    .flatMap((messageItem) => {
      const isAssistant = messageItem.role === 'assistant';
      const isTool = messageItem.role === 'tool';
      const isUser = messageItem.role === 'user';

      const rawContent =
        isAssistant || isTool
          ? (messageItem.content ?? '')
          : (messageItem.message ?? messageItem.content ?? '');
      const contentPieces = Array.isArray(rawContent) ? rawContent : [rawContent];

      return contentPieces
        .map((contentPiece, index) => {
          let text = contentPiece;

          if (typeof text === 'object' && text !== null) {
            try {
              text = JSON.stringify(text);
            } catch (error) {
              console.error('Failed to stringify conversation message content', error);
              text = '';
            }
          } else if (typeof text !== 'string') {
            text = text == null ? '' : String(text);
          }

          if (!text) {
            return null;
          }

          // Convert API format {{variable}} to display format /variable for user messages
          const displayText = isUser ? text.replace(/\{\{([a-zA-Z0-9_-]+)\}\}/g, '/$1') : text;

          return {
            id:
              (contentPieces.length === 1
                ? messageItem.id
                : `${messageItem.id || conversationData.id}-${index}`) ||
              `${conversationData.id}-${messageItem.sequence ?? messageItem.created_at ?? Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: isUser ? 'user' : 'agent',
            data: displayText,
            model: messageItem.metadata?.model || 'stream-event', // Mark events for grouping
            error: false,
            metadata: messageItem.metadata, // Preserve metadata for event detection
            role: messageItem.role, // Preserve role for tool detection
          };
        })
        .filter(Boolean);
    });

  // Remove consecutive duplicate user messages
  const deduplicated = normalized.reduce((acc, current, index) => {
    if (index === 0) {
      acc.push(current);
      return acc;
    }

    const previous = acc[acc.length - 1];

    // Skip if current message is a duplicate of the previous one
    // (both are user messages with the same content)
    const isDuplicate =
      current.sender === 'user' && previous.sender === 'user' && current.data === previous.data;

    if (!isDuplicate) {
      acc.push(current);
    }

    return acc;
  }, []);

  // TODO(PR-239): Remove USE_GROUPED_CONVERSATION_EVENTS and the
  // alternate code path once the grouping behavior is validated and the
  // temporary filtering behavior is no longer needed.
  const USE_GROUPED_CONVERSATION_EVENTS = false;
  if (USE_GROUPED_CONVERSATION_EVENTS) {
    return groupConversationEvents(deduplicated);
  }

  return filterFinalResponseMessages(deduplicated);
}

/**
 * Generate active conversation label
 * @param {string} conversationId - Conversation ID
 * @param {Array} conversationHistory - Conversation history items
 * @returns {string|null} Formatted label or null
 */
export function getActiveConversationLabel(conversationId, conversationHistory) {
  if (!conversationId) return null;

  const matchedHistory = conversationHistory.find((item) => item.id === conversationId);
  if (matchedHistory?.text) {
    return matchedHistory.text;
  }

  const idLabel = String(conversationId);
  return `Conversation ${idLabel.slice(0, 6)}...`;
}

/**
 * Sort and filter conversation history
 * @param {Array} conversations - Raw conversations data
 * @param {string} agentId - Agent ID to filter by
 * @param {string} userId - User ID to filter by (optional)
 * @param {number} limit - Maximum number of items to return
 * @returns {Array} Sorted and filtered conversation history
 */
export function processConversationHistory(conversations, agentId, userId = null, limit = 3) {
  return conversations
    .filter((conversation) => {
      const matchesAgent = conversation?.agent_id === agentId;
      const matchesUser = userId ? conversation?.user_id === userId : true;
      return matchesAgent && matchesUser;
    })
    .sort((a, b) => {
      const aTime = new Date(a?.updated_at ?? a?.created_at ?? 0).getTime();
      const bTime = new Date(b?.updated_at ?? b?.created_at ?? 0).getTime();
      return bTime - aTime;
    })
    .slice(0, limit)
    .map((conversation) => ({
      id: conversation.id,
      text: conversation.title || 'New Chat',
    }));
}
