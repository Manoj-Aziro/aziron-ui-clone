const SENSITIVE_KEY_PATTERN =
  /(password|token|secret|api[_-]?key|auth|credential|ssh_config|private[_-]?key)/i;

const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

export const redactExecutionPayload = (payload, key = '') => {
  if (SENSITIVE_KEY_PATTERN.test(key)) {
    return '[redacted]';
  }

  if (Array.isArray(payload)) {
    return payload.map((item) => redactExecutionPayload(item));
  }

  if (isObject(payload)) {
    return Object.entries(payload).reduce((acc, [childKey, childValue]) => {
      acc[childKey] = redactExecutionPayload(childValue, childKey);
      return acc;
    }, {});
  }

  return payload;
};

const tryFormatJsonString = (value) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return value;
  const isJsonLike =
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'));
  if (!isJsonLike) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return JSON.stringify(redactExecutionPayload(parsed), null, 2);
  } catch {
    return null;
  }
};

export const formatExecutionPayload = (payload) => {
  if (payload === undefined) {
    return 'Not available';
  }
  if (payload === null) {
    return 'null';
  }

  if (typeof payload === 'string') {
    const formattedString = tryFormatJsonString(payload);
    return formattedString ?? payload;
  }

  try {
    return JSON.stringify(redactExecutionPayload(payload), null, 2);
  } catch {
    return String(payload);
  }
};

export const toPayloadMarkdown = (payload) => {
  const formatted = formatExecutionPayload(payload);
  return `\`\`\`json\n${formatted}\n\`\`\``;
};

export const toCodeMarkdown = (sourceCode, language) => {
  const resolvedLanguage = typeof language === 'string' ? language.trim() : '';
  const trimmedCode =
    typeof sourceCode === 'string'
      ? sourceCode.replace(/^\n+/, '').replace(/\n+$/, '')
      : sourceCode;
  return `\`\`\`${resolvedLanguage || 'javascript'}\n${trimmedCode}\n\`\`\``;
};

export const extractNodeInputConfigCode = (nodeInput) => {
  if (!nodeInput || typeof nodeInput !== 'object') {
    return { code: '', language: 'code', hasCode: false };
  }

  const code = nodeInput?.node_config?.code;
  const language = nodeInput?.node_config?.language || 'code';
  const hasCode = typeof code === 'string' && code.trim().length > 0;

  return { code, language, hasCode };
};

export const resolveExecutionPayloadSections = ({
  nodeInput,
  nodeOutput,
  isFailed = false,
} = {}) => {
  const hasStreamInput = nodeInput !== undefined;
  const hasStreamOutput =
    (nodeOutput !== undefined && nodeOutput !== null) || (isFailed && hasStreamInput);
  const { code, language, hasCode } = extractNodeInputConfigCode(nodeInput);

  return {
    hasNodeInputCode: hasCode,
    nodeInputConfigCode: code,
    nodeInputCodeLanguage: language,
    hasStreamInput,
    hasStreamOutput,
    resolvedNodeOutput:
      nodeOutput !== undefined && nodeOutput !== null
        ? nodeOutput
        : isFailed
          ? { error: 'Execution failed' }
          : undefined,
    hasExecutionPayload: hasStreamInput || hasStreamOutput,
  };
};

export const PAYLOAD_STREAMDOWN_CLASS =
  'prose prose-sm max-w-none dark:prose-invert flow-builder__payload-wrap stream-code-container';

export const PAYLOAD_STREAMDOWN_CONTROLS = {
  code: true,
  table: false,
  mermaid: false,
};
