import { CheckCheck, AlertTriangle, Bell, X } from 'lucide-react';

export const NOTIFICATION_ICONS = {
  success: CheckCheck,
  warning: AlertTriangle,
  danger: X,
  info: Bell,
};

export const NOTIFICATION_TYPE_STYLES = {
  success: {
    iconWrap: 'bg-success/10 border-border',
    icon: 'text-success',
    badge: 'border-success text-success',
  },
  warning: {
    iconWrap: 'bg-muted border-border',
    icon: 'text-warning',
    badge: 'border-warning text-warning',
  },
  danger: {
    iconWrap: 'bg-destructive/10 border-border',
    icon: 'text-destructive',
    badge: 'border-destructive text-destructive',
  },
  info: {
    iconWrap: 'bg-muted border-border',
    icon: 'text-info',
    badge: 'border-info text-info',
  },
};

export const MOCK_NOTIFICATIONS = [
  {
    id: 1,
    title: 'New Agent Created',
    message: 'Your AI agent "Support Bot" has been successfully deployed',
    created_at: '2024-03-31T10:30:00Z',
    read: false,
    category: 'system',
    priority: 'normal',
    type: 'success',
  },
  {
    id: 2,
    title: 'Approval Required',
    message: 'Review and approve the new "Customer Onboarding" flow',
    created_at: '2024-03-31T09:00:00Z',
    read: false,
    category: 'approvals',
    priority: 'high',
    type: 'warning',
    actions: [
      { label: 'Review and Approve', type: 'success', action_type: 'review', action_payload: {} },
      { label: 'Decline', type: 'danger', action_type: 'decline', action_payload: {} },
    ],
  },
  {
    id: 3,
    title: 'Security Alert',
    message: 'Unusual login detected from new location: New York, US',
    created_at: '2024-03-31T08:00:00Z',
    read: false,
    category: 'security',
    priority: 'critical',
    type: 'danger',
    actions: [
      { label: 'Check', type: 'info', action_type: 'check_security', action_payload: {} },
      {
        label: 'Snooze Now',
        type: 'default',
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
    read: true,
    category: 'billing',
    priority: 'normal',
    type: 'info',
  },
  {
    id: 5,
    title: 'System Update',
    message: 'Platform maintenance completed successfully',
    created_at: '2024-03-29T22:00:00Z',
    read: true,
    category: 'system',
    priority: 'normal',
    type: 'success',
  },
];

export const NOTIFICATION_TABS = [
  { id: 'all', label: 'All' },
  { id: 'approvals', label: 'Approvals' },
  { id: 'security', label: 'Security' },
];
