export const DEPARTMENTS = [
  'Engineering',
  'Marketing',
  'Finance',
  'HR',
  'Operations',
  'Sales',
  'Legal',
  'Product',
];

export const EMPLOYEES = [
  {
    id: 1,
    name: 'Alice Monroe',
    dept: 'Engineering',
    status: 'approved',
    submitted: '2026-05-01',
    deadline: '2026-05-15',
    email: 'alice@meridian.com',
    cycle: 1,
    plan: 'Family',
    cost: 820,
  },
  {
    id: 2,
    name: 'Brian Kwon',
    dept: 'Marketing',
    status: 'pending',
    submitted: null,
    deadline: '2026-05-15',
    email: 'brian@meridian.com',
    cycle: 1,
    plan: 'Individual',
    cost: 0,
  },
  {
    id: 3,
    name: 'Carla Ruiz',
    dept: 'Finance',
    status: 'under_clarification',
    submitted: '2026-05-03',
    deadline: '2026-05-15',
    email: 'carla@meridian.com',
    cycle: 1,
    plan: 'Couple',
    cost: 610,
  },
  {
    id: 4,
    name: 'David Chen',
    dept: 'HR',
    status: 'submitted',
    submitted: '2026-05-07',
    deadline: '2026-05-15',
    email: 'david@meridian.com',
    cycle: 1,
    plan: 'Individual',
    cost: 340,
  },
  {
    id: 5,
    name: 'Eva Larsson',
    dept: 'Operations',
    status: 'approved',
    submitted: '2026-04-29',
    deadline: '2026-05-15',
    email: 'eva@meridian.com',
    cycle: 1,
    plan: 'Family',
    cost: 820,
  },
  {
    id: 6,
    name: 'Frank Osei',
    dept: 'Sales',
    status: 'draft',
    submitted: null,
    deadline: '2026-05-15',
    email: 'frank@meridian.com',
    cycle: 1,
    plan: '—',
    cost: 0,
  },
  {
    id: 7,
    name: 'Grace Tanner',
    dept: 'Legal',
    status: 'expired',
    submitted: null,
    deadline: '2026-04-30',
    email: 'grace@meridian.com',
    cycle: 2,
    plan: '—',
    cost: 0,
  },
  {
    id: 8,
    name: 'Henry Park',
    dept: 'Product',
    status: 'approved',
    submitted: '2026-04-28',
    deadline: '2026-05-15',
    email: 'henry@meridian.com',
    cycle: 1,
    plan: 'Couple',
    cost: 610,
  },
  {
    id: 9,
    name: 'Iris Nakamura',
    dept: 'Engineering',
    status: 'submitted',
    submitted: '2026-05-10',
    deadline: '2026-05-15',
    email: 'iris@meridian.com',
    cycle: 1,
    plan: 'Individual',
    cost: 340,
  },
  {
    id: 10,
    name: 'James Okafor',
    dept: 'Marketing',
    status: 'not_accessed',
    submitted: null,
    deadline: '2026-05-15',
    email: 'james@meridian.com',
    cycle: 1,
    plan: '—',
    cost: 0,
  },
  {
    id: 11,
    name: 'Kira Patel',
    dept: 'Finance',
    status: 'approved',
    submitted: '2026-05-02',
    deadline: '2026-05-15',
    email: 'kira@meridian.com',
    cycle: 1,
    plan: 'Family',
    cost: 820,
  },
  {
    id: 12,
    name: 'Leo Fernandez',
    dept: 'HR',
    status: 'closed',
    submitted: '2026-04-20',
    deadline: '2026-05-01',
    email: 'leo@meridian.com',
    cycle: 2,
    plan: 'Individual',
    cost: 340,
  },
  {
    id: 13,
    name: 'Maya Johansson',
    dept: 'Operations',
    status: 'pending',
    submitted: null,
    deadline: '2026-05-15',
    email: 'maya@meridian.com',
    cycle: 1,
    plan: '—',
    cost: 0,
  },
  {
    id: 14,
    name: 'Nathan Torres',
    dept: 'Sales',
    status: 'under_clarification',
    submitted: '2026-05-05',
    deadline: '2026-05-15',
    email: 'nathan@meridian.com',
    cycle: 1,
    plan: 'Couple',
    cost: 610,
  },
  {
    id: 15,
    name: 'Olivia Nguyen',
    dept: 'Legal',
    status: 'submitted',
    submitted: '2026-05-09',
    deadline: '2026-05-15',
    email: 'olivia@meridian.com',
    cycle: 1,
    plan: 'Individual',
    cost: 340,
  },
  {
    id: 16,
    name: 'Peter Walsh',
    dept: 'Product',
    status: 'not_accessed',
    submitted: null,
    deadline: '2026-05-15',
    email: 'peter@meridian.com',
    cycle: 1,
    plan: '—',
    cost: 0,
  },
  {
    id: 17,
    name: 'Quinn Adeyemi',
    dept: 'Engineering',
    status: 'approved',
    submitted: '2026-04-27',
    deadline: '2026-05-15',
    email: 'quinn@meridian.com',
    cycle: 1,
    plan: 'Family',
    cost: 820,
  },
  {
    id: 18,
    name: 'Rosa Kim',
    dept: 'Marketing',
    status: 'draft',
    submitted: null,
    deadline: '2026-05-15',
    email: 'rosa@meridian.com',
    cycle: 1,
    plan: '—',
    cost: 0,
  },
  {
    id: 19,
    name: 'Sam Eriksson',
    dept: 'Finance',
    status: 'expired',
    submitted: null,
    deadline: '2026-04-30',
    email: 'sam@meridian.com',
    cycle: 2,
    plan: '—',
    cost: 0,
  },
  {
    id: 20,
    name: 'Tara Mitchell',
    dept: 'HR',
    status: 'closed',
    submitted: '2026-04-18',
    deadline: '2026-05-01',
    email: 'tara@meridian.com',
    cycle: 2,
    plan: 'Couple',
    cost: 610,
  },
];

