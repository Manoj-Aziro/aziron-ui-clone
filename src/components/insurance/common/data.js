import { FileDown, FileSpreadsheet, FileBadge, FileText, Paperclip } from 'lucide-react';

export const EMPLOYEES = [
  {
    id: 1,
    name: 'Alice Monroe',
    dept: 'Engineering',
    location: 'Bangalore',
    status: 'approved',
    submitted: '2026-04-05',
    deadline: '2026-04-15',
    email: 'alice@meridian.com',
    batch: 1,
    plan: 'Family',
    cost: 82000,
  },
  {
    id: 2,
    name: 'Brian Kwon',
    dept: 'Marketing',
    location: 'Chennai',
    status: 'closed',
    submitted: null,
    deadline: '2026-04-15',
    email: 'brian@meridian.com',
    batch: 1,
    plan: '—',
    cost: 0,
  },
  {
    id: 3,
    name: 'Carla Ruiz',
    dept: 'Finance',
    location: 'Hyderabad',
    status: 'approved',
    submitted: '2026-04-03',
    deadline: '2026-04-15',
    email: 'carla@meridian.com',
    batch: 1,
    plan: 'Couple',
    cost: 61000,
  },
  {
    id: 4,
    name: 'David Chen',
    dept: 'HR',
    location: 'Noida',
    status: 'approved',
    submitted: '2026-04-07',
    deadline: '2026-04-15',
    email: 'david@meridian.com',
    batch: 1,
    plan: 'Individual',
    cost: 34000,
  },
  {
    id: 5,
    name: 'Eva Larsson',
    dept: 'Operations',
    location: 'Kolkata',
    status: 'approved',
    submitted: '2026-04-02',
    deadline: '2026-04-15',
    email: 'eva@meridian.com',
    batch: 1,
    plan: 'Family',
    cost: 82000,
  },
  {
    id: 6,
    name: 'Frank Osei',
    dept: 'Sales',
    location: 'Bangalore',
    status: 'closed',
    submitted: null,
    deadline: '2026-04-15',
    email: 'frank@meridian.com',
    batch: 1,
    plan: '—',
    cost: 0,
  },
  {
    id: 7,
    name: 'Grace Tanner',
    dept: 'Legal',
    location: 'Chennai',
    status: 'approved',
    submitted: '2026-04-12',
    deadline: '2026-04-15',
    email: 'grace@meridian.com',
    batch: 1,
    plan: 'Individual',
    cost: 34000,
  },
  // ── Batch 2: Apr 16–30 (Completed) ─────────────────────────────────────────
  {
    id: 8,
    name: 'Henry Park',
    dept: 'Product',
    location: 'Hyderabad',
    status: 'approved',
    submitted: '2026-04-18',
    deadline: '2026-04-30',
    email: 'henry@meridian.com',
    batch: 2,
    plan: 'Couple',
    cost: 61000,
  },
  {
    id: 9,
    name: 'Iris Nakamura',
    dept: 'Engineering',
    location: 'Bangalore',
    status: 'approved',
    submitted: '2026-04-22',
    deadline: '2026-04-30',
    email: 'iris@meridian.com',
    batch: 2,
    plan: 'Individual',
    cost: 34000,
  },
  {
    id: 10,
    name: 'James Okafor',
    dept: 'Marketing',
    location: 'Noida',
    status: 'closed',
    submitted: null,
    deadline: '2026-04-30',
    email: 'james@meridian.com',
    batch: 2,
    plan: '—',
    cost: 0,
  },
  {
    id: 11,
    name: 'Kira Patel',
    dept: 'Finance',
    location: 'Kolkata',
    status: 'approved',
    submitted: '2026-04-20',
    deadline: '2026-04-30',
    email: 'kira@meridian.com',
    batch: 2,
    plan: 'Family',
    cost: 82000,
  },
  {
    id: 12,
    name: 'Leo Fernandez',
    dept: 'HR',
    location: 'Chennai',
    status: 'approved',
    submitted: '2026-04-25',
    deadline: '2026-04-30',
    email: 'leo@meridian.com',
    batch: 2,
    plan: 'Individual',
    cost: 34000,
  },
  {
    id: 13,
    name: 'Maya Johansson',
    dept: 'Operations',
    location: 'Hyderabad',
    status: 'closed',
    submitted: null,
    deadline: '2026-04-30',
    email: 'maya@meridian.com',
    batch: 2,
    plan: '—',
    cost: 0,
  },
  // ── Batch 3: May 1–15 (Completed) ─────────────────────────────────────────────
  {
    id: 14,
    name: 'Nathan Torres',
    dept: 'Sales',
    location: 'Bangalore',
    status: 'approved',
    submitted: '2026-05-05',
    deadline: '2026-05-15',
    email: 'nathan@meridian.com',
    batch: 3,
    plan: 'Couple',
    cost: 61000,
  },
  {
    id: 15,
    name: 'Olivia Nguyen',
    dept: 'Legal',
    location: 'Chennai',
    status: 'approved',
    submitted: '2026-05-09',
    deadline: '2026-05-15',
    email: 'olivia@meridian.com',
    batch: 3,
    plan: 'Individual',
    cost: 34000,
  },
  {
    id: 16,
    name: 'Peter Walsh',
    dept: 'Product',
    location: 'Noida',
    status: 'closed',
    submitted: null,
    deadline: '2026-05-15',
    email: 'peter@meridian.com',
    batch: 3,
    plan: '—',
    cost: 0,
  },
  {
    id: 17,
    name: 'Quinn Adeyemi',
    dept: 'Engineering',
    location: 'Hyderabad',
    status: 'approved',
    submitted: '2026-05-03',
    deadline: '2026-05-15',
    email: 'quinn@meridian.com',
    batch: 3,
    plan: 'Family',
    cost: 82000,
  },
  {
    id: 18,
    name: 'Rosa Kim',
    dept: 'Marketing',
    location: 'Kolkata',
    status: 'closed',
    submitted: null,
    deadline: '2026-05-15',
    email: 'rosa@meridian.com',
    batch: 3,
    plan: '—',
    cost: 0,
  },
  {
    id: 19,
    name: 'Sam Eriksson',
    dept: 'Finance',
    location: 'Bangalore',
    status: 'closed',
    submitted: null,
    deadline: '2026-05-15',
    email: 'sam@meridian.com',
    batch: 3,
    plan: '—',
    cost: 0,
  },
  {
    id: 20,
    name: 'Tara Mitchell',
    dept: 'HR',
    location: 'Chennai',
    status: 'approved',
    submitted: '2026-05-07',
    deadline: '2026-05-15',
    email: 'tara@meridian.com',
    batch: 3,
    plan: 'Couple',
    cost: 61000,
  },
  // ── Batch 4: May 16–31 (Active — current period) ───────────────────────────────
  {
    id: 21,
    name: 'Uma Reddy',
    dept: 'Engineering',
    location: 'Bangalore',
    status: 'submitted',
    submitted: '2026-05-17',
    deadline: '2026-05-31',
    email: 'uma@meridian.com',
    batch: 4,
    plan: 'Couple',
    cost: 61000,
  },
  {
    id: 22,
    name: 'Victor Hahn',
    dept: 'Marketing',
    location: 'Chennai',
    status: 'pending',
    submitted: null,
    deadline: '2026-05-31',
    email: 'victor@meridian.com',
    batch: 4,
    plan: '—',
    cost: 0,
  },
  {
    id: 23,
    name: 'Willa Cho',
    dept: 'Finance',
    location: 'Hyderabad',
    status: 'approved',
    submitted: '2026-05-16',
    deadline: '2026-05-31',
    email: 'willa@meridian.com',
    batch: 4,
    plan: 'Individual',
    cost: 34000,
  },
  {
    id: 24,
    name: 'Xavier Brooks',
    dept: 'Product',
    location: 'Noida',
    status: 'not_accessed',
    submitted: null,
    deadline: '2026-05-31',
    email: 'xavier@meridian.com',
    batch: 4,
    plan: '—',
    cost: 0,
  },
  {
    id: 25,
    name: 'Yara Singh',
    dept: 'Sales',
    location: 'Kolkata',
    status: 'draft',
    submitted: null,
    deadline: '2026-05-31',
    email: 'yara@meridian.com',
    batch: 4,
    plan: '—',
    cost: 0,
  },
  {
    id: 26,
    name: 'Zack Miller',
    dept: 'Operations',
    location: 'Bangalore',
    status: 'under_clarification',
    submitted: '2026-05-18',
    deadline: '2026-05-31',
    email: 'zack@meridian.com',
    batch: 4,
    plan: 'Family',
    cost: 82000,
  },
  {
    id: 27,
    name: 'Amy Foster',
    dept: 'Legal',
    location: 'Chennai',
    status: 'approved',
    submitted: '2026-05-17',
    deadline: '2026-05-31',
    email: 'amy@meridian.com',
    batch: 4,
    plan: 'Couple',
    cost: 61000,
  },
  // Additional dummy employees for richer data
  {
    id: 28,
    name: 'Ben Carter',
    dept: 'Engineering',
    location: 'Bangalore',
    status: 'approved',
    submitted: '2026-05-18',
    deadline: '2026-05-31',
    email: 'ben@meridian.com',
    batch: 4,
    plan: 'Family',
    cost: 82000,
  },
  {
    id: 29,
    name: 'Chloe Martinez',
    dept: 'Design',
    location: 'Chennai',
    status: 'approved',
    submitted: '2026-05-19',
    deadline: '2026-05-31',
    email: 'chloe@meridian.com',
    batch: 4,
    plan: 'Individual',
    cost: 34000,
  },
  {
    id: 30,
    name: 'Daniel Kim',
    dept: 'Marketing',
    location: 'Hyderabad',
    status: 'pending',
    submitted: null,
    deadline: '2026-05-31',
    email: 'daniel@meridian.com',
    batch: 4,
    plan: 'Couple',
    cost: 0,
  },
  {
    id: 31,
    name: 'Emma Wilson',
    dept: 'Finance',
    location: 'Noida',
    status: 'approved',
    submitted: '2026-05-20',
    deadline: '2026-05-31',
    email: 'emma@meridian.com',
    batch: 4,
    plan: 'Family',
    cost: 82000,
  },
  {
    id: 32,
    name: 'Felix Brown',
    dept: 'Operations',
    location: 'Kolkata',
    status: 'draft',
    submitted: null,
    deadline: '2026-05-31',
    email: 'felix@meridian.com',
    batch: 4,
    plan: 'Individual',
    cost: 0,
  },
  {
    id: 33,
    name: 'Gina Lopez',
    dept: 'Legal',
    location: 'Bangalore',
    status: 'approved',
    submitted: '2026-05-21',
    deadline: '2026-05-31',
    email: 'gina@meridian.com',
    batch: 4,
    plan: 'Family',
    cost: 82000,
  },
  {
    id: 34,
    name: 'Harry Smith',
    dept: 'Product',
    location: 'Chennai',
    status: 'not_accessed',
    submitted: null,
    deadline: '2026-05-31',
    email: 'harry@meridian.com',
    batch: 4,
    plan: 'Individual',
    cost: 0,
  },
  {
    id: 35,
    name: 'Isabella Garcia',
    dept: 'Sales',
    location: 'Hyderabad',
    status: 'approved',
    submitted: '2026-05-22',
    deadline: '2026-05-31',
    email: 'isabella@meridian.com',
    batch: 4,
    plan: 'Couple',
    cost: 61000,
  },
  {
    id: 36,
    name: 'Jack Taylor',
    dept: 'Engineering',
    location: 'Noida',
    status: 'closed',
    submitted: null,
    deadline: '2026-05-31',
    email: 'jack@meridian.com',
    batch: 4,
    plan: '—',
    cost: 0,
  },
  {
    id: 37,
    name: 'Karen White',
    dept: 'HR',
    location: 'Kolkata',
    status: 'approved',
    submitted: '2026-05-23',
    deadline: '2026-05-31',
    email: 'karen@meridian.com',
    batch: 4,
    plan: 'Family',
    cost: 82000,
  },
  {
    id: 38,
    name: 'Liam Anderson',
    dept: 'Design',
    location: 'Bangalore',
    status: 'pending',
    submitted: null,
    deadline: '2026-05-31',
    email: 'liam@meridian.com',
    batch: 4,
    plan: 'Individual',
    cost: 0,
  },
  {
    id: 39,
    name: 'Mia Thomas',
    dept: 'Finance',
    location: 'Chennai',
    status: 'approved',
    submitted: '2026-05-24',
    deadline: '2026-05-31',
    email: 'mia@meridian.com',
    batch: 4,
    plan: 'Family',
    cost: 82000,
  },
  {
    id: 40,
    name: 'Noah Jackson',
    dept: 'Marketing',
    location: 'Hyderabad',
    status: 'approved',
    submitted: '2026-05-25',
    deadline: '2026-05-31',
    email: 'noah@meridian.com',
    batch: 4,
    plan: 'Couple',
    cost: 61000,
  },
];

