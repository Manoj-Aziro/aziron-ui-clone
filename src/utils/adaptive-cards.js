const isObject = (value) => typeof value === 'object' && value !== null;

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

    // First, try to parse as direct JSON
    try {
      parsed = JSON.parse(trimmed);
    } catch (e) {
      // If direct parsing fails, look for JSON in markdown code blocks
      const codeBlockMatch = trimmed.match(/```json\s*\n([\s\S]*?)\n```/i);
      const candidateText = codeBlockMatch ? codeBlockMatch[1].trim() : trimmed;

      // If we found a json code block, ensure it starts with an AdaptiveCard type.
      if (codeBlockMatch) {
        // Match leading whitespace then { then optional whitespace/newlines then "type" : "AdaptiveCard"
        const startsWithAdaptive = /^\s*\{[\s\S]*?"type"\s*:\s*"AdaptiveCard"/i.test(candidateText);
        if (!startsWithAdaptive) {
          // Not an adaptive card payload, ignore the code block.
          return null;
        }
      }

      // If the candidate is still wrapped in backticks, strip them
      const stripped = candidateText.replace(/^`+|`+$/g, '').trim();

      // Try to parse the stripped candidate as JSON. If that fails, attempt to
      // heuristically extract a JSON object substring (from first '{' to last '}').
      try {
        parsed = JSON.parse(stripped);
      } catch (e2) {
        const first = stripped.indexOf('{');
        const last = stripped.lastIndexOf('}');
        if (first !== -1 && last !== -1 && last > first) {
          const sub = stripped.slice(first, last + 1);
          try {
            parsed = JSON.parse(sub);
          } catch (e3) {
            return null;
          }
        } else {
          return null;
        }
      }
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
        const codeBlockMatch = item.text.match(/```json\s*\n([\s\S]*?)\n```/i);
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

  const candidate = isObject(parsed.payload) ? parsed.payload : parsed;
  const type = typeof candidate.type === 'string' ? candidate.type.toLowerCase() : '';

  if (type !== 'adaptivecard') {
    return null;
  }

  return candidate;
};

/**
 * Parse resume tool payload from backend response
 * Expected format:
 * {
 *   "tool": "resume_formatter",
 *   "stage": "upload" | "display",
 *   "data": { ... resume data ... }
 * }
 */
export const parseResumeToolPayload = (raw) => {
  if (raw === null || raw === undefined) {
    return null;
  }

  let parsed = raw;

  if (typeof raw === 'string') {
    const trimmed = raw.trim();

    if (!trimmed) {
      return null;
    }

    // Try to parse as JSON
    try {
      parsed = JSON.parse(trimmed);
    } catch (e) {
      // If direct parsing fails, look for JSON in markdown code blocks
      const codeBlockMatch = trimmed.match(/```json\s*\n([\s\S]*?)\n```/i);
      if (codeBlockMatch) {
        try {
          parsed = JSON.parse(codeBlockMatch[1].trim());
        } catch (e2) {
          return null;
        }
      } else {
        return null;
      }
    }
  }

  if (!isObject(parsed)) {
    return null;
  }

  // Check if this is a resume tool response
  const tool = typeof parsed.tool === 'string' ? parsed.tool.toLowerCase() : '';
  if (tool !== 'resume_formatter' && tool !== 'resume') {
    return null;
  }

  return {
    stage: parsed.stage || 'upload',
    data: parsed.data || null,
  };
};
