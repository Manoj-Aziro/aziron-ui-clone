const hasValue = (value) => {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim() !== '';
  return true;
};

export const compactQueryParams = (params = {}) =>
  Object.fromEntries(Object.entries(params).filter(([, value]) => hasValue(value)));

export const resetPaginationParams = (params = {}, defaults = { page: 1, limit: 25 }) => ({
  ...params,
  page: defaults.page,
  limit: defaults.limit,
});

export const normalizeDateRangeFilters = (filters = {}) =>
  compactQueryParams({
    ...filters,
    date_from: filters.date_from,
    date_to: filters.date_to,
  });
