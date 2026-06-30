import { sanitizeFileName } from '@/utils';

import {
  DEFAULT_DOCUMENT_NAME,
  DEFAULT_DOCUMENT_TYPE,
  PREVIEW_VIEW_TYPE,
} from '@/constants/agents-constants';

/**
 * Safely parses JSON string without throwing errors.
 * @param {string} text - JSON string to parse
 * @returns {Object|null} Parsed object or null if invalid
 */
export const tryParseJson = (value) => {
  if (typeof value !== 'string') return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const extractJsonSubstring = (content) => {
  if (typeof content !== 'string') return null;
  const start = content.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let end = -1;
  for (let i = start; i < content.length; i += 1) {
    const char = content[i];
    if (char === '{') depth += 1;
    if (char === '}') depth -= 1;
    if (depth === 0) {
      end = i;
      break;
    }
  }
  if (end === -1) return null;
  return content.slice(start, end + 1);
};

const collectJsonCodeBlockCandidates = (rawContent) => {
  const candidates = [];
  const codeBlockRegex = /```json\s*([\s\S]*?)```/gi;
  let match = codeBlockRegex.exec(rawContent);

  while (match) {
    const block = match[1]?.trim();
    const parsedBlock = tryParseJson(block);
    if (parsedBlock) {
      candidates.push(parsedBlock);
    }
    match = codeBlockRegex.exec(rawContent);
  }

  return candidates;
};

const recoverPreviewCandidate = (rawContent) => {
  const stripped = rawContent
    .replace(/```json\s*/gi, '')
    .replace(/```\s*$/g, '')
    .replaceAll('\\"', '"')
    .replaceAll('\\n', '\n')
    .trim();
  return tryParseJson(stripped);
};

const collectPreviewCandidates = (rawContent, trimmed) => {
  const candidates = [];
  const parsedFull = tryParseJson(trimmed);
  if (parsedFull) {
    candidates.push(parsedFull);
  }

  candidates.push(...collectJsonCodeBlockCandidates(rawContent));

  const braceSubstring = extractJsonSubstring(rawContent);
  const parsedSubstring = tryParseJson(braceSubstring);
  if (parsedSubstring) {
    candidates.push(parsedSubstring);
  }

  if (!parsedFull && !parsedSubstring && candidates.length === 0) {
    const cleaned = trimmed.replace(/^```json\s*/i, '').replace(/\s*```$/, '');
    const parsedCleaned = tryParseJson(cleaned);
    if (parsedCleaned) {
      candidates.push(parsedCleaned);
    }
  }

  return candidates;
};

export const normalizePreviewContent = (rawContent) => {
  if (!rawContent) return { documentData: null, cleanedContent: '' };
  const trimmed = rawContent.trim();
  const containsPreviewFlag =
    typeof rawContent === 'string' &&
    rawContent.includes('"viewType"') &&
    rawContent.includes('"preview"');
  const candidates = collectPreviewCandidates(rawContent, trimmed);

  if (!candidates.length) {
    // Last-resort recovery: if the string clearly contains preview markers, try a permissive cleanup.
    if (containsPreviewFlag) {
      const recovered = recoverPreviewCandidate(rawContent);
      if (recovered) {
        candidates.push(recovered);
      }
    }
  }

  if (!candidates.length) {
    return { documentData: null, cleanedContent: rawContent };
  }

  const previewCandidate = candidates.find((c) => c?.metadata?.viewType === PREVIEW_VIEW_TYPE);
  if (previewCandidate) {
    return { documentData: previewCandidate, cleanedContent: rawContent };
  }

  return { documentData: null, cleanedContent: rawContent };
};

export const buildDocumentPreviewPayload = ({
  documentData,
  metadata = {},
  fileName,
  fileType,
  fileSize,
}) => {
  const resolvedName = sanitizeFileName(
    fileName || documentData?.name || metadata?.title || DEFAULT_DOCUMENT_NAME
  );
  const resolvedType = fileType || documentData?.type || DEFAULT_DOCUMENT_TYPE;
  const resolvedSize =
    Number.isFinite(fileSize) && fileSize > 0
      ? fileSize
      : Number.isFinite(documentData?.size) && documentData.size > 0
        ? documentData.size
        : Number.isFinite(metadata?.size) && metadata.size > 0
          ? metadata.size
          : 0;

  const resolvedMetadata = {
    ...metadata,
    ...(documentData?.metadata || {}),
    viewType: PREVIEW_VIEW_TYPE,
    title: metadata?.title || documentData?.metadata?.title || resolvedName,
    size: metadata?.size || documentData?.metadata?.size || resolvedSize,
    type: metadata?.type || documentData?.metadata?.type || 'resume',
  };

  return {
    ...(documentData && typeof documentData === 'object' ? documentData : {}),
    name: resolvedName,
    type: resolvedType,
    size: resolvedSize,
    data: documentData?.data ?? documentData,
    metadata: resolvedMetadata,
  };
};

export const parseSseLikeEvents = (rawBody) => {
  if (typeof rawBody !== 'string' || !rawBody.includes('data:')) return [];
  const events = [];
  rawBody.split('\n').forEach((line) => {
    const trimmedLine = line.trim();
    if (trimmedLine.startsWith('data:')) {
      const dataStr = trimmedLine.substring(5).trim();
      if (!dataStr) return;
      try {
        events.push(JSON.parse(dataStr));
      } catch (eventParseError) {
        console.error('Failed to parse SSE data line:', eventParseError, dataStr);
      }
    }
  });
  return events;
};

export const selectContentFromEvents = (events, normalizeFn = normalizePreviewContent) => {
  const result = {
    content: '',
    model: undefined,
    conversationId: undefined,
    usage: undefined,
    metadata: undefined,
  };
  if (!Array.isArray(events) || events.length === 0) return result;

  const contentEvents = events.filter((ev) => typeof ev?.content === 'string' && ev.content.trim());

  // Prefer preview-bearing event content
  for (const ev of contentEvents) {
    const { documentData } = normalizeFn(ev.content);
    if (documentData?.metadata?.viewType === PREVIEW_VIEW_TYPE) {
      result.content = ev.content;
      result.model = ev.model || result.model;
      result.metadata = ev.metadata || result.metadata;
      break;
    }
  }

  if (!result.content && contentEvents.length > 0) {
    const nonCompleteEvents = contentEvents.filter((ev) => ev.event_type !== 'stream_complete');
    const chosenEvent =
      nonCompleteEvents[nonCompleteEvents.length - 1] || contentEvents[contentEvents.length - 1];
    result.content = chosenEvent?.content || result.content;
    result.model = chosenEvent?.model || result.model;
    result.metadata = chosenEvent?.metadata || result.metadata;
  }

  const convEvent = events.find((ev) => ev?.conversation_id);
  if (convEvent?.conversation_id) {
    result.conversationId = convEvent.conversation_id;
  }

  const usageEvent = events.find((ev) => ev?.usage);
  if (usageEvent?.usage) {
    result.usage = usageEvent.usage;
  }

  // Merge metadata from stream_complete event (contains files_metadata)
  const streamCompleteEvent = events.find(
    (ev) => ev?.metadata && ev.event_type === 'stream_complete'
  );
  if (streamCompleteEvent?.metadata) {
    result.metadata = {
      ...result.metadata,
      ...streamCompleteEvent.metadata,
    };
  }

  return result;
};
