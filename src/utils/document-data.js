/**
 * Utility to parse and detect document payloads from messages.
 * Supports multiple payload formats including AdaptiveCard JSON and direct document structures.
 */

// Constants
const ADAPTIVE_CARD_TYPE = 'adaptivecard';
const ACTION_SET_TYPE = 'ActionSet';
const PREVIEW_VIEW_TYPE = 'preview';
const ACTION_TYPES = { DOWNLOAD: 'download', PREVIEW: 'preview' };
const JSON_CODE_BLOCK_REGEX = /```json\s*([\s\S]*?)```/gi;

/**
 * Type guard to check if a value is a non-null object.
 * @param {*} value - Value to check
 * @returns {boolean} True if value is an object
 */
const isObject = (value) => typeof value === 'object' && value !== null;

/**
 * Safely parses JSON string without throwing errors.
 * @param {string} text - JSON string to parse
 * @returns {Object|null} Parsed object or null if invalid
 */
const tryParseJson = (text) => {
  if (typeof text !== 'string') return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/**
 * Extracts JSON from markdown code blocks.
 * @param {string} text - Text potentially containing JSON code blocks
 * @returns {string[]} Array of JSON strings found in code blocks
 */
const findJsonCodeBlocks = (text) => {
  if (typeof text !== 'string') return [];
  const blocks = [];
  let match;
  const regex = new RegExp(JSON_CODE_BLOCK_REGEX);

  while ((match = regex.exec(text)) !== null) {
    const block = match[1]?.trim();
    if (block) blocks.push(block);
  }

  return blocks;
};

/**
 * Checks if an object has document-like structure.
 * Now more strict - requires specific document indicators.
 * @param {Object} obj - Object to check
 * @returns {boolean} True if object has document properties
 */
const hasDocumentStructure = (obj) => {
  // Must have metadata with viewType or explicit document indicators
  if (obj?.metadata?.viewType === PREVIEW_VIEW_TYPE) return true;

  // Check for specific document/resume structure
  if (obj?.metadata?.type && (obj.metadata.type === 'resume' || obj.metadata.type === 'document')) {
    return true;
  }

  // Check for file-like metadata
  if (obj?.metadata && (obj.metadata.filename || obj.metadata.files_metadata)) {
    return true;
  }

  return false;
};

/**
 * Checks if an object is an AdaptiveCard.
 * @param {Object} obj - Object to check
 * @returns {boolean} True if object is an AdaptiveCard
 */
const isAdaptiveCard = (obj) => {
  return typeof obj?.type === 'string' && obj.type.toLowerCase() === ADAPTIVE_CARD_TYPE;
};

/**
 * Extracts document data from AdaptiveCard actions.
 * @param {Object} card - AdaptiveCard object
 * @returns {Object|null} Extracted document data or null
 */
const extractFromAdaptiveCard = (card) => {
  const actionSet = card.body?.find((item) => item.type === ACTION_SET_TYPE);
  const actions = actionSet?.actions || [];

  // Try download action first
  const downloadAction = actions.find((action) => action.data?.action === ACTION_TYPES.DOWNLOAD);

  if (downloadAction?.data?.parsedData) {
    return downloadAction.data.parsedData;
  }

  // Try preview action as fallback
  const previewAction = actions.find((action) => action.data?.action === ACTION_TYPES.PREVIEW);

  if (previewAction?.data?.parsedData) {
    return previewAction.data.parsedData;
  }

  // Return direct action data if parsedData not found
  return downloadAction?.data || null;
};

/**
 * Collects all possible JSON object candidates from input.
 * @param {string} text - Text to parse
 * @returns {Object[]} Array of parsed JSON objects
 */
const collectJsonCandidates = (text) => {
  const candidates = [];

  // Try direct JSON parse
  const direct = tryParseJson(text);
  if (isObject(direct)) candidates.push(direct);

  // Extract from JSON code blocks
  const blocks = findJsonCodeBlocks(text);
  for (const block of blocks) {
    const parsed = tryParseJson(block);
    if (isObject(parsed)) candidates.push(parsed);
  }

  // Fallback: Extract JSON-like substring
  if (candidates.length === 0) {
    const first = text.indexOf('{');
    const last = text.lastIndexOf('}');

    if (first !== -1 && last > first) {
      const substring = text.slice(first, last + 1);
      const parsed = tryParseJson(substring);
      if (isObject(parsed)) candidates.push(parsed);
    }
  }

  return candidates;
};

/**
 * Extracts document data from message payload.
 * Handles multiple payload formats:
 * - Direct document structure with metadata
 * - AdaptiveCard JSON (nested or top-level)
 * - JSON in markdown code blocks
 *
 * @param {string|Object} raw - Raw message content
 * @returns {Object|null} Document data object or null if not found
 */
export const extractDocumentData = (raw) => {
  if (raw == null) return null;

  let parsed = raw;

  // Handle string input
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;

    const candidates = collectJsonCandidates(trimmed);
    if (candidates.length === 0) return null;

    // Priority 1: Look for explicit preview metadata
    const previewCandidate = candidates.find((c) => c?.metadata?.viewType === PREVIEW_VIEW_TYPE);
    if (previewCandidate) return previewCandidate;

    // Priority 2: Extract from nested AdaptiveCard payload
    for (const candidate of candidates) {
      if (candidate?.payload && isObject(candidate.payload)) {
        if (isAdaptiveCard(candidate.payload)) {
          const extracted = extractFromAdaptiveCard(candidate.payload);
          if (extracted) return extracted;
        }
      }
    }

    // Priority 3: Extract from top-level AdaptiveCard
    const cardCandidate = candidates.find(isAdaptiveCard);
    if (cardCandidate) {
      const extracted = extractFromAdaptiveCard(cardCandidate);
      if (extracted) return extracted;
    }

    // Priority 4: Check first candidate with document structure
    parsed = candidates[0];
    if (hasDocumentStructure(parsed)) return parsed;

    // Let object handling logic below process candidates[0] if it's an object
    // Otherwise return null to render as regular content
    if (!isObject(parsed)) return null;
  }

  // Handle object input
  if (!isObject(parsed)) return null;

  // Check direct preview metadata
  if (parsed?.metadata?.viewType === PREVIEW_VIEW_TYPE) {
    return parsed;
  }

  // Check wrapped in payload
  if (parsed?.payload?.metadata?.viewType === PREVIEW_VIEW_TYPE) {
    return parsed.payload;
  }

  // Check for document-like structure
  return hasDocumentStructure(parsed) ? parsed : null;
};
