// Utility functions for Financial Insights
import { EMPLOYEES, EMPLOYEE_DEPENDENTS, LOCATION_COST, LOCATION_SHORT, DEPENDENT_COST_TYPES } from '../common/data';

export function fmtCurrencyFull(n) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

export function getFilteredEmployees({ filterMode, activeBatch, fromDate, toDate }) {
  if (filterMode === 'batch') return EMPLOYEES.filter((e) => e.batch === activeBatch);
  return EMPLOYEES.filter((e) => e.deadline >= fromDate && e.deadline <= toDate);
}

export function buildDependentCostDistribution(employees) {
  const agg = Object.fromEntries(
    DEPENDENT_COST_TYPES.map(({ key, label }) => [key, { type: label, key, count: 0, premium: 0 }])
  );

  employees
    .filter((e) => e.cost > 0)
    .forEach((emp) => {
      const d = EMPLOYEE_DEPENDENTS[emp.id] ?? {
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

export function buildLocationCostFromEmployees(employees) {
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
      const base = LOCATION_COST.find((l) => l.location === row.location);
      return { ...row, prev: base?.prev ?? (Math.round(row.cost * 0.95) || 0) };
    })
    .sort((a, b) => b.cost - a.cost);
}

export function buildReportScope(
  reportId,
  { filterMode, batch, activeBatch, fromDate, toDate, filteredCount }
) {
  const BATCH_CONFIGS = [
    { id: 1, label: 'Batch 1' },
    { id: 2, label: 'Batch 2' },
    { id: 3, label: 'Batch 3' },
    { id: 4, label: 'Batch 4' },
  ];

  if (reportId === 'batch') {
    if (filterMode === 'batch' && batch) {
      return {
        subtitle: `${batch.label} · ${batch.dateRange}`,
        employees: filteredCount,
        filename: `insurance-${batch.label.toLowerCase().replace(/\s+/g, '-')}`,
      };
    }
    return {
      subtitle: `${fromDate} – ${toDate}`,
      employees: filteredCount,
      filename: `insurance-range-${fromDate}-${toDate}`,
    };
  }
  const batchCount =
    filterMode === 'batch'
      ? BATCH_CONFIGS.filter((b) => b.id <= activeBatch).length
      : BATCH_CONFIGS.length;
  return {
    subtitle:
      filterMode === 'batch'
        ? `Batches 1 – ${activeBatch} · Open Enrollment 2026`
        : `${fromDate} – ${toDate}`,
    employees: EMPLOYEES.length,
    batches: batchCount,
    filename: 'insurance-consolidated-2026',
  };
}
