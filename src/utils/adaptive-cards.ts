import { createDocumentPreviewAdaptiveCard } from './document-preview';

const isObject = (value) => typeof value === 'object' && value !== null;

const tryParseJson = (text) => {
  if (typeof text !== 'string') return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
};

const findJsonCodeBlocks = (text) => {
  if (typeof text !== 'string') return [];
  const regex = /```json\s*([\s\S]*?)```/gi;
  const blocks = [];
  let match;
  while ((match = regex.exec(text)) !== null) {
    const block = match[1]?.trim();
    if (block) {
      blocks.push(block);
    }
  }
  return blocks;
};

export const parseAdaptiveCardPayload = (raw) => {
  if (raw === null || raw === undefined) {
    return null;
  }

  let parsed = raw;

  if (typeof raw === 'string') {
    const trimmed = raw.trim();

    if (!trimmed) {
      return null;
    }

    // Collect possible JSON candidates: direct parse plus every ```json ``` block.
    const candidates = [];
    const direct = tryParseJson(trimmed);
    if (isObject(direct)) {
      candidates.push(direct);
    }

    const blocks = findJsonCodeBlocks(trimmed);
    for (const block of blocks) {
      const parsedBlock = tryParseJson(block);
      if (isObject(parsedBlock)) {
        candidates.push(parsedBlock);
      }
    }

    // Fallback: try to heuristically parse the first JSON-like substring
    if (candidates.length === 0) {
      const first = trimmed.indexOf('{');
      const last = trimmed.lastIndexOf('}');
      if (first !== -1 && last !== -1 && last > first) {
        const sub = trimmed.slice(first, last + 1);
        const parsedSub = tryParseJson(sub);
        if (isObject(parsedSub)) {
          candidates.push(parsedSub);
        }
      }
    }

    if (candidates.length === 0) {
      return null;
    }

    // Prefer preview metadata, otherwise adaptive cards.
    const previewCandidate = candidates.find((c) => c?.metadata?.viewType === 'preview');
    if (previewCandidate) {
      parsed = previewCandidate;
    } else {
      const adaptiveCandidate = candidates.find(
        (c) => typeof c?.type === 'string' && c.type.toLowerCase() === 'adaptivecard'
      );
      parsed = adaptiveCandidate || candidates[0];
    }
  }

  if (!isObject(parsed)) {
    return null;
  }

  // Check if this is a nested structure with adaptive card in TextBlock content
  if (parsed.body && Array.isArray(parsed.body)) {
    for (const item of parsed.body) {
      if (item.type === 'TextBlock' && typeof item.text === 'string') {
        // Look for JSON code block in the text content
        const codeBlockMatch = item.text.match(/```json\s*\n?([\s\S]*?)```/i);
        if (codeBlockMatch) {
          const jsonText = codeBlockMatch[1].trim();
          try {
            const nestedCard = JSON.parse(jsonText);
            if (isObject(nestedCard) && nestedCard.type === 'AdaptiveCard') {
              return nestedCard;
            }
          } catch (e) {
            // Continue searching
          }
        }
      }
    }
  }

  let candidate = isObject(parsed.payload) ? parsed.payload : parsed;

  if (candidate?.metadata?.viewType === 'preview') {
    return createDocumentPreviewAdaptiveCard({ documentData: candidate });
  }

  if (parsed?.metadata?.viewType === 'preview') {
    return createDocumentPreviewAdaptiveCard({ documentData: parsed });
  }

  const type = typeof candidate.type === 'string' ? candidate.type.toLowerCase() : '';

  if (type !== 'adaptivecard') {
    return null;
  }

  return candidate;
};
