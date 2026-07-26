// Shared Gerrit UI constants. The localStorage key for the per-user Gerrit sign-in email lives here
// (not inline in each module) so the integrations-page GerritAccessCard and the Repositories-page
// usePulseRepos auto-sync always read/write the same slot — duplicating the literal risked silent
// drift if one side were ever renamed.
export const GERRIT_EMAIL_STORAGE_KEY = 'pulse.gerritEmail';

// Basic email shape used to validate the Gerrit sign-in email before it is persisted/sent. Mirrors
// the pattern used elsewhere in the app (see peopleVariableUtils). Intentionally lenient — the server
// resolves the real Gerrit identity; this only catches obvious typos/empty values early.
export const GERRIT_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;
