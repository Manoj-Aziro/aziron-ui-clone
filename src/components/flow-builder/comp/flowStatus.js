/**
 * Single source of truth for "is this flow in an error state?".
 *
 * A flow counts as failed if its own status is `error`, or its most recent
 * execution failed. Matching is case-insensitive so API casing variations
 * ('Error' / 'FAILED') are handled consistently across the card edge accent,
 * the error pill badge and the stat filter — keeping all three in agreement.
 *
 * @param {object} flow
 * @returns {boolean}
 */
export const isFlowFailed = (flow) => {
  const status = String(flow?.status || '').toLowerCase();
  const lastExecutionStatus = String(flow?.last_execution?.status || '').toLowerCase();

  return status === 'error' || lastExecutionStatus === 'failed';
};
