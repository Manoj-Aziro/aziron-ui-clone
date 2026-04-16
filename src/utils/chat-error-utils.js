/**
 * Shared error-handling utilities for agent, flow, and dashboard chat thunks.
 *
 * Centralises the error-message extraction logic so every thunk uses the same
 * fallback chain and abort-detection rules.
 */
import { getErrorMessage } from '@/lib/getErrorMessage';

/**
 * Returns true when the error originated from an aborted fetch/XHR signal.
 * RTK already sets `meta.aborted = true` for thunks, but the thrown error can
 * still reach the catch block before the abort action is dispatched — we need
 * to avoid showing a spurious error toast in that window.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export const isAbortError = (error) => {
  if (!error) return false;
  // DOMException thrown by fetch when AbortSignal fires
  if (error?.name === 'AbortError') return true;
  // DOMException numeric code (20 = ABORT_ERR)
  if (error?.code === 20) return true;
  // Some environments surface it through the message string
  if (typeof error?.message === 'string' && error.message.toLowerCase().includes('aborted')) {
    return true;
  }
  return false;
};

/**
 * Extracts a human-readable error message from any error shape that our
 * services / fetch calls may produce.
 *
 * Fallback chain:
 *   axios-style  → error.response.data.message
 *   axios-style  → error.response.data.error
 *   standard JS  → error.message
 *   last resort  → `fallback`
 *
 * Returns `null` when the error is an AbortError so callers can skip
 * user-facing messages for intentional cancellations.
 *
 * @param {unknown} error
 * @param {string}  [fallback]
 * @returns {string | null}
 */
export const extractErrorMessage = (
  error,
  fallback = 'Something went wrong. Please try again.'
) => {
  if (!error) return fallback;
  if (isAbortError(error)) return null;
  // Fast path: standard HTTP client shapes
  const direct =
    error?.response?.data?.message ?? error?.response?.data?.error ?? error?.message ?? null;
  if (direct) return direct;
  // Fallback: handles arrays, nested errors[], { detail }, etc.
  return getErrorMessage(error?.response?.data ?? error, fallback);
};
