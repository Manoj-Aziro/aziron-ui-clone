import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer';
import PropTypes from 'prop-types';
// ?inline embeds the PNG as a base64 data URI so react-pdf can decode it
// without hitting the CDN (same pattern used in professionalDlTemplate.jsx)
import aziroSymbol from '@/assets/png/aziroSymbol.png?inline';

const BRAND_BLUE = '#05339C';
const TEXT_DARK = '#374151';
const TEXT_GRAY = '#6B7280';
const TEXT_LIGHT = '#9CA3AF';
const BORDER_GRAY = '#E5E7EB';

// ─────────────────────────────────────────────────────────────────────────────
// Markdown helpers (rendering-side only — agent content is passed raw)
// ─────────────────────────────────────────────────────────────────────────────

// Removes emoji characters that Helvetica cannot render (causes glyph overlap).
function stripEmoji(text) {
  if (!text || typeof text !== 'string') return text;
  return text
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/[\u{FE00}-\u{FE0F}]/gu, '') // variation selectors
    .replaceAll('\u{200D}', '') // zero-width joiners
    .replace(/[ \t]{2,}/g, ' '); // collapse extra spaces left behind
}

function stripMarkdown(text) {
  if (!text || typeof text !== 'string') return '';
  return stripEmoji(
    text
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '')
      .replace(/```[\w-]*\n?([\s\S]*?)```/g, (_, code) => code.trim())
      .replace(/`([^`\n]+)`/g, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
      .replace(/___([^_]+)___/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_\n]+)__/g, '$1')
      .replace(/\*([^*\n]+)\*/g, '$1')
      .replace(/_([^_\n]+)_/g, '$1')
      .replace(/~~([^~]+)~~/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/^\s*>\s?/gm, '')
      .replace(/^[-*_]{3,}\s*$/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '• ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}

// Strips inline markup from a heading line so only plain bold text is shown.
function stripInlineMarkup(text) {
  return stripEmoji(
    text
      .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
      .replace(/___([^_]+)___/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_\n]+)__/g, '$1')
      .replace(/\*([^*\n]+)\*/g, '$1')
      .replace(/_([^_\n]+)_/g, '$1')
      .replace(/`([^`\n]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .trim()
  );
}

// Strips ANSI escape sequences and other non-printable control characters
// (except \t and \n). Control chars like ESC (0x1B) cause invalid glyph
// measurements in Helvetica, producing the yoga -8.5e+21 coordinate crash.
const ANSI_CSI_PATTERN = /\u001B\[[0-9;]*[A-Za-z]/g;
const ANSI_ESC_PATTERN = /\u001B[^\u005B\u005D]/g;
const CONTROL_CHAR_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function stripControlChars(text) {
  if (!text || typeof text !== 'string') return text;
  return text
    .replace(ANSI_CSI_PATTERN, '') // ANSI CSI escape sequences
    .replace(ANSI_ESC_PATTERN, '') // other ESC sequences
    .replace(CONTROL_CHAR_PATTERN, ''); // remaining control chars
}

// react-pdf measures raw token width before applying word-break rules, so an
// unbroken string long enough to exceed the page width causes yoga to emit an
// -8.5e+21 coordinate that the PDF renderer rejects. We insert explicit newlines
// at maxLen-char boundaries so yoga never sees an oversized token.
function breakLongTokens(text, maxLen = 80) {
  if (!text || typeof text !== 'string') return text;
  return text.replace(/\S+/g, (token) => {
    if (token.length <= maxLen) return token;
    const chunks = [];
    for (let i = 0; i < token.length; i += maxLen) {
      chunks.push(token.slice(i, i + maxLen));
    }
    return chunks.join('\n');
  });
}

function parseCells(row) {
  // Split on | and drop the first and last empty entries
  const parts = row.split('|');
  return parts.slice(1, -1).map((c) => stripEmoji(c.trim()));
}

function isTableRow(line) {
  const t = line.trim();
  // Must start with | and contain at least one more |
  return t.startsWith('|') && t.includes('|', 1);
}

function isSeparatorRow(line) {
  // e.g. |---|---| or |:---|:---:|
  return /^\|[\s:|-]+\|/.test(line.trim());
}

function buildTextSegment(textLines) {
  if (textLines.length === 0) return null;
  const stripped = stripMarkdown(textLines.join('\n'));
  return stripped ? { type: 'text', content: stripped } : null;
}

function parseHeadingLine(line) {
  const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
  if (!headingMatch) return null;

  const content = stripInlineMarkup(headingMatch[2]);
  return content ? { type: 'heading', level: headingMatch[1].length, content } : null;
}

function readCodeBlock(lines, startIndex) {
  const lang = lines[startIndex].trim().replace(/^```/, '').trim();
  let i = startIndex + 1;
  const codeLines = [];

  while (i < lines.length && !lines[i].trim().startsWith('```')) {
    codeLines.push(lines[i]);
    i++;
  }

  const code = codeLines.join('\n');
  return {
    nextIndex: i + 1,
    segment: code.trim() ? { type: 'code', lang, content: code } : null,
  };
}

