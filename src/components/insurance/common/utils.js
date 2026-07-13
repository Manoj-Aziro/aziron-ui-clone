import { LOCATION_SHORT } from './data';

export function getBatchTriplet(activeBatchId, batchConfigs = []) {
  const configs = batchConfigs.length > 0 ? batchConfigs : [];
  const index = configs.findIndex((b) => b.id === activeBatchId);
  const safeIndex = index >= 0 ? index : configs.length - 1;
  return {
    index: safeIndex,
    previous: safeIndex > 0 ? configs[safeIndex - 1] : null,
    current: configs[safeIndex] ?? null,
    next: safeIndex < configs.length - 1 ? configs[safeIndex + 1] : null,
  };
}

export function getFilteredEmployees({ filterMode, activeBatch, fromDate, toDate, employees }) {
  if (filterMode === 'batch') return employees.filter((e) => e.batch === activeBatch);

  return employees.filter((e) => {
    const employeeDeadline = new Date(e.deadline);
    return employeeDeadline >= fromDate && employeeDeadline <= toDate;
  });
}

export function buildLocationOverviewData(employees, { batch: selectedBatch, filterMode }) {
  const byLoc = {};
  employees.forEach((emp) => {
    const loc = emp.location ?? 'Unknown';
    if (!byLoc[loc]) {
      byLoc[loc] = {
        location: loc,
        short: LOCATION_SHORT[loc] ?? loc.slice(0, 3).toUpperCase(),
        completed: 0,
        pending: 0,
        missed: 0,
        cost: 0,
        total: 0,
      };
    }
    const enrollmentClosed =
      filterMode === 'batch'
        ? isEnrollmentClosed(emp, selectedBatch)
        : isEnrollmentClosed(emp, null);
    byLoc[loc].total += 1;
    byLoc[loc][getOverviewStatus(emp.status, enrollmentClosed)] += 1;
    if (emp.status === 'approved') byLoc[loc].cost += emp.cost;
  });
  return Object.values(byLoc).sort((a, b) => b.total - a.total);
}

export function isPastEnrollmentDeadline(dateStr) {
  if (!dateStr) return false;
  const end = new Date(dateStr);
  end.setHours(23, 59, 59, 999);
  return Date.now() > end.getTime();
}

export function isEnrollmentClosed(emp, batch) {
  if (batch) {
    if (batch.status === 'completed') return true;
    return isPastEnrollmentDeadline(batch.endDate);
  }
  return isPastEnrollmentDeadline(emp.deadline);
}

export function getOverviewStatus(status, enrollmentClosed) {
  if (status === 'approved') return 'completed';
  if (enrollmentClosed && (status === 'not_accessed' || status === 'closed')) return 'missed';
  return 'pending';
}

export function fmtCurrency(n, { exact = false } = {}) {
  if (exact) return `₹${Math.round(Number(n)).toLocaleString('en-IN')}`;
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(0)}k`;
  return `₹${n}`;
}
