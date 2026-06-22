import { NOTIFICATION_TABS } from '@/components/notification/constants';

export const SETTINGS_NOTIFICATION_TABS = [
  ...NOTIFICATION_TABS,
  { id: 'unread', label: 'tabs.unread' },
];

export const FILTER_STATUS_OPTIONS = [
  { value: 'unread', label: 'filter.status_options.unread' },
  { value: 'read', label: 'filter.status_options.read' },
  { value: 'persistent', label: 'filter.status_options.persistent' },
];

export const EMPTY_FILTERS = {
  types: [],
  tags: [],
  statuses: [],
};