function isTableStart(lines, index) {
  return isTableRow(lines[index]) && index + 1 < lines.length && isSeparatorRow(lines[index + 1]);
}

function readTableBlock(lines, startIndex) {
  const headers = parseCells(lines[startIndex]);
  const rows = [];
  let i = startIndex + 2;

  while (i < lines.length && isTableRow(lines[i])) {
    rows.push(parseCells(lines[i]));
    i++;
  }

  return {
    nextIndex: i,
    segment: headers.length > 0 ? { type: 'table', headers, rows } : null,
  };
}

/**
 * Splits raw markdown text into typed segments for PDF rendering.
 * Returns: Array<{ type: 'text'|'table'|'code', content?, headers?, rows?, lang? }>
 */
function parseMarkdownContent(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];

  const lines = rawText.split('\n');
  const segments = [];
  let textLines = [];
  let i = 0;

  const flushText = () => {
    const segment = buildTextSegment(textLines);
    if (segment) segments.push(segment);
    textLines = [];
  };

  while (i < lines.length) {
    const line = lines[i];
    const headingSegment = parseHeadingLine(line);

    if (headingSegment) {
      flushText();
      segments.push(headingSegment);
      i++;
      continue;
    }

    if (line.trim().startsWith('```')) {
      flushText();
      const codeBlock = readCodeBlock(lines, i);
      if (codeBlock.segment) segments.push(codeBlock.segment);
      i = codeBlock.nextIndex;
      continue;
    }

    if (isTableStart(lines, i)) {
      flushText();
      const tableBlock = readTableBlock(lines, i);
      if (tableBlock.segment) segments.push(tableBlock.segment);
      i = tableBlock.nextIndex;
      continue;
    }

    textLines.push(line);
    i++;
  }

  flushText();
  return segments;
}

