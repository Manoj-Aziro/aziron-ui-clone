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
    description: 'Your AI agent "Support Bot" has been successfully deployed',
    timestamp: '5 minutes ago',
    read: false,
    type: 'success',
    category: 'all',
  },
  {
    id: 2,
    title: 'Approval Required',
    description: 'Review and approve the new "Customer Onboarding" flow',
    timestamp: '1 hour ago',
    read: false,
    type: 'warning',
    category: 'approvals',
    actions: [
      { label: 'Review and Approve', type: 'success', actionId: 'review' },
      { label: 'Decline', type: 'danger', actionId: 'decline' },
    ],
  },
  {
    id: 3,
    title: 'Security Alert',
    description: 'Unusual login detected from new location: New York, US',
    timestamp: '2 hours ago',
    read: false,
    type: 'danger',
    category: 'security',
    actions: [
      { label: 'Check', type: 'info', actionId: 'check' },
      { label: 'Snooze Now', type: 'default', actionId: 'snooze' },
    ],
  },
  {
    id: 4,
    title: 'Invoice Generated',
    description: 'Monthly invoice #INV-2024-03 is ready for download',
    timestamp: '1 day ago',
    read: true,
    type: 'info',
    category: 'all',
  },
  {
    id: 5,
    title: 'System Update',
    description: 'Platform maintenance completed successfully',
    timestamp: '2 days ago',
    read: true,
    type: 'success',
    category: 'all',
  },
];

export const NOTIFICATION_TABS = [
  { id: 'all', label: 'All' },
  { id: 'approvals', label: 'Approvals' },
  { id: 'security', label: 'Security' },
];
