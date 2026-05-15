import { useMemo } from 'react';
import { DEPT_COST, CYCLE_TREND } from '../../overview/constants';
import { calculatePercentageChange, calculateUtilization } from '../utils';

/**
 * Custom hook to calculate financial metrics and chart data
 * @returns {Object} Financial data and calculated metrics
 */
export function useFinancialData() {
  return useMemo(() => {
    // Calculate totals
    const totalLiability = DEPT_COST.reduce((sum, d) => sum + d.cost, 0);
    const prevLiability = DEPT_COST.reduce((sum, d) => sum + d.prev, 0);
    const totalEmployees = DEPT_COST.reduce((sum, d) => sum + d.employees, 0);
    const totalEnrolled = DEPT_COST.reduce((sum, d) => sum + d.enrolled, 0);

    // Calculate derived metrics
    const avgCostPerEmp = Math.round(totalLiability / totalEnrolled);
    const utilizationPct = calculateUtilization(totalEnrolled, totalEmployees);
    const liabilityChangePct = calculatePercentageChange(totalLiability, prevLiability);

    // Prepare chart data
    const chartData = DEPT_COST.map((d) => ({
      name: d.short,
      Current: Math.round(d.cost / 1000),
      Previous: Math.round(d.prev / 1000),
    }));

    return {
      // Raw totals
      totalLiability,
      prevLiability,
      totalEmployees,
      totalEnrolled,
      // Calculated metrics
      avgCostPerEmp,
      utilizationPct,
      liabilityChangePct,
      // Chart data
      chartData,
      cycleTrend: CYCLE_TREND,
      departmentData: DEPT_COST,
    };
  }, []);
}
