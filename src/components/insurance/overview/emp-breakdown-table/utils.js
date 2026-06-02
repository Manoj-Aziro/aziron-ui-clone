export function getEmptyMessage({ search, employees = [], statusFilter, filterMode }) {
  if (search.trim()) {
    return `No employees match "${search.trim()}".`;
  }
  if (employees.length === 0) {
    return `No employees match this ${filterMode === 'batch' ? 'batch' : 'date range'}.`;
  }
  if (statusFilter === 'pending') {
    return `No pending employees in this ${filterMode === 'batch' ? 'batch' : 'period'}.`;
  }
  if (statusFilter === 'completed') {
    return `No enrolled employees in this ${filterMode === 'batch' ? 'batch' : 'period'}.`;
  }
  return `No employees who did not enroll in this ${filterMode === 'batch' ? 'batch' : 'period'}.`;
}

export function getSubtitle({ filterMode, batch, fromDate, toDate, statusFilterLabel }) {
  const base =
    filterMode === 'batch'
      ? `${batch?.label ?? 'Batch'} · ${batch?.dateRange ?? ''}`
      : `${fromDate ?? ''} – ${toDate ?? ''}`;
  return statusFilterLabel ? `${base} · Filter: ${statusFilterLabel}` : base;
}