export const DEPT_COST = [
  { dept: 'Engineering', short: 'Eng', employees: 52, enrolled: 41, cost: 320000, prev: 298000 },
  { dept: 'Marketing', short: 'Mktg', employees: 28, enrolled: 19, cost: 148000, prev: 162000 },
  { dept: 'Finance', short: 'Fin', employees: 35, enrolled: 29, cost: 226000, prev: 214000 },
  { dept: 'HR', short: 'HR', employees: 18, enrolled: 14, cost: 109000, prev: 104000 },
  { dept: 'Operations', short: 'Ops', employees: 44, enrolled: 33, cost: 257000, prev: 241000 },
  { dept: 'Sales', short: 'Sales', employees: 31, enrolled: 22, cost: 171000, prev: 179000 },
  { dept: 'Legal', short: 'Legal', employees: 14, enrolled: 10, cost: 78000, prev: 74000 },
  { dept: 'Product', short: 'Prod', employees: 26, enrolled: 21, cost: 163000, prev: 156000 },
];

export const CYCLE_TREND = [
  { label: 'Feb C1', cost: 1120, submissions: 98 },
  { label: 'Feb C2', cost: 1145, submissions: 112 },
  { label: 'Mar C1', cost: 1180, submissions: 119 },
  { label: 'Mar C2', cost: 1156, submissions: 107 },
  { label: 'Apr C1', cost: 1210, submissions: 124 },
  { label: 'Apr C2', cost: 1228, submissions: 131 },
  { label: 'May C1', cost: 1241, submissions: 127 },
];

export const STATUS_META = {
  approved: {
    label: 'Approved',
    color: '#059669',
    bg: '#ecfdf5',
    border: '#6ee7b7',
    dot: '#10b981',
  },
  submitted: {
    label: 'Submitted',
    color: '#2563eb',
    bg: '#eff6ff',
    border: '#93c5fd',
    dot: '#3b82f6',
  },
  under_clarification: {
    label: 'Under Clarification',
    color: '#d97706',
    bg: '#fffbeb',
    border: '#fcd34d',
    dot: '#f59e0b',
  },
  pending: { label: 'Pending', color: '#ea580c', bg: '#fff7ed', border: '#fdba74', dot: '#f97316' },
  closed: { label: 'Closed', color: '#64748b', bg: '#f8fafc', border: '#cbd5e1', dot: '#94a3b8' },
  draft: { label: 'Draft', color: '#7c3aed', bg: '#f5f3ff', border: '#c4b5fd', dot: '#8b5cf6' },
  not_accessed: {
    label: 'Not Accessed',
    color: '#b45309',
    bg: '#fefce8',
    border: '#fde68a',
    dot: '#eab308',
  },
  expired: { label: 'Expired', color: '#dc2626', bg: '#fef2f2', border: '#fca5a5', dot: '#ef4444' },
  rejected: {
    label: 'Rejected',
    color: '#dc2626',
    bg: '#fef2f2',
    border: '#fca5a5',
    dot: '#ef4444',
  },
};

