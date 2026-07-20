/**
 * Helpers for Pulse "start" responses.
 *
 * When GitHub command control is enabled (PULSE_GITHUB_COMMANDS_ENABLED), a manual start no longer
 * runs inline and returns a session. It admits a command into the global ledger and returns:
 *
 *   { kind: "global_command", command_id, state: "queued",
 *     session_id: null, flow_run_id: null, test_run_id: null }
 *
 * The session/flow does not exist yet — a background worker creates it after claiming the command.
 * There is no `id` field, so navigating on `result.id` yields `/pulse/sessions/undefined`.
 *
 * Callers must check isQueuedCommand() BEFORE reading ids off a start response.
 */

/** True when the backend queued a command instead of returning a live session/flow. */
export function isQueuedCommand(result) {
  return result?.kind === 'global_command';
}

/** True when the ledger recognised this as a repeat of an already-admitted command. */
export function isDeduplicatedCommand(result) {
  return Boolean(result?.deduplicated || result?.conflict);
}

/**
 * User-facing message for a queued command. Deliberately does NOT claim a session was created —
 * at this point none exists.
 */
export function queuedCommandMessage(result, label = 'Request') {
  if (isDeduplicatedCommand(result)) {
    return `${label} already queued — reusing the existing request`;
  }
  return `${label} queued`;
}
