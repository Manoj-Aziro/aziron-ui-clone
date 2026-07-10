import { VITAL_EVENTS_GROUPS } from '@/constants';

// Helper function to extract reasoning from thinking event content
export function extractReasoning(content) {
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

// Helper function to group important streaming events by user message and event type
// Group events by their association with a user message and event type
export function groupImportantEvents(messages) {
  const result = [];
  let currentUserMessageIndex = -1;
  const eventGroupsByMessage = {}; // Structure: { messageIndex: { eventType: [events] } }

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];

    if (msg.sender === 'user') {
      currentUserMessageIndex = i;
      result.push({ ...msg, originalIndex: i });
      continue;
    }

    const isThinkingEvent =
      msg.sender === 'agent' &&
      msg.model === 'stream-event' &&
      (msg.metadata?.eventType === 'thinking' || msg.metadata?.eventType === 'agent_thinking');

    const isToolExecutionEvent =
      msg.sender === 'agent' &&
      msg.model === 'stream-event' &&
      (msg.metadata?.eventType === 'tool_execution_start' ||
        msg.metadata?.eventType === 'tool_execution_complete');

    let eventType;
    if (isThinkingEvent) {
      eventType = VITAL_EVENTS_GROUPS.REASONING;
    } else if (isToolExecutionEvent) {
      eventType = VITAL_EVENTS_GROUPS.TOOL_CALL;
    } else {
      eventType = VITAL_EVENTS_GROUPS.AGENT_ANSWER;
    }

    if (eventType === VITAL_EVENTS_GROUPS.AGENT_ANSWER) {
      result.push(msg);
      continue;
    }

    if (!eventGroupsByMessage[currentUserMessageIndex]) {
      eventGroupsByMessage[currentUserMessageIndex] = {};
    }
    if (!eventGroupsByMessage[currentUserMessageIndex][eventType]) {
      eventGroupsByMessage[currentUserMessageIndex][eventType] = [];
    }
    eventGroupsByMessage[currentUserMessageIndex][eventType].push(msg);
  }

  const finalResult = [];
  for (let i = 0; i < result.length; i++) {
    const currentMsg = result[i];
    const { originalIndex, ...msgWithoutIndex } = currentMsg;
    const messageIndex = originalIndex;

    finalResult.push(msgWithoutIndex);

    if (currentMsg.sender === 'user' && eventGroupsByMessage[messageIndex]) {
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

      if (eventGroupsByMessage[messageIndex][VITAL_EVENTS_GROUPS.TOOL_CALL]) {
        const toolEvents = eventGroupsByMessage[messageIndex][VITAL_EVENTS_GROUPS.TOOL_CALL];

        const groupedByToolName = [];
        let currentGroup = null;

        toolEvents.forEach((step) => {
          const eventType = step.metadata?.eventType;
          const toolName = step.metadata?.tool_name || 'tool';

          if (eventType === 'tool_execution_start') {
            if (currentGroup && currentGroup.toolName === toolName) {
              currentGroup.steps.push(step);
            } else {
              if (currentGroup) {
                groupedByToolName.push(currentGroup);
              }
              currentGroup = { toolName, steps: [step] };
            }
            return;
          }

          if (eventType === 'tool_execution_complete') {
            if (currentGroup && currentGroup.toolName === toolName) {
              currentGroup.steps.push(step);
            } else {
              if (currentGroup) {
                groupedByToolName.push(currentGroup);
              }
              currentGroup = { toolName, steps: [step] };
            }
            return;
          }

          if (currentGroup) {
            groupedByToolName.push(currentGroup);
            currentGroup = null;
          }
        });

        if (currentGroup) {
          groupedByToolName.push(currentGroup);
        }

        const allToolSteps = [];

        groupedByToolName.forEach((group) => {
          const startEvents = group.steps.filter(
            (s) => s.metadata?.eventType === 'tool_execution_start'
          );
          const completeEvents = group.steps.filter(
            (s) => s.metadata?.eventType === 'tool_execution_complete'
          );

          if (completeEvents.length > 0) {
            const combinedData = [];
            let hasNonJsonContent = false;
            const allContents = [];

            completeEvents.forEach((step) => {
              allContents.push(
                typeof step.data === 'string' ? step.data : JSON.stringify(step.data ?? '')
              );

              try {
                let contentToParse = step.data;
                if (typeof contentToParse === 'string' && contentToParse.includes('```')) {
                  const jsonMatch = contentToParse.match(/```(?:json)?\s*([\s\S]*?)```/);
                  if (jsonMatch && jsonMatch[1]) {
                    contentToParse = jsonMatch[1].trim();
                  }
                }

                const parsed = JSON.parse(contentToParse);
                combinedData.push(parsed);
              } catch {
                hasNonJsonContent = true;
              }
            });

            let content;
            if (hasNonJsonContent) {
              content = allContents.join('\n\n---\n\n');
            } else {
              const formattedJson = JSON.stringify(
                combinedData.length === 1 ? combinedData[0] : combinedData,
                null,
                2
              );
              content = `\`\`\`json\n${formattedJson}\n\`\`\``;
            }

            allToolSteps.push({
              id: completeEvents[0].id,
              title: `${group.toolName} executed`,
              content,
              eventType: 'tool_execution_complete',
              timestamp: completeEvents[0].metadata?.timestamp,
            });
          } else if (startEvents.length > 0) {
            allToolSteps.push({
              id: startEvents[0].id,
              title: group.toolName,
              content: undefined,
              eventType: 'tool_execution_start',
              timestamp: startEvents[0].metadata?.timestamp,
            });
          }
        });

        if (allToolSteps.length > 0) {
          finalResult.push({
            type: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group`,
            eventType: VITAL_EVENTS_GROUPS.TOOL_CALL,
            id: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group-${messageIndex}`,
            eventGroupSteps: allToolSteps,
          });
        }
      }
    }
  }

  return finalResult;
}
