import React from 'react';
import { toast } from 'sonner';
import { extractDocumentData } from './document-data';
import { downloadBlob } from './download-util';
import { getConversationDetail } from '@/services/apiService';
import { normalizeConversationMessages } from './conversation-util';
import { queryClient } from '@/lib/queryUtils';

// ─────────────────────────────────────────────────────────────────────────────
// Message type detection — handles both agent view and dashboard view formats
// ─────────────────────────────────────────────────────────────────────────────

function isUserMessage(msg) {
  return msg?.sender === 'user' || msg?.role === 'user';
}

function isAgentContent(msg) {
  // Matches agent-view (sender:'agent') and dashboard (role:'assistant') messages.
  // Deliberately excludes role:'stream-event' which is handled separately.
  return msg?.sender === 'agent' || msg?.role === 'assistant';
}

function isThinkingEvent(msg) {
  const t = msg?.metadata?.eventType || msg?.metadata?.event_type;
  return t === 'thinking' || t === 'agent_thinking';
}

function isToolStartEvent(msg) {
  const t = msg?.metadata?.eventType || msg?.metadata?.event_type;
  return t === 'tool_execution_start';
}

function isToolCompleteEvent(msg) {
  const t = msg?.metadata?.eventType || msg?.metadata?.event_type;
  return t === 'tool_execution_complete' || msg?.role === 'tool';
}

function isFlowNotification(msg) {
  return msg?.model === 'flow-notification';
}

function isStreamEvent(msg) {
  return msg?.role === 'stream-event';
}

function isFinalResponseEvent(msg) {
  const t = msg?.metadata?.eventType || msg?.metadata?.event_type;
  return t === 'final_response';
}

// Normalized group objects produced by normalizeConversationMessages (history load)
function isReasoningGroup(msg) {
  return msg?.eventType === 'REASONING' || msg?.type === 'REASONING-group';
}

function isToolCallGroup(msg) {
  return msg?.eventType === 'TOOL_CALL' || msg?.type === 'TOOL_CALL-group';
}

// ─────────────────────────────────────────────────────────────────────────────
// Text extraction
// ─────────────────────────────────────────────────────────────────────────────

function getMessageText(msg) {
  if (typeof msg?.data === 'string') return msg.data;
  if (typeof msg?.content === 'string') return msg.content;
  return '';
}

