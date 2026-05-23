import { FileDown, FileSpreadsheet, FileBadge, FileText, Paperclip } from 'lucide-react';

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

export const DOC_ICONS = {
  'Policy Document': FileBadge,
  'Service Agreement': FileText,
  'Enrollment Form': FileText,
  'Claims Guide': FileText,
  Other: Paperclip,
};
