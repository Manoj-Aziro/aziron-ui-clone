import {
  AlertTriangle,
  Bell,
  Bot,
  CheckCircle2,
  GitPullRequest,
  ShieldAlert,
  ShieldX,
} from 'lucide-react';
import { FlowTileIcon } from '@/components/icons/flow-tile-icon';

export const NOTIFICATION_ICONS = {
  approval: GitPullRequest,
  security: ShieldAlert,
  agent_event: Bot,
  flow_event: FlowTileIcon,
  custom: Bell,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: ShieldX,
  critical: ShieldAlert,
  info: Bell,
};

export const NOTIFICATION_TYPE_STYLES = {
  approval: {
    accent: '#2563eb',
    dot: '#2563eb',
    badgeBg: '#2563eb',
    avatarBg: '#1d4ed8',
    label: 'APPROVAL',
    iconWrap: 'bg-[#eff6ff] border-[#bfdbfe] dark:bg-[#1e3a8a] dark:border-[#1d4ed8]',
    icon: 'text-[#2563eb] dark:text-[#60a5fa]',
    badge:
      'border-[#bfdbfe] bg-[#eff6ff] text-[#2563eb] dark:border-[#1d4ed8] dark:bg-[#1e3a8a] dark:text-[#60a5fa]',
  },
  critical: {
    accent: '#ef4444',
    dot: '#ef4444',
    badgeBg: '#ef4444',
    avatarBg: '#b91c1c',
    label: 'CRITICAL',
    iconWrap: 'bg-[#fef2f2] border-[#fecaca] dark:bg-[#7f1d1d] dark:border-[#991b1b]',
    icon: 'text-[#ef4444] dark:text-[#fca5a5]',
    badge:
      'border-[#fecaca] bg-[#fef2f2] text-[#ef4444] dark:border-[#991b1b] dark:bg-[#7f1d1d] dark:text-[#fca5a5]',
  },
  warning: {
    accent: '#f97316',
    dot: '#f97316',
    badgeBg: '#f97316',
    avatarBg: '#d97706',
    label: 'WARNING',
    iconWrap: 'bg-[#fff7ed] border-[#fed7aa] dark:bg-[#7c2d12] dark:border-[#9a3412]',
    icon: 'text-[#f97316] dark:text-[#fdba74]',
    badge:
      'border-[#fed7aa] bg-[#fff7ed] text-[#ea580c] dark:border-[#9a3412] dark:bg-[#7c2d12] dark:text-[#fdba74]',
  },
  success: {
    accent: '#22c55e',
    dot: '#22c55e',
    badgeBg: '#22c55e',
    avatarBg: '#16a34a',
    label: 'SUCCESS',
    iconWrap: 'bg-[#f0fdf4] border-[#bbf7d0] dark:bg-[#14532d] dark:border-[#166534]',
    icon: 'text-[#16a34a] dark:text-[#4ade80]',
    badge:
      'border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d] dark:border-[#166534] dark:bg-[#14532d] dark:text-[#4ade80]',
  },
  info: {
    accent: '#64748b',
    dot: '#64748b',
    badgeBg: '#64748b',
    avatarBg: '#475569',
    label: 'INFO',
    iconWrap: 'bg-[#f8fafc] border-[#e2e8f0] dark:bg-[#0f172a] dark:border-[#334155]',
    icon: 'text-[#64748b] dark:text-[#cbd5e1]',
    badge:
      'border-[#e2e8f0] bg-[#f8fafc] text-[#475569] dark:border-[#334155] dark:bg-[#0f172a] dark:text-[#cbd5e1]',
  },
};

export const NOTIFICATION_GROUP_ORDER = ['critical', 'warning', 'approval', 'success', 'info'];

export function getNotificationVisualType(notification = {}) {
  const type = String(notification?.type || '').toLowerCase();
  const category = String(notification?.category || '').toLowerCase();
  const priority = String(notification?.priority || '').toLowerCase();

  if (type === 'approval' || category === 'approval' || category === 'approvals') {
    return 'approval';
  }

  if (priority === 'critical' || type === 'danger' || type === 'agent_event') {
    return 'critical';
  }

  if (type === 'security' || category === 'security' || type === 'warning') {
    return 'warning';
  }

  if (type === 'success') {
    return 'success';
  }

  return 'info';
}

