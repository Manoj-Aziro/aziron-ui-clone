// Utility functions for Financial Insights
import { getBatchList } from '../common/api-batches';
import { LOCATION_SHORT, DEPENDENT_COST_TYPES } from '../common/data';

export function fmtCurrencyFull(n) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

export function getFilteredEmployees({ filterMode, activeBatch, fromDate, toDate, employees }) {
  if (filterMode === 'batch') return employees.filter((e) => e.batch === activeBatch);
  return employees.filter((e) => {
    const employeeDeadline = new Date(e.deadline);
    return employeeDeadline >= fromDate && employeeDeadline <= toDate;
  });
}

export function buildDependentCostDistribution(employees, employeeDependents = {}) {
  const agg = Object.fromEntries(
    DEPENDENT_COST_TYPES.map(({ key, label }) => [key, { type: label, key, count: 0, premium: 0 }])
  );

  employees
    .filter((e) => e.cost > 0)
    .forEach((emp) => {
      const d = employeeDependents[emp.id] ?? {
        spouse: 0,
        father: 0,
        mother: 0,
        children: 0,
      };
      const slots = {
        employee: 1,
        spouse: d.spouse,
        father: d.father,
        mother: d.mother,
        children: d.children,
      };
      const totalSlots = Object.values(slots).reduce((s, n) => s + n, 0);
      if (totalSlots === 0) return;

      DEPENDENT_COST_TYPES.forEach(({ key }) => {
        if (slots[key] > 0) {
          agg[key].count += slots[key];
          agg[key].premium += (emp.cost / totalSlots) * slots[key];
        }
      });
    });

  const rows = DEPENDENT_COST_TYPES.map(({ key }) => ({
    ...agg[key],
    premium: Math.round(agg[key].premium),
  }));

  const totals = {
    type: 'Total',
    key: 'total',
    count: rows.reduce((s, r) => s + r.count, 0),
    premium: rows.reduce((s, r) => s + r.premium, 0),
  };

  return { rows, totals };
}

export function buildLocationCostFromEmployees(employees, locationCostData = []) {
  const map = {};
  employees.forEach((emp) => {
    const loc = emp.location ?? 'Unknown';
    if (!map[loc]) {
      map[loc] = {
        location: loc,
        short: LOCATION_SHORT[loc] ?? loc.slice(0, 3).toUpperCase(),
        employees: 0,
        enrolled: 0,
        cost: 0,
        prev: 0,
      };
    }
    map[loc].employees += 1;
    if (emp.status === 'approved') {
      map[loc].enrolled += 1;
      map[loc].cost += emp.cost;
    }
  });
  return Object.values(map)
    .map((row) => {
      const base = locationCostData.find((l) => l.location === row.location);
      return { ...row, prev: base?.prev ?? (Math.round(row.cost * 0.95) || 0) };
    })
    .sort((a, b) => b.cost - a.cost);
}

function toSafeDateString(date) {
  if (!date) return '';
  if (typeof date === 'string') return date;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatMonthYear(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function buildPremiumTrendFromBatchSummary(response) {
  const data = response?.data || response || {};
  const batchMonth = data.batch_month;
  const batchName = data.batch_name;
  const totalPremium = data.total_premium || 0;

  if (!batchMonth || !batchName) return [];

  const month = new Date(batchMonth).toLocaleDateString('en-US', { month: 'short' });
  const batchNum = batchName.replace('batch_', 'B');
  const label = `${month} ${batchNum}`;

  return [{ label, cost: Math.round(totalPremium / 1000) }];
}

export function buildReportScope(
  reportId,
  {
    filterMode,
    batch,
    activeBatch,
    fromDate,
    toDate,
    filteredCount,
    batchConfigs = [],
    employees = [],
    selectedMonth,
  }
) {
  const fromStr = toSafeDateString(fromDate);
  const toStr = toSafeDateString(toDate);
  const list = getBatchList(batchConfigs);

  if (reportId === 'batch') {
    if (filterMode === 'batch' && batch) {
      const dateLabel = batch.batchMonth
        ? formatMonthYear(batch.batchMonth)
        : batch.dateRange || '';
      return {
        subtitle: `${batch.label} · ${dateLabel}`,
        employees: filteredCount,
        filename: `insurance-${batch.label.toLowerCase().replace(/\s+/g, '-')}`,
      };
    }
    return {
      subtitle: `${fromStr} – ${toStr}`,
      employees: filteredCount,
      filename: `insurance-range-${fromStr}-${toStr}`,
    };
  }
  const batchCount =
    filterMode === 'batch'
      ? selectedMonth
        ? list.filter((b) => {
            const batchTime = new Date(b.batchMonth).getTime();
            const selectedTime = new Date(selectedMonth).getTime();
            return batchTime < selectedTime || (batchTime === selectedTime && b.id <= activeBatch);
          }).length
        : list.filter((b) => b.id <= activeBatch).length
      : list.length;
  return {
    subtitle:
      filterMode === 'batch'
        ? `Batches 1 – ${activeBatch} · Open Enrollment 2026`
        : `${fromStr} – ${toStr}`,
    employees: employees.length,
    batches: batchCount,
    filename: 'insurance-consolidated-2026',
  };
}