export const BATCH_TREND = [
  { label: 'Feb B1', cost: 2480, submissions: 98 },
  { label: 'Feb B2', cost: 2310, submissions: 112 },
  { label: 'Mar B1', cost: 2650, submissions: 119 },
  { label: 'Mar B2', cost: 2540, submissions: 107 },
  { label: 'Apr B1', cost: 2930, submissions: 124 },
  { label: 'Apr B2', cost: 2110, submissions: 131 },
  { label: 'May B1', cost: 2380, submissions: 127 },
  { label: 'May B2', cost: 2150, submissions: 118 },
];

export const BATCH_CONFIGS = [
  {
    id: 1,
    label: 'Batch 1',
    dateRange: 'Apr 1 – 15, 2026',
    startDate: '2026-04-01',
    endDate: '2026-04-15',
    status: 'completed',
    totalPremium: 293000,
  },
  {
    id: 2,
    label: 'Batch 2',
    dateRange: 'Apr 16 – 30, 2026',
    startDate: '2026-04-16',
    endDate: '2026-04-30',
    status: 'completed',
    totalPremium: 211000,
  },
  {
    id: 3,
    label: 'Batch 3',
    dateRange: 'May 1 – 15, 2026',
    startDate: '2026-05-01',
    endDate: '2026-05-15',
    status: 'completed',
    totalPremium: 238000,
  },
  {
    id: 4,
    label: 'Batch 4',
    dateRange: 'May 16 – 31, 2026',
    startDate: '2026-05-16',
    endDate: '2026-05-31',
    status: 'active',
    totalPremium: 215000,
  },
];

