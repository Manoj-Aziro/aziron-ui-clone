import { VITAL_EVENTS_GROUPS } from '../../constants';

export function showLeftPanel(isRpan, isMob) {
  if (isMob) {
    if (isRpan) {
      return false;
    } else {
      return true;
    }
  } else {
    return true;
  }
}

export function extractReasoning(content) {
  if (!content || typeof content !== 'string') {
    return content;
  }

  try {
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch && jsonMatch[1]) {
      const parsed = JSON.parse(jsonMatch[1].trim());
      if (parsed.reasoning) {
        return parsed.reasoning;
      }
    }

    const objectMatch = content.match(/\{[\s\S]*\}/);
    if (objectMatch) {
      const parsed = JSON.parse(objectMatch[0]);
      if (parsed.reasoning) {
        return parsed.reasoning;
      }
    }
  } catch (error) {
    console.debug('Failed to extract reasoning from content:', error);
  }

  return content;
}

export function groupImportantEvents(messages) {
  const result = [];
  let currentUserMessageIndex = -1;
  const eventGroupsByMessage = {};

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
            return;
          }

          if (eventType === 'tool_execution_complete') {
            if (currentGroup && currentGroup.toolName === toolName) {
              currentGroup.steps.push(step);
            } else {
              if (currentGroup) {
                groupedByToolName.push(currentGroup);
              }
              currentGroup = {
                toolName,
                steps: [step],
              };
            }
          }
        });

        if (currentGroup) {
          groupedByToolName.push(currentGroup);
        }

        groupedByToolName.forEach((group, groupIndex) => {
          const combinedData = [];
          let hasNonJsonContent = false;
          const rawContents = [];

          group.steps.forEach((step) => {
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

          finalResult.push({
            type: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group`,
            eventType: VITAL_EVENTS_GROUPS.TOOL_CALL,
            id: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group-${messageIndex}-${groupIndex}`,
            eventGroupSteps: [
              {
                id: group.steps[0].id,
                title: `${group.toolName} executed`,
                content,
                timestamp: group.steps[0].metadata?.timestamp,
              },
            ],
          });
        });
      }
    }
  }

  return finalResult;
}

const APPROVAL_CARD_SCROLL_OFFSET_PX = 70;

export const scrollContainerToChild = ({
  container,
  child,
  behavior = 'smooth',
  offset = APPROVAL_CARD_SCROLL_OFFSET_PX,
}) => {
  if (!container || !child) {
    return false;
  }

  const containerRect = container.getBoundingClientRect();
  const childRect = child.getBoundingClientRect();
  const nextScrollTop = container.scrollTop + (childRect.top - containerRect.top) - offset;

  container.scrollTo({
    top: Math.max(0, nextScrollTop),
    behavior,
  });

  return true;
};
