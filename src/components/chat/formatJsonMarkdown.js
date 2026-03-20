const JSON_CODE_BLOCK_REGEX = /```(?:json|application\/json)\s*([\s\S]*?)```/gi;

const tryParseJson = (value) => {
  if (typeof value !== 'string') {
    return null;
  }

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const formatJsonPayload = (value) => {
  const parsed = tryParseJson(value);
  if (parsed === null || typeof parsed !== 'object') {
    return null;
  }

  return JSON.stringify(parsed, null, 2);
};

export const formatJsonMarkdown = (content) => {
  if (typeof content !== 'string' || !content.trim()) {
    return content;
  }

  let didFormatCodeBlock = false;
  const formattedCodeBlocks = content.replace(JSON_CODE_BLOCK_REGEX, (match, jsonPayload) => {
    const formattedJson = formatJsonPayload(jsonPayload.trim());
    if (!formattedJson) {
      return match;
    }

    didFormatCodeBlock = true;
    return `\`\`\`json\n${formattedJson}\n\`\`\``;
  });

  if (didFormatCodeBlock) {
    return formattedCodeBlocks;
  }

  const trimmed = content.trim();
  const formattedJson = formatJsonPayload(trimmed);
  if (!formattedJson) {
    return content;
  }

  return `\`\`\`json\n${formattedJson}\n\`\`\``;
};

export default formatJsonMarkdown;
