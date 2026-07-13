import {
  IconAdjustmentsAlt,
  IconArrowUpCircle,
  IconBook2,
  IconBrain,
  IconClipboardCheck,
  IconDatabase,
  IconDatabaseImport,
  IconDatabasePlus,
  IconDownload,
  IconFileCode,
  IconHistory,
  IconHourglass,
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
    type: 'human_approval',
    label: 'Human Approval',
    icon: IconHourglass,
    category: 'Flow',
    description: 'Pause execution and branch on approve or reject decisions.',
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
  {
    type: 'ml_notebook_run',
    label: 'Run Notebook',
    icon: IconFileCode,
    category: 'Machine Learning',
    description: 'Execute a marimo notebook headlessly with parameters and collect outputs.',
  },
  {
    type: 'ml_register_model',
    label: 'Register Model',
    icon: IconDatabasePlus,
    category: 'Machine Learning',
    description: 'Register a trained model artifact in the ML Registry at dev stage.',
  },
  {
    type: 'ml_promote_model',
    label: 'Promote Model',
    icon: IconArrowUpCircle,
    category: 'Machine Learning',
    description: 'Promote a model dev → staging → production. Requires upstream human_approval.',
  },
  {
    type: 'ml_load_registered_model',
    label: 'Load Registered Model',
    icon: IconDatabaseImport,
    category: 'Machine Learning',
    description: 'Load a registered model into the ds-service session for ds_infer.',
  },
  {
    type: 'ml_list_models',
    label: 'List Models',
    icon: IconDatabase,
    category: 'Machine Learning',
    description: 'Query the ML Registry and return all models, optionally filtered by stage.',
  },
  // Pulse multi-mode flow roles — each runs a FusionX role-mode as a warm-pool fix stage on the
  // shared flow branch, passing findings forward through the flow memory. `pulseMode` is the
  // FusionX mode slug the backend dispatches; the config panel edits {prompt_template, guards}.
  {
    type: 'pulse_architect',
    label: 'Architect',
    icon: IconBrain,
    isStarter: true,
    category: 'Pulse Flow',
    pulseMode: 'architect',
    description:
      'Investigate and produce a fix plan. Read-only on source; writes its plan to flow memory.',
  },
  {
    type: 'pulse_coder',
    label: 'Coder',
    icon: IconFileCode,
    category: 'Pulse Flow',
    pulseMode: 'coder',
    description: 'Implement the plan from flow memory. Edits source, builds, runs tests.',
  },
  {
    type: 'pulse_qa',
    label: 'QA',
    icon: IconClipboardCheck,
    category: 'Pulse Flow',
    pulseMode: 'qa',
    description: 'Build and run tests; report PASS/FAIL. A FAIL can loop back to Coder.',
  },
  {
    type: 'pulse_reviewer',
    label: 'Reviewer',
    icon: IconBook2,
    isTerminal: true,
    category: 'Pulse Flow',
    pulseMode: 'reviewer',
    description: 'Review the diff vs the plan and QA results; approve or request changes.',
  },
  {
    type: 'pulse_rca',
    label: 'RCA',
    icon: IconMessageDots,
    isStarter: true,
    category: 'Pulse Flow',
    pulseMode: 'rca',
    description: 'Diagnose the root cause of an issue or incident. Read-only on source.',
  },
];

// Pulse role node types (the multi-mode flow roles), and a quick type→mode lookup.
export const PULSE_ROLE_NODE_TYPES = NODE_LIBRARY.filter((d) => d.pulseMode).map((d) => d.type);
export const PULSE_NODE_TYPE_TO_MODE = NODE_LIBRARY.reduce((acc, def) => {
  if (def.pulseMode) acc[def.type] = def.pulseMode;
  return acc;
}, {});

export const NODE_LIBRARY_MAP = NODE_LIBRARY.reduce((acc, def) => {
  acc[def.type] = { isStarter: false, isTerminal: false, ...def };
  return acc;
}, {});
