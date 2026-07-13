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

function formatMonthYear(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function getSubtitle({ filterMode, batch, fromDate, toDate, statusFilterLabel }) {
  const dateLabel = batch?.batchMonth
    ? formatMonthYear(batch.batchMonth)
    : batch?.dateRange || '';
  const base =
    filterMode === 'batch'
      ? `${batch?.label ?? 'Batch'} · ${dateLabel}`
      : `${fromDate ?? ''} – ${toDate ?? ''}`;
  return statusFilterLabel ? `${base} · Filter: ${statusFilterLabel}` : base;
}