export const OVERVIEW_STATUS_META = {
  pending: {
    label: 'Pending',
    badge: 'border-warning-ring bg-warning/10 text-warning',
    dot: 'bg-warning',
  },
  completed: {
    label: 'Enrolled',
    badge: 'border-success-ring bg-success/10 text-success',
    dot: 'bg-success',
  },
  missed: {
    label: 'Did not enroll',
    badge: 'border-destructive/30 bg-destructive/10 text-destructive',
    dot: 'bg-destructive',
  },
};

export const EMPLOYEE_DEPENDENTS = {
  // Individual Plan: No dependents (self only)
  // Couple Plan: Spouse only
  // Family Plan: Spouse + Children + optional Parents

  // Batch 1 (Apr 1–15)
  1: { spouse: 1, father: 0, mother: 1, children: 2, self: 1 }, // Alice — Family (spouse+2kids+1parent)
  2: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Brian — closed
  3: { spouse: 1, father: 0, mother: 0, children: 0, self: 1 }, // Carla — Couple
  4: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // David — Individual
  5: { spouse: 1, father: 1, mother: 1, children: 1, self: 1 }, // Eva — Family (spouse+1kid+2parents)
  6: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Frank — closed
  7: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Grace — Individual

  // Batch 2 (Apr 16–30)
  8: { spouse: 1, father: 0, mother: 0, children: 0, self: 1 }, // Henry — Couple
  9: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Iris — Individual
  10: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // James — closed
  11: { spouse: 1, father: 1, mother: 0, children: 2, self: 1 }, // Kira — Family (spouse+2kids+1parent)
  12: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Leo — Individual
  13: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Maya — closed

  // Batch 3 (May 1–15)
  14: { spouse: 1, father: 0, mother: 0, children: 0, self: 1 }, // Nathan — Couple
  15: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Olivia — Individual
  16: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Peter — not_accessed
  17: { spouse: 1, father: 1, mother: 1, children: 1, self: 1 }, // Quinn — Family (spouse+1kid+2parents)
  18: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Rosa — draft
  19: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Sam — pending
  20: { spouse: 1, father: 0, mother: 0, children: 0, self: 1 }, // Tara — Couple

  // Batch 4 (May 16–31)
  21: { spouse: 1, father: 0, mother: 0, children: 0, self: 1 }, // Uma — Couple
  22: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Victor — pending
  23: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Willa — Individual
  24: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Xavier — not_accessed
  25: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Yara — draft
  26: { spouse: 1, father: 1, mother: 0, children: 1, self: 1 }, // Zack — Family (spouse+1kid+1parent)
  27: { spouse: 1, father: 0, mother: 0, children: 0, self: 1 }, // Amy — Couple

  // Batch 4 additional employees
  28: { spouse: 1, father: 1, mother: 1, children: 2, self: 1 }, // Ben — Family (spouse+2kids+2parents)
  29: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Chloe — Individual
  30: { spouse: 1, father: 0, mother: 0, children: 0, self: 1 }, // Daniel — Couple
  31: { spouse: 1, father: 0, mother: 1, children: 1, self: 1 }, // Emma — Family (spouse+1kid+1parent)
  32: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Felix — Individual
  33: { spouse: 1, father: 1, mother: 0, children: 2, self: 1 }, // Gina — Family (spouse+2kids+1parent)
  34: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Harry — Individual
  35: { spouse: 1, father: 0, mother: 0, children: 0, self: 1 }, // Isabella — Couple
  36: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Jack — Individual
  37: { spouse: 1, father: 1, mother: 1, children: 1, self: 1 }, // Karen — Family (spouse+1kid+2parents)
  38: { spouse: 0, father: 0, mother: 0, children: 0, self: 1 }, // Liam — Individual
  39: { spouse: 1, father: 0, mother: 1, children: 2, self: 1 }, // Mia — Family (spouse+2kids+1parent)
  40: { spouse: 1, father: 0, mother: 0, children: 2, self: 1 }, // Noah — Family (spouse+2kids)
};