// Strips markdown syntax to produce plain text suitable for PDF <Text> nodes.
function stripMarkdown(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '') // images
    .replace(/```[\w-]*\n?([\s\S]*?)```/g, (_, code) => code.trim()) // fenced code blocks
    .replace(/`([^`\n]+)`/g, '$1') // inline code
    .replace(/^#{1,6}\s+/gm, '') // headings
    .replace(/\*\*\*([^*]+)\*\*\*/g, '$1') // bold+italic ***
    .replace(/___([^_]+)___/g, '$1') // bold+italic ___
    .replace(/\*\*([^*]+)\*\*/g, '$1') // bold **
    .replace(/__([^_\n]+)__/g, '$1') // bold __
    .replace(/\*([^*\n]+)\*/g, '$1') // italic *
    .replace(/_([^_\n]+)_/g, '$1') // italic _
    .replace(/~~([^~]+)~~/g, '$1') // strikethrough
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // links
    .replace(/^\s*>\s?/gm, '') // blockquotes
    .replace(/^[-*_]{3,}\s*$/gm, '') // horizontal rules
    .replace(/^\s*[-*+]\s+/gm, '• ') // unordered lists
    .replace(/\n{3,}/g, '\n\n') // excess blank lines
    .trim();
}

// ─────────────────────────────────────────────────────────────────────────────
// Document data helpers
// ─────────────────────────────────────────────────────────────────────────────

function tryExtractDocument(content) {
  try {
    return extractDocumentData(content);
  } catch {
    return null;
  }
}

function buildDocumentEntry(docData) {
  const meta = docData?.metadata || {};
  return {
    isDocument: true,
    documentTitle: meta.title || meta.filename || meta.author || null,
    documentType: meta.type || null,
    documentTemplate: meta.template || null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Message pair grouping
// ─────────────────────────────────────────────────────────────────────────────

function newMsgPair(userText) {
  return {
    userMessage: userText != null ? { text: userText } : null,
    thinkingEvents: [],
    toolEvents: [],
    flowMessages: [],
    agentMessages: [],
  };
}

/**
 * Groups a flat messages array into message pairs (user question + all agent events/replies).
 * Handles both agent-view format (sender field) and dashboard format (role field).
 * Exported for unit testing.
 */
export function groupIntoMsgPairs(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return [];

  const msgPairs = [];
  let current = null;

  for (const msg of messages) {
    // ── User message → start a new message pair ───────────────────────
    if (isUserMessage(msg)) {
      if (current) msgPairs.push(current);
      current = newMsgPair(getMessageText(msg));
      continue;
    }

    if (!current) current = newMsgPair(null);

    // ── Thinking / reasoning ─────────────────────────────────────────
    if (isThinkingEvent(msg)) {
      const content = stripMarkdown(getMessageText(msg));
      if (content) current.thinkingEvents.push({ content });
      continue;
    }

    // ── Normalized reasoning-group (already grouped by normalizeConversationMessages) ──
    if (isReasoningGroup(msg)) {
      for (const step of msg.eventGroupSteps || []) {
        const content = step.content ? stripMarkdown(String(step.content)) : '';
        if (content) current.thinkingEvents.push({ content });
      }
      continue;
    }

    // ── Tool execution start — no result content, skip ───────────────
    if (isToolStartEvent(msg)) continue;

    // ── Tool execution result ────────────────────────────────────────
    if (isToolCompleteEvent(msg)) {
      const toolName = msg?.metadata?.tool_name || msg?.metadata?.toolName || 'tool';
      const content = getMessageText(msg);
      current.toolEvents.push({ toolName, content });
      continue;
    }

    // ── Normalized tool-call-group (already grouped by normalizeConversationMessages) ──
    if (isToolCallGroup(msg)) {
      for (const step of msg.eventGroupSteps || []) {
        const toolName = step.title?.replace(/\s+executed$/i, '') || 'tool';
        current.toolEvents.push({ toolName, content: step.content || '' });
      }
      continue;
    }

    // ── Flow notifications (intermediate workflow steps) ─────────────
    if (isFlowNotification(msg)) {
      const text = stripMarkdown(getMessageText(msg));
      if (text) current.flowMessages.push({ text });
      continue;
    }

    // ── Dashboard stream-event wrapper: skip unless final_response ───
    if (isStreamEvent(msg)) {
      if (!isFinalResponseEvent(msg)) continue;
      // fall through to agent message handling
    }

    // ── Agent / assistant message (final response) ───────────────────
    if (isAgentContent(msg) || isFinalResponseEvent(msg)) {
      const content = getMessageText(msg);
      if (!content) continue;
      const docData = tryExtractDocument(content);
      if (docData) {
        current.agentMessages.push(buildDocumentEntry(docData));
      } else {
        // Pass raw markdown — the PDF template handles parsing (tables, code blocks, etc.)
        current.agentMessages.push({ text: content });
      }
    }
  }

  if (current) msgPairs.push(current);

  // Filter out pairs with no meaningful content
  return msgPairs.filter(
    (pair) =>
      pair.userMessage?.text ||
      pair.agentMessages.length > 0 ||
      pair.thinkingEvents.length > 0 ||
      pair.toolEvents.length > 0
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PDF generation
// ─────────────────────────────────────────────────────────────────────────────

function buildFileName(prefix, title) {
  const slug =
    (title || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'conversation';
  const date = new Date().toISOString().slice(0, 10);
  return `${prefix}-${slug}-${date}.pdf`;
}

async function generateConversationPdf(conversation, title, agentName) {
  const [{ pdf }, { ConversationPdfTemplate }] = await Promise.all([
    import('@react-pdf/renderer'),
    import('@/templates/conversation/ConversationPdfTemplate'),
  ]);

  const downloadDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const element = React.createElement(ConversationPdfTemplate, {
    conversation,
    title: title || agentName || 'Conversation',
    agentName: agentName || '',
    downloadDate,
  });

  return pdf(element).toBlob();
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

function getFirstUserMessageText(messages) {
  if (!Array.isArray(messages)) return '';
  const first = messages.find(isUserMessage);
  return getMessageText(first) || '';
}

/**
 * Downloads the full conversation as a PDF.
 * Title defaults to the first user message when not provided.
 * @param {Array} messages - Raw messages from Redux (agent or dashboard format)
 * @param {string} [title] - Explicit title; falls back to first user message
 * @param {string} [agentName] - Agent name shown in header
 */
export async function downloadConversation(messages, title, agentName) {
  const conversation = groupIntoMsgPairs(messages);
  if (conversation.length === 0) return;
  const resolvedTitle = title || getFirstUserMessageText(messages) || agentName || 'Conversation';
  const blob = await generateConversationPdf(conversation, resolvedTitle, agentName);
  downloadBlob(blob, buildFileName('conversation', resolvedTitle));
}

/**
 * Downloads the message pair (user question + agent reply + intermediate events)
 * that contains the given agent message.
 * @param {Object} agentMessage - The agent message the user clicked download on
 * @param {Array} allMessages - Full messages array from Redux
 * @param {string} [title] - Label for the PDF
 * @param {string} [agentName]
 */
export async function downloadMsgPair(agentMessage, allMessages, title, agentName) {
  if (!Array.isArray(allMessages) || allMessages.length === 0) return;

  const msgIndex = allMessages.findIndex((m) => m.id === agentMessage?.id);
  if (msgIndex === -1) return;

  // Walk backward to find the preceding user message
  let startIndex = 0;
  for (let i = msgIndex - 1; i >= 0; i--) {
    if (isUserMessage(allMessages[i])) {
      startIndex = i;
      break;
    }
  }

  // Walk forward to the message just before the next user message
  let endIndex = allMessages.length;
  for (let i = msgIndex + 1; i < allMessages.length; i++) {
    if (isUserMessage(allMessages[i])) {
      endIndex = i;
      break;
    }
  }

  const pairMessages = allMessages.slice(startIndex, endIndex);
  const conversation = groupIntoMsgPairs(pairMessages);
  if (conversation.length === 0) return;

  const blob = await generateConversationPdf(conversation, title, agentName);
  downloadBlob(blob, buildFileName('msg-pair', title || agentName));
}

/**
 * Fetches a history conversation by ID and downloads it as a PDF.
 * Does NOT dispatch to Redux — safe to call without changing UI state.
 * @param {Object} historyItem - Item from conversation history list { id, title, agent_id }
 */
export async function downloadHistoryConversation(historyItem) {
  if (!historyItem?.id) return;

  try {
    const response = await getConversationDetail(historyItem.id);
    const conversationData = response?.data ?? response;
    const messages = normalizeConversationMessages(conversationData);

    let agentName = null;
    const agentId = conversationData?.agent_id || historyItem?.agent_id;
    if (agentId) {
      const cachedAgents = queryClient.getQueryData(['agents']);
      if (Array.isArray(cachedAgents)) {
        const agent = cachedAgents.find((a) => a.id === agentId);
        if (agent?.name) agentName = agent.name;
      }
    }

    const conversationTitle = historyItem.title || historyItem.text || 'Conversation';
    await downloadConversation(messages, conversationTitle, agentName || conversationTitle);
  } catch (error) {
    console.error('Failed to download conversation', error);
    toast.error(error?.message || 'Failed to download conversation.');
  }
}
