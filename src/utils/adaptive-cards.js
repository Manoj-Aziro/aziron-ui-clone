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

    // Extract JSON from a fenced code block only if it's explicitly a JSON block
    // and the inner content starts with an AdaptiveCard payload:
    // ```json
    // {
    //   "type": "AdaptiveCard",
    //   ...
    // }
    // ```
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
    } catch (e) {
      const first = stripped.indexOf('{');
      const last = stripped.lastIndexOf('}');
      if (first !== -1 && last !== -1 && last > first) {
        const sub = stripped.slice(first, last + 1);
        try {
          parsed = JSON.parse(sub);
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

  const candidate = isObject(parsed.payload) ? parsed.payload : parsed;
  const type = typeof candidate.type === 'string' ? candidate.type.toLowerCase() : '';

  if (type !== 'adaptivecard') {
    return null;
  }

  return candidate;
};