export const DEP_COLORS = {
  employee: 'var(--chart-chart-2)',
  spouse: 'var(--primary)',
  father: 'var(--warning)',
  mother: 'var(--destructive)',
  children: 'var(--success)',
};

export const LOCATION_SHORT = Object.fromEntries([
  ['Bangalore', 'BLR'],
  ['Chennai', 'MAA'],
  ['Hyderabad', 'HYD'],
  ['Noida', 'NOI'],
  ['Kolkata', 'CCU'],
]);

export const CHART = {
  grid: 'var(--border)',
  tick: 'var(--muted-foreground)',
  primary: 'var(--primary)',
  primaryMuted: 'var(--chart-chart-2)',
  tooltipBorder: 'var(--border)',
};

/** Explicit fills for Recharts SVG — CSS variables often do not apply to Bar fill. */
export const CHART_STATUS_COLORS = {
  completed: '#22c55e',
  pending: '#f59e0b',
  missed: '#ef4444',
};

export const METRIC_VARIANT = {
  primary: { icon: 'text-primary', iconBg: 'bg-primary/10', bar: 'bg-primary' },
  success: { icon: 'text-success', iconBg: 'bg-success/10', bar: 'bg-success' },
  warning: { icon: 'text-warning', iconBg: 'bg-warning/10', bar: 'bg-warning' },
  destructive: {
    icon: 'text-destructive',
    iconBg: 'bg-destructive/10',
    bar: 'bg-destructive',
  },
  info: { icon: 'text-info', iconBg: 'bg-info/10', bar: 'bg-info' },
  muted: {
    icon: 'text-muted-foreground',
    iconBg: 'bg-muted',
    bar: 'bg-muted-foreground',
  },
};

