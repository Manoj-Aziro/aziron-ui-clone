export const emptyFilters = () => ({
  type: 'all',
  repos: new Set(),
  statuses: new Set(),
  severities: new Set(),
  q: '',
});
