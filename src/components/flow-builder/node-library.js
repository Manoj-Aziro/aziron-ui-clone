import {
  IconAdjustmentsAlt,
  IconBook2,
  IconBrain,
  IconClipboardCheck,
  IconDownload,
  IconHistory,
  IconMessageDots,
  IconPlayerPlay,
  IconUpload,
} from '@tabler/icons-react';

export const NODE_LIBRARY = [
  {
    type: 'input',
    label: 'Input',
    icon: IconDownload,
    isStarter: true,
    isTerminal: false,
    category: 'Flow',
    description: 'Start of the flow. Represents input to the pipeline.',
  },
  {
    type: 'output',
    label: 'Output',
    icon: IconUpload,
    isStarter: false,
    isTerminal: true,
    category: 'Flow',
    description: 'End of the flow. Represents output from the pipeline.',
  },
  {
    type: 'agent',
    label: 'Agent',
    icon: IconBrain,
    category: 'Agents',
    description: 'Custom AI agent node. Drag from palette to add an agent to your flow.',
  },
  {
    type: 'trigger',
    label: 'Trigger API',
    icon: IconPlayerPlay,
    isStarter: true,
    isTerminal: false,
    category: 'Flow',
    description: 'Kick off the automation by invoking the public trigger endpoint.',
  },
  {
    type: 'if_else',
    label: 'If / Else',
    icon: IconAdjustmentsAlt,
    category: 'Flow',
    description: 'Branch execution based on a condition with true and false outputs.',
  },
  {
    type: 'jira-details',
    label: 'Get Jira Issue Details',
    icon: IconAdjustmentsAlt,
    category: 'Collect',
    description: 'Retrieve summary, status, and assignee information from Jira.',
  },
  {
    type: 'reading-text',
    label: 'Reading Text',
    icon: IconBook2,
    category: 'Analyze',
    description: 'Parse uploaded text or descriptions for downstream steps.',
  },
  {
    type: 'jira-comments',
    label: 'Get Jira Comments',
    icon: IconMessageDots,
    category: 'Collect',
    description: 'Fetch the full comment thread for the selected Jira issue.',
  },
  {
    type: 'jira-history',
    label: 'Get Jira History',
    icon: IconHistory,
    category: 'Collect',
    description: 'Load all change log events for the issue.',
  },
  {
    type: 'history-retrieved',
    label: 'History Retrieved',
    icon: IconClipboardCheck,
    category: 'Analyze',
    description: 'Validates that the full history was gathered successfully.',
  },
  {
    type: 'rca-analysis',
    label: 'RCA Analysis',
    icon: IconBrain,
    category: 'Analyze',
    description: 'Run the root cause analysis workflow on the retrieved data.',
  },
  {
    type: 'rca-complete',
    label: 'RCA Complete',
    icon: IconDownload,
    isTerminal: true,
    category: 'Flow',
    description: 'Finalize the pipeline and emit the RCA summary.',
  },
  {
    type: 'rca-output',
    label: 'Output',
    icon: IconUpload,
    category: 'Flow',
    description: 'Exit point for passing values out of flow. Useful for webhooks and subflows.',
  },
];

export const NODE_LIBRARY_MAP = NODE_LIBRARY.reduce((acc, def) => {
  acc[def.type] = { isStarter: false, isTerminal: false, ...def };
  return acc;
}, {});