export const AVATAR_STYLES = [
  'bg-primary/15 text-primary',
  'bg-info/15 text-info',
  'bg-success/15 text-success',
  'bg-warning/15 text-warning',
  'bg-chart-chart-4/15 text-chart-chart-4',
  'bg-destructive/15 text-destructive',
  'bg-accent text-accent-foreground',
  'bg-chart-chart-3/15 text-chart-chart-3',
  'bg-chart-chart-2/15 text-chart-chart-2',
  'bg-chart-chart-5/15 text-chart-chart-5',
];

export const STATUS_STACK = {
  completed: { label: 'Enrolled', fill: CHART_STATUS_COLORS.completed },
  pending: { label: 'Pending', fill: CHART_STATUS_COLORS.pending },
  missed: { label: 'Did not enroll', fill: CHART_STATUS_COLORS.missed },
};

export const LOCATION_COST = [
  {
    location: 'Bangalore',
    short: 'BLR',
    employees: 72,
    enrolled: 61,
    cost: 412000,
    prev: 387000,
  },
  {
    location: 'Chennai',
    short: 'MAA',
    employees: 48,
    enrolled: 38,
    cost: 264000,
    prev: 249000,
  },
  {
    location: 'Hyderabad',
    short: 'HYD',
    employees: 55,
    enrolled: 44,
    cost: 298000,
    prev: 311000,
  },
  {
    location: 'Noida',
    short: 'NOI',
    employees: 39,
    enrolled: 29,
    cost: 197000,
    prev: 181000,
  },
  {
    location: 'Kolkata',
    short: 'CCU',
    employees: 34,
    enrolled: 25,
    cost: 151000,
    prev: 143000,
  },
];
export const DEPENDENT_COST_TYPES = [
  { key: 'employee', label: 'Employee (Self)' },
  { key: 'spouse', label: 'Spouse' },
  { key: 'father', label: 'Father' },
  { key: 'mother', label: 'Mother' },
  { key: 'children', label: 'Children' },
];

