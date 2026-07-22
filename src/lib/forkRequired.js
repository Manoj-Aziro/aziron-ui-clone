/**
 * Helpers for the 409 `fork_required` response.
 *
 * Publishing an asset grants discovery, not use: a non-owner runs their own fork rather than the
 * publisher's original, which is what gives every execution an owner. The API therefore answers
 * 409 rather than letting a non-owner read or run a published flow/agent.
 *
 * That 409 is an instruction, not a wall — it says which of three things the client should do —
 * so it must never surface as a raw error body. These helpers keep the reading of it in one
 * place, keyed off `action` rather than the message text.
 */

/** The caller already has a fork of exactly this content — open it. */
export const FORK_ACTION_REDIRECT = 'redirect_to_fork';
/** The caller has a fork of an OLDER version; the source has been republished since. Ask. */
export const FORK_ACTION_CONFIRM_UPDATE = 'confirm_fork_updated';
/** The caller has no fork. Ask whether to create one. */
export const FORK_ACTION_CONFIRM_FORK = 'confirm_fork';

/**
 * Reads a fork_required payload out of an error, or returns null if it isn't one.
 *
 * @param {unknown} error - a rejected request (axios-shaped) or anything else.
 * @returns {{action: string, assetType: string, assetId: string, existingForkId: string|null, message: string}|null}
 */
export function parseForkRequired(error) {
  const response = error?.response;
  if (response?.status !== 409) {
    return null;
  }

  const data = response.data;
  if (!data || data.error !== 'fork_required') {
    return null;
  }

  return {
    action: data.action || FORK_ACTION_CONFIRM_FORK,
    assetType: data.asset_type || '',
    assetId: data.asset_id || '',
    existingForkId: data.existing_fork_id || null,
    message: data.message || '',
  };
}

/** True when the error is a fork_required response. */
export function isForkRequired(error) {
  return parseForkRequired(error) !== null;
}
