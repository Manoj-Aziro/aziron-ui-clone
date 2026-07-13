import { sendMessage as sendSearchMessage } from '@/services/searchService';

/**
 * Prompt enhancement.
 *
 * Reuses the dashboard chat API (`/api/v1/search`, via searchService) in
 * non-streaming mode: it sends the user's draft prompt wrapped in an
 * enhancement instruction plus whatever chat metadata the caller provides, and
 * returns the rewritten prompt text. The single integration point is here — if
 * a dedicated enhancement endpoint ships later, only this file changes.
 */

const ENHANCE_INSTRUCTION = [
  'You are a prompt-improvement assistant.',
  "Rewrite the user's prompt below so it is clearer, more specific, and more",
  'effective for an AI assistant, while preserving the original intent and language.',
  'Return ONLY the improved prompt text — no quotes, preamble, labels, or explanation.',
].join(' ');

const extractContent = (result) =>
  result?.content ??
  result?.message?.content ??
  result?.data?.content ??
  result?.response ??
  (typeof result === 'string' ? result : '');

const cleanEnhanced = (text = '') => {
  let value = String(text).trim();
  // Strip a single layer of wrapping quotes/backticks the model may add.
  const wrapped = ['"', "'", '`'].some((q) => value.startsWith(q) && value.endsWith(q));
  if (wrapped && value.length >= 2) {
    value = value.slice(1, -1).trim();
  }
  return value;
};

// The chat endpoint returns provider/LLM failures as normal message content with
// HTTP 200, so detect that envelope and surface it as an error instead of writing
// it into the composer.
const BACKEND_ERROR_PATTERNS = [
  /personal[_\s-]?assistant error/i,
  /LLM call failed/i,
  /failed to get response from provider/i,
  /authentication failed/i,
  /invalid x-api-key/i,
];

const looksLikeBackendError = (text) => {
  const value = String(text || '').trim();
  // Treat either a leading generic error or any known backend error envelope as
  // a failure. The backend patterns are specific enough to signal an error on
  // their own — several (e.g. "personal_assistant error", "LLM call failed")
  // are returned without a leading "Error:" prefix.
  return (
    /^error[:\s]/i.test(value) || BACKEND_ERROR_PATTERNS.some((pattern) => pattern.test(value))
  );
};

const toReadableError = (text) => {
  let message = String(text || '')
    .trim()
    .replace(/^error:\s*/i, '');
  // Drop the trailing raw JSON payload / request id noise.
  const jsonStart = message.search(/[:-]\s*\{/);
  if (jsonStart !== -1) {
    message = message.slice(0, jsonStart);
  }
  message = message.replace(/\s+/g, ' ').trim();
  return message || 'The selected model returned an error.';
};

/**
 * @param {Object} args
 * @param {string} args.prompt - the user's current draft prompt
 * @param {Object} [args.metadata] - chat metadata (see lib/promptEnhancement parts)
 * @param {AbortSignal} [args.signal]
 * @returns {Promise<string>} the enhanced prompt (falls back to the original)
 */
export async function enhancePrompt({ prompt, metadata = {}, signal } = {}) {
  const draft = (prompt || '').trim();
  if (!draft) {
    return '';
  }

  // `enhancement_context` carries the attached agent/skill context so the rewrite is
  // relevant to how the prompt will be used. It is woven into the instruction message
  // (not forwarded as a raw backend field). When absent, the message is byte-for-byte
  // identical to before.
  const { enhancement_context: enhancementContext, ...restMetadata } = metadata;
  const context = typeof enhancementContext === 'string' ? enhancementContext.trim() : '';
  const contextBlock = context ? `\n\n${context}` : '';

  const payload = {
    ...restMetadata,
    message: `${ENHANCE_INSTRUCTION}${contextBlock}\n\nPrompt to improve:\n"""\n${draft}\n"""`,
    // The chat endpoint streams its response; we collect the final text rather
    // than render it. No conversationId is sent, so the active chat is untouched.
    stream_direct_response: true,
  };

  let streamedContent = '';
  const result = await sendSearchMessage(payload, {
    signal,
    onChunk: (chunk) => {
      if (typeof chunk?.content === 'string') {
        streamedContent = chunk.content;
      }
    },
  });

  const content = extractContent(result) || streamedContent;

  if (looksLikeBackendError(content)) {
    throw new Error(toReadableError(content));
  }

  return cleanEnhanced(content) || draft;
}

export default { enhancePrompt };