export const REPORT_DEFS = {
  batch: {
    title: 'Batch report',
    description: 'Enrollment, dependents, status, and premium for the selected batch.',
    icon: FileSpreadsheet,
    includes: [
      'Employee and dependent breakdown',
      'Status summary (pending, enrolled, did not enroll)',
      'Premium by employee',
      'Premium by location',
    ],
  },
  consolidated: {
    title: 'Consolidated report',
    description: 'Enrollment and premium totals across batches in the open enrollment window.',
    icon: FileDown,
    includes: [
      'All batches in enrollment window',
      'Batch comparison and premium trend',
      'Organization-wide enrollment rate',
      'Premium by dependent type',
    ],
  },
};

export const DEFAULT_INSURER = {
  name: 'Star Health and Allied Insurance',
  policyNumber: 'P/161123/01/2026/004821',
  policyType: 'group',
  contactPerson: 'Ramesh Subramaniam',
  contactEmail: 'ramesh.s@starhealth.in',
  contactPhone: '+91 98400 12345',
  effectiveDate: '2026-04-01',
  expiryDate: '2027-03-31',
  maxCoverage: 500000,
  tpaName: 'Family Health Plan (TPA) Ltd.',
  networkHospitals: '8,200+',
};

export const DEFAULT_DOCS = [
  {
    id: 1,
    name: 'Group_Mediclaim_Policy_2026.pdf',
    type: 'Policy Document',
    size: '2.4 MB',
    date: '2026-03-28',
    status: 'verified',
  },
  {
    id: 2,
    name: 'SLA_StarHealth_FY2026.pdf',
    type: 'Service Agreement',
    size: '1.1 MB',
    date: '2026-03-28',
    status: 'verified',
  },
  {
    id: 3,
    name: 'Employee_Enrollment_Form.docx',
    type: 'Enrollment Form',
    size: '340 KB',
    date: '2026-04-01',
    status: 'verified',
  },
  {
    id: 4,
    name: 'Claim_Procedure_Handbook.pdf',
    type: 'Claims Guide',
    size: '5.2 MB',
    date: '2026-04-01',
    status: 'pending',
  },
];

export const DOC_ICONS = {
  'Policy Document': FileBadge,
  'Service Agreement': FileText,
  'Enrollment Form': FileText,
  'Claims Guide': FileText,
  Other: Paperclip,
};

export const DEFAULT_BATCH_CFG = {
  durationDays: 15,
  cycleType: 'bimonthly',
  firstBatchStart: 1,
  autoReminders: true,
  reminderDaysBefore: 3,
  gracePeriodDays: 2,
  notes:
    'Two windows per month: 1–15 and 16–end of month. Enrollments close after the grace period.',
};

export const DEFAULT_FALLBACK_COVERAGE = { sumInsured: 200000 };

export const DEFAULT_SLABS = [
  { id: 1, ageFrom: 18, ageTo: 25, premium: 12000 },
  { id: 2, ageFrom: 26, ageTo: 35, premium: 18000 },
  { id: 3, ageFrom: 36, ageTo: 45, premium: 26000 },
  { id: 4, ageFrom: 46, ageTo: 55, premium: 38000 },
  { id: 5, ageFrom: 56, ageTo: 65, premium: 54000 },
  { id: 6, ageFrom: 66, ageTo: 75, premium: 78000 },
  { id: 7, ageFrom: 76, ageTo: 99, premium: 112000 },
];
