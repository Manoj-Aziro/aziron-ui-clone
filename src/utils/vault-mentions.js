/**
 * Safely convert vault mentions from display format (/VARIABLE) to API format ({{VARIABLE}}).
 * Only converts mentions that:
 * 1. Are preceded by whitespace, start of string, or certain punctuation
 * 2. Match the pattern of vault variable names (uppercase, numbers, underscores)
 * 3. Are not part of URLs (e.g., https://example.com)
 *
 * @param {string} message - The message text to convert
 * @param {Array<string>} [vaultKeys] - Optional array of valid vault keys to validate against
 * @returns {string} The message with vault mentions converted
 */
export function convertVaultMentions(message, vaultKeys = null) {
  if (!message) return message;

  // Pattern explanation:
  // (?:^|\s|[,;.!?()[\]{}"']) - Start of string, whitespace, or punctuation (non-capturing)
  // \/                          - Forward slash
  // ([A-Z_][A-Z0-9_]{1,})      - Variable name: all uppercase letters, digits, and underscores (min 2 chars)
  // (?=\s|[,;.!?()[\]{}"']|$) - Followed by whitespace, punctuation, or end (lookahead, not captured)
  const mentionPattern =
    /(?:^|\s|[,;:.!?()[\]{}"'])(\/([A-Z_][A-Z0-9_]{1,}))(?=\s|[,;:.!?()[\]{}"']|$)/g;

  // If vault keys are provided, create a Set for O(1) lookup
  const validKeys = vaultKeys ? new Set(vaultKeys) : null;

  return message.replace(mentionPattern, (match, fullMention, varName) => {
    // If we have a whitelist of vault keys, only convert if the key exists
    if (validKeys && !validKeys.has(varName)) {
      return match; // Return original if not a valid vault key
    }

    // Extract the prefix (whitespace or punctuation that was matched)
    const prefix = match.substring(0, match.indexOf('/'));
    return `${prefix}{{${varName}}}`;
  });
}
