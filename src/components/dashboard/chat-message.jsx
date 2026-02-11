import PropTypes from 'prop-types';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import { BrainCircuit, CheckCircle2, Loader2, Search, Wrench } from 'lucide-react';

import { cn } from '@/lib/utils';
import DocumentPreview from '@/components/chat/DocumentPreview';
import { extractDocumentData } from '@/utils/document-data';
import { downloadPdf } from '@/utils/download-util';

import { messagePropType } from './prop-types';

const MESSAGE_ROLE = { USER: 'user', ASSISTANT: 'assistant' };

const CHAT_EVENT_META = {
  agent_thinking: { label: 'Agent thinking', icon: BrainCircuit, tone: 'working' },
  tool_start: { label: 'Tool running', icon: Wrench, tone: 'working' },
  tool_execution_start: { label: 'Tool running', icon: Wrench, tone: 'working' },
  tool_complete: { label: 'Tool completed', icon: CheckCircle2, tone: 'success' },
  tool_execution_complete: { label: 'Tool completed', icon: CheckCircle2, tone: 'success' },
  vector_search_start: { label: 'Knowledge search', icon: Search, tone: 'working' },
  vector_search_progress: { label: 'Knowledge search', icon: Search, tone: 'working' },
  vector_search_complete: {
    label: 'Knowledge search completed',
    icon: CheckCircle2,
    tone: 'success',
  },
};

const EVENT_TONE_CLASS = {
  working: 'border-blue-500/25 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  success: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  neutral: 'border-border/70 bg-muted/30 text-foreground',
};

const UserMessage = ({ content }) => (
  <div className="flex justify-end">
    <div className="max-w-[80%] rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">
      <div className="break-anywhere whitespace-pre-line">{content}</div>
    </div>
  </div>
);

UserMessage.propTypes = {
  content: PropTypes.string.isRequired,
};

const ErrorMessage = ({ content }) => (
  <div className="rounded-lg bg-destructive/10 px-4 py-2 text-destructive">
    <span>{content}</span>
  </div>
);

ErrorMessage.propTypes = {
  content: PropTypes.string.isRequired,
};

function EventStatusCard({ content, eventType, progressPct }) {
  const eventMeta = CHAT_EVENT_META[eventType] || {
    label: 'Agent update',
    icon: Search,
    tone: 'neutral',
  };
  const Icon = eventMeta.icon;
  const progress = Number.isFinite(progressPct) ? Math.max(0, Math.min(progressPct, 100)) : null;

  return (
    <div
      className={cn(
        'chat-event rounded-xl border px-3 py-2.5 text-xs',
        EVENT_TONE_CLASS[eventMeta.tone]
      )}
    >
      <div className="flex items-center gap-2">
        <Icon className={cn('h-4 w-4', eventMeta.tone === 'working' && 'animate-spin')} />
        <span className="font-medium">{eventMeta.label}</span>
      </div>
      {content ? <p className="mt-2 whitespace-pre-wrap break-anywhere">{content}</p> : null}
      {progress !== null ? (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-background/60">
          <div className="h-full rounded bg-current/70" style={{ width: `${progress}%` }} />
        </div>
      ) : null}
    </div>
  );
}

EventStatusCard.propTypes = {
  content: PropTypes.string,
  eventType: PropTypes.string,
  progressPct: PropTypes.number,
};

function AssistantMessageBody({ content, metadata }) {
  const safeContent = typeof content === 'string' ? content : String(content ?? '');
  const eventType = metadata?.eventType;

  if (eventType) {
    return (
      <EventStatusCard
        content={safeContent}
        eventType={eventType}
        progressPct={metadata?.progressPct}
      />
    );
  }

  return (
    <div>
      {metadata?.streaming ? (
        <span className="mb-2 inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/30 px-2 py-0.5 text-[11px] text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" />
          Streaming
        </span>
      ) : null}
      <div className="chat-md text-sm">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeHighlight]}
          components={{
            a: ({ href, children }) => (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-az-primary underline decoration-az-primary/40 underline-offset-2"
              >
                {children}
              </a>
            ),
          }}
        >
          {safeContent}
        </ReactMarkdown>
      </div>
    </div>
  );
}

AssistantMessageBody.propTypes = {
  content: PropTypes.string,
  metadata: PropTypes.object,
};

const MarkdownMessage = ({ content, metadata }) => (
  <div className="rounded-2xl border border-border/60 bg-card p-4 dark:border-zinc-800">
    <AssistantMessageBody content={content} metadata={metadata} />
  </div>
);

MarkdownMessage.propTypes = {
  content: PropTypes.string.isRequired,
  metadata: PropTypes.object,
};

function ChatMessage({ message }) {
  const isUser = message.role === MESSAGE_ROLE.USER;

  if (isUser) {
    return <UserMessage content={message.content} />;
  }

  const documentData = !message.error ? extractDocumentData(message.content) : null;

  const handleDownload = async () => {
    if (!documentData) return;

    try {
      const documentType = documentData.metadata?.type || 'resume';
      const documentTemplate = documentData.metadata?.template || 'professional';

      await downloadPdf(
        documentData.data || documentData,
        documentType,
        documentTemplate,
        documentData.name
      );
    } catch (error) {
      console.error('Failed to download document:', error);
    }
  };

  const wrapperClass = cn(
    'text-sm max-w-[85%] overflow-hidden',
    message.error && 'rounded-lg bg-destructive/10 px-4 py-2 text-destructive',
    !message.error && 'text-foreground'
  );

  return (
    <div className="flex justify-start">
      <div className={wrapperClass}>
        {message.error ? (
          <ErrorMessage content={message.content} />
        ) : documentData ? (
          <DocumentPreview documentData={documentData} onDownload={handleDownload} />
        ) : (
          <MarkdownMessage content={message.content} metadata={message.metadata} />
        )}
      </div>
    </div>
  );
}

ChatMessage.propTypes = {
  message: messagePropType.isRequired,
};

export default ChatMessage;
