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
  headerLogo: {
    width: 30,
    height: 30,
    marginRight: 10,
  },
  headerTitle: {
    fontSize: 14,
    fontFamily: 'Helvetica-Bold',
    color: BRAND_BLUE,
  },
  headerDate: {
    fontSize: 8,
    color: TEXT_LIGHT,
    marginTop: 2,
  },
  // ── Exchange block ───────────────────────────────────
  exchange: {
    marginBottom: 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: BORDER_GRAY,
    borderBottomStyle: 'solid',
  },
  exchangeLast: {
    marginBottom: 0,
    paddingBottom: 0,
    borderBottomWidth: 0,
  },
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
  userText: {
    fontSize: 10,
    color: '#1E3A8A',
    lineHeight: 1.45,
  },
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
  reasoningLabel: {
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: TEXT_GRAY,
    marginBottom: 3,
  },
  reasoningText: {
    fontSize: 9,
    color: TEXT_GRAY,
    lineHeight: 1.4,
    fontFamily: 'Helvetica-Oblique',
  },
  // ── Tool block ───────────────────────────────────────
  toolBlock: {
    backgroundColor: '#F3F4F6',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginBottom: 8,
  },
  toolLabel: {
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: TEXT_GRAY,
    marginBottom: 4,
  },
  toolText: {
    fontSize: 8,
    color: TEXT_DARK,
    fontFamily: 'Courier',
    lineHeight: 1.3,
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
  agentText: {
    fontSize: 10,
    color: TEXT_DARK,
    lineHeight: 1.55,
  },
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
  documentCardMeta: {
    fontSize: 9,
    color: TEXT_GRAY,
    marginBottom: 2,
  },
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
  flowLabel: {
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: '#166534',
    marginBottom: 2,
  },
  flowText: {
    fontSize: 9,
    color: '#166534',
    lineHeight: 1.4,
  },
  // ── Page number ──────────────────────────────────────
  pageNumber: {
    position: 'absolute',
    bottom: 20,
    right: 50,
    fontSize: 8,
    color: TEXT_LIGHT,
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────────────────────

function UserBlock({ text }) {
  return (
    <View>
      <Text style={styles.userLabel}>User</Text>
      <View style={styles.userBubble}>
        <Text style={styles.userText}>{text || ''}</Text>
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
      <Text style={styles.reasoningText}>{combined}</Text>
    </View>
  );
}
ReasoningBlock.propTypes = {
  events: PropTypes.arrayOf(PropTypes.shape({ content: PropTypes.string })),
};

function ToolBlock({ events }) {
  if (!events || events.length === 0) return null;
  return events.map((evt, i) => {
    const raw =
      typeof evt.content === 'string' ? evt.content : JSON.stringify(evt.content ?? '', null, 2);
    const display = raw.length > 2000 ? raw.slice(0, 2000) + '\n… (truncated)' : raw;
    return (
      <View key={i} style={styles.toolBlock}>
        <Text style={styles.toolLabel}>TOOL: {evt.toolName || 'tool'}</Text>
        <Text style={styles.toolText}>{display}</Text>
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
  return messages.map((msg, i) => (
    <View key={i} style={styles.flowBlock}>
      <Text style={styles.flowLabel}>FLOW UPDATE</Text>
      <Text style={styles.flowText}>{msg.text || ''}</Text>
    </View>
  ));
}
FlowNotificationBlock.propTypes = {
  messages: PropTypes.arrayOf(PropTypes.shape({ text: PropTypes.string })),
};

function AgentBlock({ messages }) {
  if (!messages || messages.length === 0) return null;
  return (
    <View>
      <Text style={styles.agentLabel}>Assistant</Text>
      {messages.map((msg, i) => {
        if (msg.isDocument) {
          return (
            <View key={i} style={styles.documentCard}>
              <Text style={styles.documentCardTitle}>Document Generated</Text>
              {msg.documentTitle ? (
                <Text style={styles.documentCardMeta}>{msg.documentTitle}</Text>
              ) : null}
              {msg.documentType ? (
                <Text style={styles.documentCardMeta}>
                  Type: {msg.documentType}
                  {msg.documentTemplate ? ` · Template: ${msg.documentTemplate}` : ''}
                </Text>
              ) : null}
              <Text style={styles.documentCardNote}>
                Open in the application to view or download this document.
              </Text>
            </View>
          );
        }
        return (
          <Text key={i} style={[styles.agentText, i > 0 && { marginTop: 6 }]}>
            {msg.text || ''}
          </Text>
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

export function ConversationPdfTemplate({ exchanges, title, agentName, downloadDate }) {
  const docTitle = title || agentName || 'Conversation';
  const safeExchanges = Array.isArray(exchanges) ? exchanges : [];

  return (
    <Document title={docTitle} author="Aziron">
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.header} fixed>
          <Image src={aziroSymbol} style={styles.headerLogo} />
          <View>
            <Text style={styles.headerTitle}>{docTitle}</Text>
            <Text style={styles.headerDate}>Downloaded: {downloadDate}</Text>
          </View>
        </View>

        {/* Message exchanges */}
        {safeExchanges.map((exchange, i) => {
          const isLast = i === safeExchanges.length - 1;
          return (
            <View key={i} style={isLast ? styles.exchangeLast : styles.exchange}>
              {exchange.userMessage && <UserBlock text={exchange.userMessage.text} />}
              <ReasoningBlock events={exchange.thinkingEvents} />
              <ToolBlock events={exchange.toolEvents} />
              <FlowNotificationBlock messages={exchange.flowMessages} />
              <AgentBlock messages={exchange.agentMessages} />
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
  exchanges: PropTypes.arrayOf(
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
