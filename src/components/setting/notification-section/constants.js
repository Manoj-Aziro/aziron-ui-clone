import { NOTIFICATION_TABS } from '@/components/notification/constants';

export const SETTINGS_NOTIFICATION_TABS = [...NOTIFICATION_TABS, { id: 'unread', label: 'Unread' }];

export const FILTER_STATUS_OPTIONS = [
  { value: 'unread', label: 'Unread only' },
  { value: 'read', label: 'Read only' },
  { value: 'persistent', label: 'Persistent' },
];

export const EMPTY_FILTERS = {
  types: [],
  tags: [],
  statuses: [],
};