// ─────────────────────────────────────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  page: {
    paddingTop: 44,
    paddingBottom: 44,
    paddingLeft: 50,
    paddingRight: 50,
    fontSize: 10,
    lineHeight: 1.45,
    fontFamily: 'Helvetica',
    backgroundColor: '#ffffff',
    color: TEXT_DARK,
  },
  // ── Header ──────────────────────────────────────────
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: BORDER_GRAY,
    borderBottomStyle: 'solid',
  },
  headerLogo: { width: 30, height: 30, marginRight: 10 },
  headerTitle: { fontSize: 14, fontFamily: 'Helvetica-Bold', color: BRAND_BLUE },
  headerDate: { fontSize: 8, color: TEXT_LIGHT, marginTop: 2 },
  // ── Conversation title (first page, below header) ────
  conversationTitle: {
    fontSize: 10,
    color: TEXT_DARK,
    marginBottom: 16,
  },
  conversationTitleLabel: {
    fontFamily: 'Helvetica-Bold',
  },
  // ── Exchange block ───────────────────────────────────
  msgPair: {
    marginBottom: 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: BORDER_GRAY,
    borderBottomStyle: 'solid',
  },
  msgPairLast: { marginBottom: 0, paddingBottom: 0, borderBottomWidth: 0 },
  // ── User block ───────────────────────────────────────
  userLabel: {
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: TEXT_GRAY,
    letterSpacing: 0.8,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  userBubble: {
    backgroundColor: '#EEF2FF',
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 10,
  },
  userText: { fontSize: 10, color: '#1E3A8A', lineHeight: 1.45, wordBreak: 'break-all' },
  // ── Reasoning block ──────────────────────────────────
  reasoningBlock: {
    borderLeftWidth: 2,
    borderLeftColor: '#D1D5DB',
    borderLeftStyle: 'solid',
    paddingLeft: 8,
    paddingVertical: 5,
    backgroundColor: '#F9FAFB',
    marginBottom: 8,
  },
  reasoningLabel: { fontSize: 7, fontFamily: 'Helvetica-Bold', color: TEXT_GRAY, marginBottom: 3 },
  reasoningText: {
    fontSize: 9,
    color: TEXT_GRAY,
    lineHeight: 1.4,
    fontFamily: 'Helvetica-Oblique',
    wordBreak: 'break-all',
  },
  // ── Tool block ───────────────────────────────────────
  toolBlock: {
    backgroundColor: '#F3F4F6',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginBottom: 8,
  },
  toolLabel: { fontSize: 7, fontFamily: 'Helvetica-Bold', color: TEXT_GRAY, marginBottom: 4 },
  toolText: {
    fontSize: 8,
    color: TEXT_DARK,
    fontFamily: 'Courier',
    lineHeight: 1.3,
    wordBreak: 'break-all',
  },
  // ── Assistant block ──────────────────────────────────
  agentLabel: {
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: TEXT_GRAY,
    letterSpacing: 0.8,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  agentText: { fontSize: 10, color: TEXT_DARK, lineHeight: 1.55, wordBreak: 'break-all' },
  agentHeading1: {
    fontSize: 14,
    fontFamily: 'Helvetica-Bold',
    color: TEXT_DARK,
    lineHeight: 1.4,
    marginTop: 10,
    marginBottom: 4,
  },
  agentHeading2: {
    fontSize: 12,
    fontFamily: 'Helvetica-Bold',
    color: TEXT_DARK,
    lineHeight: 1.4,
    marginTop: 8,
    marginBottom: 3,
  },
  agentHeading3: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    color: TEXT_DARK,
    lineHeight: 1.4,
    marginTop: 6,
    marginBottom: 2,
  },
  // ── Inline code segment ──────────────────────────────
  codeBlock: {
    backgroundColor: '#F3F4F6',
    borderRadius: 3,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginVertical: 4,
  },
  codeText: {
    fontSize: 8,
    fontFamily: 'Courier',
    color: TEXT_DARK,
    lineHeight: 1.3,
    wordBreak: 'break-all',
  },
  // ── Table ────────────────────────────────────────────
  table: {
    marginVertical: 6,
    borderWidth: 1,
    borderColor: BORDER_GRAY,
    borderStyle: 'solid',
    borderRadius: 3,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    borderBottomWidth: 1,
    borderBottomColor: '#D1D5DB',
    borderBottomStyle: 'solid',
  },
  tableDataRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: BORDER_GRAY,
    borderBottomStyle: 'solid',
  },
  tableDataRowLast: { flexDirection: 'row' },
  tableCell: {
    flex: 1,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRightWidth: 1,
    borderRightColor: BORDER_GRAY,
    borderRightStyle: 'solid',
  },
  tableCellLast: { flex: 1, paddingHorizontal: 6, paddingVertical: 4 },
  tableHeaderText: { fontSize: 8, fontFamily: 'Helvetica-Bold', color: TEXT_DARK },
  tableCellText: { fontSize: 8, color: TEXT_DARK, lineHeight: 1.3, wordBreak: 'break-all' },
  // ── Document card ────────────────────────────────────
  documentCard: {
    borderLeftWidth: 3,
    borderLeftColor: '#93C5FD',
    borderLeftStyle: 'solid',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 3,
  },
  documentCardTitle: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    color: BRAND_BLUE,
    marginBottom: 3,
  },
  documentCardMeta: { fontSize: 9, color: TEXT_GRAY, marginBottom: 2 },
  documentCardNote: {
    fontSize: 8,
    color: TEXT_LIGHT,
    fontFamily: 'Helvetica-Oblique',
    marginTop: 4,
  },
  // ── Flow notification ────────────────────────────────
  flowBlock: {
    backgroundColor: '#F0FDF4',
    borderLeftWidth: 2,
    borderLeftColor: '#86EFAC',
    borderLeftStyle: 'solid',
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginBottom: 6,
  },
  flowLabel: { fontSize: 7, fontFamily: 'Helvetica-Bold', color: '#166534', marginBottom: 2 },
  flowText: { fontSize: 9, color: '#166534', lineHeight: 1.4 },
  // ── Page number ──────────────────────────────────────
  pageNumber: { position: 'absolute', bottom: 20, right: 50, fontSize: 8, color: TEXT_LIGHT },
});

