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

        // Group consecutive events by tool_name and combine their content into one step per group
        const groupedByToolName = [];
        let currentGroup = null;
        toolEvents.forEach((step) => {
          const toolName = step.metadata?.tool_name || 'tool';
          if (currentGroup && currentGroup.toolName === toolName) {
            currentGroup.steps.push(step);
          } else {
            if (currentGroup) groupedByToolName.push(currentGroup);
            currentGroup = { toolName, steps: [step] };
          }
        });
        if (currentGroup) groupedByToolName.push(currentGroup);

        const allToolSteps = groupedByToolName.map((group) => {
          const combinedData = [];
          let hasNonJsonContent = false;
          const rawContents = [];

          group.steps.forEach((step) => {
            try {
              let contentToParse = step.data;
              if (typeof contentToParse === 'string' && contentToParse.includes('```')) {
                const match = contentToParse.match(/```(?:json)?\s*([\s\S]*?)```/);
                if (match) contentToParse = match[1].trim();
              }
              const parsed = JSON.parse(contentToParse);
              combinedData.push(
                Object.prototype.hasOwnProperty.call(parsed, 'result') ? parsed.result : parsed
              );
            } catch {
              hasNonJsonContent = true;
              rawContents.push(step.data);
            }
          });

          let content;
          if (hasNonJsonContent) {
            content = rawContents.join('\n\n---\n\n');
          } else {
            const formattedJson = JSON.stringify(
              combinedData.length === 1 ? combinedData[0] : combinedData,
              null,
              2
            );
            content = `\`\`\`json\n${formattedJson}\n\`\`\``;
          }

          return {
            id: group.steps[0].id,
            title: `${group.toolName} executed`,
            content,
            timestamp: group.steps[0].metadata?.timestamp,
          };
        });

        if (allToolSteps.length > 0) {
          finalResult.push({
            type: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group`,
            eventType: VITAL_EVENTS_GROUPS.TOOL_CALL,
            id: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group-${messageIndex}-${toolEvents[0].id}`,
            eventGroupSteps: allToolSteps,
          });
        }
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

          // Strip backend control markers injected by the agent runtime
          const cleanText = text
            .replace(/<FINAL_RESPONSE>STOP_TOOL_CALLS<\/FINAL_RESPONSE>/g, '')
            .trimEnd();

          if (!cleanText) {
            return null;
          }

          // Convert API format {{variable}} to display format /variable for user messages
          const displayText = isUser
            ? cleanText.replace(/\{\{([a-zA-Z0-9_-]+)\}\}/g, '/$1')
            : cleanText;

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

  // Remove internal continuation prompts injected by the backend between agent iterations.
  // These are user-role messages the agent system creates to pass tool results back for the
  // next reasoning step; they are not actual user messages and must not be displayed.
  const withoutInternalMessages = deduplicated.filter(
    (msg) => !(msg.sender === 'user' && msg.metadata?.continuation_request === true)
  );

  return groupConversationEvents(withoutInternalMessages);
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
      // Normalize to string to safely handle API type mismatches (string vs number IDs)
      const matchesAgent = String(conversation?.agent_id) === String(agentId);
      const matchesUser = userId ? String(conversation?.user_id) === String(userId) : true;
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
      agent_id: conversation.agent_id,
      text: conversation.title || 'New Chat',
    }));
}
