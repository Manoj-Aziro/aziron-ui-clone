import { CheckCheck, AlertTriangle, Bell, X } from 'lucide-react';

export const NOTIFICATION_ICONS = {
  approval: CheckCheck,
  security: AlertTriangle,
  agent_event: X,
  flow_event: Bell,
  custom: Bell,
  success: CheckCheck,
  warning: AlertTriangle,
  danger: X,
  info: Bell,
};

export const NOTIFICATION_TYPE_STYLES = {
  approval: {
    iconWrap: 'bg-success/10 border-border',
    icon: 'text-success',
    badge: 'border-success text-success',
  },
  security: {
    iconWrap: 'bg-muted border-border',
    icon: 'text-warning',
    badge: 'border-warning text-warning',
  },
  agent_event: {
    iconWrap: 'bg-destructive/10 border-border',
    icon: 'text-destructive',
    badge: 'border-destructive text-destructive',
  },
  flow_event: {
    iconWrap: 'bg-muted border-border',
    icon: 'text-info',
    badge: 'border-info text-info',
  },
  custom: {
    iconWrap: 'bg-muted border-border',
    icon: 'text-info',
    badge: 'border-info text-info',
  },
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