// ─────────────────────────────────────────────────────────────────────────────
// Segment renderers
// ─────────────────────────────────────────────────────────────────────────────

function getPdfKeyPart(value) {
  if (value === null || value === undefined || value === '') {
    return 'empty';
  }

  const raw = typeof value === 'string' ? value : (JSON.stringify(value) ?? String(value));
  return raw.replace(/\s+/g, ' ').slice(0, 96) || 'empty';
}

function getUniquePdfKey(prefix, value, keyCounts) {
  const baseKey = `${prefix}-${getPdfKeyPart(value)}`;
  const currentCount = keyCounts.get(baseKey) ?? 0;
  keyCounts.set(baseKey, currentCount + 1);
  return currentCount === 0 ? baseKey : `${baseKey}-${currentCount + 1}`;
}

function getSegmentKey(segment, keyCounts) {
  if (segment.type === 'table') {
    return getUniquePdfKey('table', { headers: segment.headers, rows: segment.rows }, keyCounts);
  }

  return getUniquePdfKey(segment.type, segment.content, keyCounts);
}

function getHeadingStyle(level) {
  if (level === 1) {
    return styles.agentHeading1;
  }

  if (level === 2) {
    return styles.agentHeading2;
  }

  return styles.agentHeading3;
}

function TableBlock({ headers, rows }) {
  const numCols = Math.max(headers.length, ...rows.map((r) => r.length));
  if (numCols === 0) return null;

  // Pad rows/headers to numCols so cells line up
  const pad = (arr) => {
    const copy = [...arr];
    while (copy.length < numCols) copy.push('');
    return copy;
  };

  const paddedHeaders = pad(headers);
  const headerKeyCounts = new Map();
  const rowKeyCounts = new Map();

  return (
    <View style={styles.table}>
      {/* Header row */}
      <View style={styles.tableHeaderRow}>
        {paddedHeaders.map((cell, ci) => {
          const isLast = ci === paddedHeaders.length - 1;
          return (
            <View
              key={getUniquePdfKey('header-cell', cell, headerKeyCounts)}
              style={isLast ? styles.tableCellLast : styles.tableCell}
            >
              <Text style={styles.tableHeaderText}>{breakLongTokens(cell)}</Text>
            </View>
          );
        })}
      </View>
      {/* Data rows */}
      {rows.map((row, ri) => {
        const paddedRow = pad(row);
        const isLastRow = ri === rows.length - 1;
        const cellKeyCounts = new Map();
        return (
          <View
            key={getUniquePdfKey('row', paddedRow, rowKeyCounts)}
            style={isLastRow ? styles.tableDataRowLast : styles.tableDataRow}
          >
            {paddedRow.map((cell, ci) => {
              const isLast = ci === paddedRow.length - 1;
              return (
                <View
                  key={getUniquePdfKey('cell', cell, cellKeyCounts)}
                  style={isLast ? styles.tableCellLast : styles.tableCell}
                >
                  <Text style={styles.tableCellText}>{breakLongTokens(cell)}</Text>
                </View>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}
TableBlock.propTypes = {
  headers: PropTypes.arrayOf(PropTypes.string).isRequired,
  rows: PropTypes.arrayOf(PropTypes.arrayOf(PropTypes.string)).isRequired,
};

/** Renders a list of parsed markdown segments (text / heading / table / code) */
function ContentSegments({ segments, textStyle }) {
  const segmentKeyCounts = new Map();

  return segments.map((seg) => {
    const segmentKey = getSegmentKey(seg, segmentKeyCounts);

    if (seg.type === 'heading') {
      return (
        <Text key={segmentKey} style={getHeadingStyle(seg.level)}>
          {breakLongTokens(seg.content)}
        </Text>
      );
    }
    if (seg.type === 'table') {
      return <TableBlock key={segmentKey} headers={seg.headers} rows={seg.rows} />;
    }
    if (seg.type === 'code') {
      return (
        <View key={segmentKey} style={styles.codeBlock}>
          <Text style={styles.codeText}>{breakLongTokens(seg.content, 60)}</Text>
        </View>
      );
    }
    // text segment
    return (
      <Text key={segmentKey} style={textStyle}>
        {breakLongTokens(seg.content)}
      </Text>
    );
  });
}
ContentSegments.propTypes = {
  segments: PropTypes.array.isRequired,
  textStyle: PropTypes.object,
};

// ─────────────────────────────────────────────────────────────────────────────
// Block components
// ─────────────────────────────────────────────────────────────────────────────

function UserBlock({ text }) {
  return (
    <View>
      <Text style={styles.userLabel}>User</Text>
      <View style={styles.userBubble}>
        <Text style={styles.userText}>{breakLongTokens(stripMarkdown(text || ''))}</Text>
      </View>
    </View>
  );
}
UserBlock.propTypes = { text: PropTypes.string };

function ReasoningBlock({ events }) {
  if (!events || events.length === 0) return null;
  const combined = events
    .map((e) => (typeof e.content === 'string' ? e.content : ''))
    .filter(Boolean)
    .join('\n\n');
  if (!combined) return null;
  return (
    <View style={styles.reasoningBlock}>
      <Text style={styles.reasoningLabel}>REASONING</Text>
      <Text style={styles.reasoningText}>{breakLongTokens(combined)}</Text>
    </View>
  );
}
ReasoningBlock.propTypes = {
  events: PropTypes.arrayOf(PropTypes.shape({ content: PropTypes.string })),
};

const TOOL_CONTENT_LIMIT = 2000;

function ToolBlock({ events }) {
  if (!events || events.length === 0) return null;
  const eventKeyCounts = new Map();

  return events.map((evt) => {
    const raw =
      typeof evt.content === 'string' ? evt.content : JSON.stringify(evt.content ?? '', null, 2);

    const cleaned = stripControlChars(
      raw
        .replace(/^```[\w-]*\n?/, '')
        .replace(/\n?```$/, '')
        .trim()
    );

    const display =
      cleaned.length > TOOL_CONTENT_LIMIT
        ? cleaned.slice(0, TOOL_CONTENT_LIMIT) + '\n… (truncated)'
        : cleaned;

    return (
      <View
        key={getUniquePdfKey('tool', `${evt.toolName || 'tool'}-${display}`, eventKeyCounts)}
        style={styles.toolBlock}
      >
        <Text style={styles.toolLabel}>TOOL: {evt.toolName || 'tool'}</Text>
        <Text style={styles.toolText}>{breakLongTokens(display, 60)}</Text>
      </View>
    );
  });
}
ToolBlock.propTypes = {
  events: PropTypes.arrayOf(
    PropTypes.shape({ toolName: PropTypes.string, content: PropTypes.string })
  ),
};

function FlowNotificationBlock({ messages }) {
  if (!messages || messages.length === 0) return null;
  const messageKeyCounts = new Map();

  return messages.map((msg) => (
    <View
      key={getUniquePdfKey('flow-message', msg.text, messageKeyCounts)}
      style={styles.flowBlock}
    >
      <Text style={styles.flowLabel}>FLOW UPDATE</Text>
      <Text style={styles.flowText}>{breakLongTokens(msg.text || '')}</Text>
    </View>
  ));
}
FlowNotificationBlock.propTypes = {
  messages: PropTypes.arrayOf(PropTypes.shape({ text: PropTypes.string })),
};

function AgentBlock({ messages }) {
  if (!messages || messages.length === 0) return null;
  const messageKeyCounts = new Map();

  return (
    <View>
      {messages.map((msg, i) => {
        const messageKey = getUniquePdfKey(
          'agent-message',
          msg.isDocument
            ? {
                documentTemplate: msg.documentTemplate,
                documentTitle: msg.documentTitle,
                documentType: msg.documentType,
              }
            : msg.text,
          messageKeyCounts
        );

        if (msg.isDocument) {
          return (
            <View key={messageKey} style={styles.documentCard}>
              <Text style={styles.documentCardTitle}>Document Generated</Text>
              {msg.documentTitle ? (
                <Text style={styles.documentCardMeta}>{msg.documentTitle}</Text>
              ) : null}
              {msg.documentType ? (
                <Text style={styles.documentCardMeta}>
                  {'Type: '}
                  {msg.documentType}
                  {msg.documentTemplate ? ` · Template: ${msg.documentTemplate}` : ''}
                </Text>
              ) : null}
              <Text style={styles.documentCardNote}>
                Open in the application to view or download this document.
              </Text>
            </View>
          );
        }

        // Parse raw markdown into segments so tables and code blocks render properly
        const segments = parseMarkdownContent(msg.text || '');
        if (segments.length === 0) return null;

        return (
          <View key={messageKey} style={i > 0 ? { marginTop: 6 } : undefined}>
            <ContentSegments segments={segments} textStyle={styles.agentText} />
          </View>
        );
      })}
    </View>
  );
}
AgentBlock.propTypes = {
  messages: PropTypes.arrayOf(
    PropTypes.shape({
      text: PropTypes.string,
      isDocument: PropTypes.bool,
      documentTitle: PropTypes.string,
      documentType: PropTypes.string,
      documentTemplate: PropTypes.string,
    })
  ),
};

// ─────────────────────────────────────────────────────────────────────────────
// Main template
// ─────────────────────────────────────────────────────────────────────────────

export function ConversationPdfTemplate({ conversation, title, agentName, downloadDate }) {
  const headerTitle = agentName || 'Conversation';
  const safeConversation = Array.isArray(conversation) ? conversation : [];
  const conversationKeyCounts = new Map();

  return (
    <Document title={headerTitle} author="Aziron">
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.header} fixed>
          <Image src={aziroSymbol} style={styles.headerLogo} />
          <View>
            <Text style={styles.headerTitle}>{headerTitle}</Text>
            <Text style={styles.headerDate}>Downloaded: {downloadDate}</Text>
          </View>
        </View>

        {/* Conversation title */}
        {title ? (
          <Text style={styles.conversationTitle}>
            <Text style={styles.conversationTitleLabel}>Conversation title: </Text>
            {title}
          </Text>
        ) : null}

        {/* Message pairs */}
        {safeConversation.map((msgPair, i) => {
          const isLast = i === safeConversation.length - 1;
          return (
            <View
              key={getUniquePdfKey('message-pair', msgPair, conversationKeyCounts)}
              style={isLast ? styles.msgPairLast : styles.msgPair}
            >
              {msgPair.userMessage && <UserBlock text={msgPair.userMessage.text} />}
              <Text style={styles.agentLabel}>Assistant</Text>
              <ReasoningBlock events={msgPair.thinkingEvents} />
              <ToolBlock events={msgPair.toolEvents} />
              <FlowNotificationBlock messages={msgPair.flowMessages} />
              <AgentBlock messages={msgPair.agentMessages} />
            </View>
          );
        })}

        {/* Page number */}
        <Text
          style={styles.pageNumber}
          render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
          fixed
        />
      </Page>
    </Document>
  );
}

ConversationPdfTemplate.propTypes = {
  conversation: PropTypes.arrayOf(
    PropTypes.shape({
      userMessage: PropTypes.shape({ text: PropTypes.string }),
      thinkingEvents: PropTypes.arrayOf(PropTypes.shape({ content: PropTypes.string })),
      toolEvents: PropTypes.arrayOf(
        PropTypes.shape({ toolName: PropTypes.string, content: PropTypes.string })
      ),
      flowMessages: PropTypes.arrayOf(PropTypes.shape({ text: PropTypes.string })),
      agentMessages: PropTypes.arrayOf(
        PropTypes.shape({
          text: PropTypes.string,
          isDocument: PropTypes.bool,
          documentTitle: PropTypes.string,
          documentType: PropTypes.string,
          documentTemplate: PropTypes.string,
        })
      ),
    })
  ).isRequired,
  title: PropTypes.string,
  agentName: PropTypes.string,
  downloadDate: PropTypes.string.isRequired,
};

export default ConversationPdfTemplate;
