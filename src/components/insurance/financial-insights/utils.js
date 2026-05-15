/**
 * Formats a number as currency in USD
 * @param {number} value - The value to format
 * @returns {string} Formatted currency string
 */
export function fmtCurrency(value) {
  if (typeof value !== 'number' || isNaN(value)) return '$0';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

/**
 * Calculates percentage change between two values
 * @param {number} current - Current value
 * @param {number} previous - Previous value
 * @returns {number} Percentage change
 */
export function calculatePercentageChange(current, previous) {
  if (!previous) return 0;
  return Math.round(((current - previous) / previous) * 100);
}

/**
 * Calculates utilization percentage
 * @param {number} enrolled - Number enrolled
 * @param {number} total - Total number
 * @returns {number} Utilization percentage
 */
export function calculateUtilization(enrolled, total) {
  if (!total) return 0;
  return Math.round((enrolled / total) * 100);
}
