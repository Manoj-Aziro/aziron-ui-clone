export const FLOW_MIN_ZOOM = 0.42;
export const FLOW_INITIAL_FIT_MIN_ZOOM = 0.68;
export const FLOW_WRAP_START_X = 100;
export const FLOW_WRAP_START_Y = 90;
export const FORMULA_FALLBACK_VALUE = 0;

export const DEFAULT_FLOW = {
  nodes: [],
  edges: [],
  name: 'Untitled Flow',
  description: '',
  version: '1.0.0',
};

export const SOURCE_HANDLE_LABELS = {
  true: 'True',
  false: 'False',
  approved: 'Approve',
  rejected: 'Reject',
};

export const BRANCH_SOURCE_HANDLE_MAP = {
  if_else: {
    right: 'true',
    bottom: 'false',
    valid: new Set(['true', 'false']),
  },
  human_approval: {
    right: 'approved',
    bottom: 'rejected',
    valid: new Set(['approved', 'rejected']),
  },
};

export const BRANCH_SOURCE_HANDLES = new Set(['true', 'false', 'approved', 'rejected']);
export const AUTO_SOURCE_HANDLES = new Set([
  'source',
  'source-left',
  'source-top',
  'source-bottom',
]);
export const AUTO_TARGET_HANDLES = new Set([
  'target',
  'target-right',
  'target-top',
  'target-bottom',
]);

export const MIN_HORIZONTAL_NODE_GAP = 420;
export const WRAP_ROW_GAP = 190;
export const WRAP_AFTER_COLUMNS = 6;

// storage
export const LOCAL_STORAGE_KEY = 'jira-issue-analyser-flow';
export const SNAP_GRID = [24, 24];