function normalizeNotificationTags(input) {
  if (!input) {
    return [];
  }

  if (Array.isArray(input)) {
    return input.flatMap((entry) => normalizeNotificationTags(entry));
  }

  if (typeof input === 'object') {
    return normalizeNotificationTags(input.tag || input.label || input.name || '');
  }

  return String(input)
    .split(/[|,]/)
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean);
}

export function getNotificationDisplayTag(notification = {}) {
  const explicitTags = [
    notification?.tags,
    notification?.tag,
    notification?.metadata?.tags,
    notification?.metadata?.tag,
    notification?.action_payload?.tags,
    notification?.action_payload?.tag,
    notification?.payload?.tags,
    notification?.payload?.tag,
  ]
    .flatMap((entry) => normalizeNotificationTags(entry))
    .filter(Boolean);

  if (explicitTags.length > 0) {
    return [...new Set(explicitTags)];
  }

  const fallbackTags = [];
  const category = String(notification?.category || '').toLowerCase();
  const type = String(notification?.type || '').toLowerCase();
  const priority = String(notification?.priority || '').toLowerCase();
  const visualType = getNotificationVisualType(notification);
  const visualLabel = (NOTIFICATION_TYPE_STYLES[visualType] || NOTIFICATION_TYPE_STYLES.info).label;

  if (category === 'security') fallbackTags.push('SECURITY');
  if (type === 'agent_event') fallbackTags.push('AGENT');
  if (type === 'flow_event') fallbackTags.push('WORKFLOW');
  if (type === 'custom') fallbackTags.push('CUSTOM');
  if (priority === 'critical') fallbackTags.push('PRIORITY');

  const normalizedFallbackTags = [...new Set(fallbackTags)].filter((tag) => tag !== visualLabel);

  return normalizedFallbackTags;
}

export function getNotificationInitials(notification = {}) {
  const sourceText =
    notification?.source ||
    notification?.actor_name ||
    notification?.sender_name ||
    notification?.title ||
    notification?.category ||
    'Aziron';

  const initials = String(sourceText)
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return initials || 'AZ';
}

export const MOCK_NOTIFICATIONS = [
  {
    id: 1,
    title: 'New Agent Created',
    message: 'Your AI agent "Support Bot" has been successfully deployed',
    created_at: '2024-03-31T10:30:00Z',
    status: 'unread',
    category: 'all',
    priority: 'medium',
    type: 'success',
  },
  {
    id: 2,
    title: 'Approval Required',
    message: 'Review and approve the new "Customer Onboarding" flow',
    created_at: '2024-03-31T09:00:00Z',
    status: 'unread',
    category: 'approvals',
    priority: 'high',
    type: 'approval',
    actions: [
      {
        label: 'Review and Approve',
        action_type: 'approve_flow',
        action_payload: {},
      },
      { label: 'Decline', action_type: 'reject_flow', action_payload: {} },
    ],
  },
  {
    id: 3,
    title: 'Security Alert',
    message: 'Unusual login detected from new location: New York, US',
    created_at: '2024-03-31T08:00:00Z',
    status: 'unread',
    category: 'security',
    priority: 'critical',
    type: 'security',
    actions: [
      { label: 'Check', action_type: 'external_url', action_payload: {} },
      {
        label: 'Snooze Now',
        action_type: 'snooze',
        action_payload: { duration_hours: 4 },
      },
    ],
  },
  {
    id: 4,
    title: 'Invoice Generated',
    message: 'Monthly invoice #INV-2024-03 is ready for download',
    created_at: '2024-03-30T14:00:00Z',
    status: 'read',
    category: 'all',
    priority: 'medium',
    type: 'info',
  },
  {
    id: 5,
    title: 'System Update',
    message: 'Platform maintenance completed successfully',
    created_at: '2024-03-29T22:00:00Z',
    status: 'read',
    category: 'all',
    priority: 'medium',
    type: 'success',
  },
];

export const NOTIFICATION_TABS = [
  { id: 'all', label: 'All' },
  { id: 'approvals', label: 'Approvals' },
  { id: 'security', label: 'Security' },
];
