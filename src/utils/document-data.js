/**
 * Utility to parse and detect document payloads from messages.
 * Supports direct JSON payloads and JSON code blocks.
 */

const PREVIEW_VIEW_TYPE = 'preview';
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

const isPreviewPayload = (obj) => obj?.metadata?.viewType === PREVIEW_VIEW_TYPE;

/**
 * Checks if an object has document-like structure.
 * @param {Object} obj - Object to check
 * @returns {boolean} True if object has document properties
 */
const hasDocumentStructure = (obj) => {
  if (!isObject(obj)) return false;
  if (isPreviewPayload(obj)) return true;
  if (isPreviewPayload(obj?.payload)) return true;

  const metadata = isObject(obj.metadata) ? obj.metadata : {};

  if (metadata.type && (metadata.type === 'resume' || metadata.type === 'document')) {
    return true;
  }

  if (metadata.filename || metadata.files_metadata) {
    return true;
  }

  if (obj.name && (obj.data || obj.type || Object.keys(metadata).length > 0)) {
    return true;
  }

  return false;
};

const normalizeDocumentCandidate = (candidate) => {
  if (!isObject(candidate)) return null;
  if (isPreviewPayload(candidate)) return candidate;
  if (isPreviewPayload(candidate?.payload)) return candidate.payload;
  return hasDocumentStructure(candidate) ? candidate : null;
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
 * Returns true if the content string contains document/CV preview markers
 * but could not be parsed into a DocumentPreview (i.e. extractDocumentData returned null).
 * Used to detect failed-parse document responses so a fallback message can be shown
 * instead of letting Streamdown render the raw JSON code block.
 *
 * @param {string} content - Raw message content string
 * @returns {boolean}
 */
export const hasDocumentDataMarkers = (content) => {
  if (typeof content !== 'string') return false;
  return (
    content.includes('"viewType"') &&
    content.includes('"preview"') &&
    content.includes('"metadata"')
  );
};

/**
 * Extracts document data from message payload.
 * Handles multiple payload formats:
 * - Direct document structure with metadata
 * - JSON in markdown code blocks
 *
 * @param {string|Object} raw - Raw message content
 * @returns {Object|null} Document data object or null if not found
 */
export const extractDocumentData = (raw) => {
  if (raw == null) return null;

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;

    const candidates = collectJsonCandidates(trimmed);
    console.log('Document data candidates found:', candidates);
    if (candidates.length === 0) return null;

    for (const candidate of candidates) {
      const normalized = normalizeDocumentCandidate(candidate);
      console.log('normalised:', normalized);

      if (normalized) {
        return normalized;
      }
    }

    return null;
  }
  console.log('not string - raw:', raw);

  return normalizeDocumentCandidate(raw);
};