export const AVATAR_COLORS = [
  ['#3b82f6', '#1d4ed8'],
  ['#8b5cf6', '#6d28d9'],
  ['#ec4899', '#be185d'],
  ['#f59e0b', '#b45309'],
  ['#10b981', '#047857'],
  ['#06b6d4', '#0e7490'],
  ['#f97316', '#c2410c'],
  ['#6366f1', '#4338ca'],
  ['#84cc16', '#4d7c0f'],
  ['#14b8a6', '#0f766e'],
];

export const ROLE_CFG = {
  Admin: { bg: '#2563eb', text: '#ffffff' },
  Member: { bg: '#334155', text: '#ffffff' },
  'Super Admin': { bg: '#7c3aed', text: '#ffffff' },
};

export const STATUS_CFG = {
  Active: { dot: '#16a34a', text: '#16a34a', bg: '#dcfce7', label: 'Active' },
  Inactive: { dot: '#94a3b8', text: '#64748b', bg: '#f1f5f9', label: 'Inactive' },
  Pending: { dot: '#f59e0b', text: '#d97706', bg: '#fef9c3', label: 'Pending' },
};

export const ALL_GROUPS = [
  { id: 1, name: 'Finance Team', members: 12, desc: 'Financial operations and reporting' },
  { id: 2, name: 'AI Dev Team', members: 8, desc: 'AI product development team' },
  { id: 3, name: 'Support Team', members: 15, desc: 'Customer support and success' },
];

export const ALL_PERMISSIONS = [
  { key: 'view_users', label: 'View Users', group: 'Users' },
  { key: 'manage_users', label: 'Manage Users', group: 'Users' },
  { key: 'invite_users', label: 'Invite Users', group: 'Users' },
  { key: 'view_flows', label: 'View Flows', group: 'Flows' },
  { key: 'manage_flows', label: 'Manage Flows', group: 'Flows' },
  { key: 'view_agents', label: 'View Agents', group: 'Agents' },
  { key: 'manage_agents', label: 'Manage Agents', group: 'Agents' },
  { key: 'view_reports', label: 'View Reports', group: 'Reports' },
  { key: 'export_data', label: 'Export Data', group: 'Reports' },
  { key: 'manage_settings', label: 'Manage Settings', group: 'Settings' },
];

export const ACTIVITY_LOG = [
  { id: 1, date: '23 Feb 2025 12:00 PM', activity: 'Logged in', by: '—' },
  { id: 2, date: '23 Feb 2025 11:45 AM', activity: 'Updated profile', by: 'Jane Cooper' },
  { id: 3, date: '22 Feb 2025 03:00 PM', activity: 'Created flow', by: 'Jane Cooper' },
  { id: 4, date: '21 Feb 2025 10:30 AM', activity: 'Invited team member', by: 'Jane Cooper' },
  { id: 5, date: '20 Feb 2025 02:15 PM', activity: 'Changed role to Admin', by: 'Kristin Watson' },
  { id: 6, date: '19 Feb 2025 09:00 AM', activity: 'Logged in', by: '—' },
  { id: 7, date: '18 Feb 2025 04:00 PM', activity: 'Exported report', by: 'Jane Cooper' },
];

export const PER_PAGE = 8;
export const totalInvited = EMPLOYEES.length;
export const activeEnroll = EMPLOYEES.filter((e) => e.status === 'approved').length;
export const pendingEnroll = EMPLOYEES.filter((e) =>
  ['pending', 'submitted'].includes(e.status)
).length;
export const drafts = EMPLOYEES.filter((e) => e.status === 'draft').length;
export const completed = EMPLOYEES.filter((e) => ['approved', 'closed'].includes(e.status)).length;
export const dropOffs = EMPLOYEES.filter((e) =>
  ['expired', 'not_accessed'].includes(e.status)
).length;

export const filtered = (search = '', statusFilter = '', deptFilter = '') =>
  EMPLOYEES.filter((e) => {
    const q = search.toLowerCase();
    const matchQ =
      !q ||
      e.name.toLowerCase().includes(q) ||
      e.dept.toLowerCase().includes(q) ||
      e.email.toLowerCase().includes(q);
    const matchS = statusFilter === 'all' || e.status === statusFilter;
    const matchD = deptFilter === 'all' || e.dept === deptFilter;
    return matchQ && matchS && matchD;
  });

export const totalPages = Math.ceil(filtered()?.length / PER_PAGE);
export const paginated = (page) => filtered()?.slice((page - 1) * PER_PAGE, page * PER_PAGE);
export const underReview = EMPLOYEES.filter((e) => e.status === 'submitted').length;
export const clarification = EMPLOYEES.filter((e) => e.status === 'under_clarification').length;
export const approved = EMPLOYEES.filter((e) => e.status === 'approved').length;
export const closed = EMPLOYEES.filter((e) => e.status === 'closed').length;
export const rejected = 7; // mock
