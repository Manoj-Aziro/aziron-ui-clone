import { Brain, Wrench } from 'lucide-react';

export const VITAL_EVENTS_GROUPS = {
  REASONING: 'REASONING',
  TOOL_CALL: 'TOOL_CALL',
  AGENT_ANSWER: 'AGENT_ANSWER',
};

export const EVENT_CONFIG = {
  REASONING: {
    icon: Brain,
    label: 'Show thinking',
    iconColor: 'text-red-400 dark:text-red-300',
  },
  TOOL_CALL: {
    icon: Wrench,
    label: 'Show tool execution(s)',
    iconColor: 'text-blue-600 dark:text-blue-400',
  },
};
