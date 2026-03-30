import { CheckCircle, AlertCircle, AlertTriangle, Bell } from 'lucide-react';

export const NOTIFICATION_ICONS = {
  success: CheckCircle,
  warning: AlertTriangle,
  error: AlertCircle,
  info: Bell,
};

export const NOTIFICATION_TYPE_STYLES = {
  success: {
    bg: 'bg-success/10',
    border: 'border-success/20',
    icon: 'text-success',
    badge: 'bg-success/20 text-success',
  },
  warning: {
    bg: 'bg-warning/10',
    border: 'border-warning/20',
    icon: 'text-warning',
    badge: 'bg-warning/20 text-warning',
  },
  error: {
    bg: 'bg-destructive/10',
    border: 'border-destructive/20',
    icon: 'text-destructive',
    badge: 'bg-destructive/20 text-destructive',
  },
  info: {
    bg: 'bg-info/10',
    border: 'border-info/20',
    icon: 'text-info',
    badge: 'bg-info/20 text-info',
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
      { label: 'Review', primary: true, actionId: 'review' },
      { label: 'Decline', primary: false, actionId: 'decline' },
    ],
  },
  {
    id: 3,
    title: 'Security Alert',
    description: 'Unusual login detected from new location: New York, US',
    timestamp: '2 hours ago',
    read: false,
    type: 'error',
    category: 'security',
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
