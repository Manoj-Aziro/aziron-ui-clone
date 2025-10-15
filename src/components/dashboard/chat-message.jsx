import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import 'highlight.js/styles/github-dark.css';

import AdaptiveCardHost from '@/components/chat/adaptive-card-host';
import ResumeAdaptiveCard from '@/components/resume/resume-adaptive-card';
import { cn } from '@/lib/utils';
import { parseAdaptiveCardPayload, parseResumeToolPayload } from '@/utils/adaptive-cards';

import { messagePropType } from './prop-types';

function ChatMessage({ message }) {
  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">
          <div className="break-anywhere whitespace-pre-line">{message.content}</div>
        </div>
      </div>
    );
  }

  const resumeToolPayload = !message.error ? parseResumeToolPayload(message.content) : null;
  const adaptiveCardPayload = !message.error && !resumeToolPayload ? parseAdaptiveCardPayload(message.content) : null;
  const showMarkdown = !message.error && !resumeToolPayload && !adaptiveCardPayload;
  const wrapperClass = cn(
    'text-sm',
    resumeToolPayload ? 'w-full max-w-full' : 'max-w-[85%]',
    message.error ? 'rounded-lg bg-destructive/10 px-4 py-2 text-destructive' : 'text-foreground'
  );

  return (
    <div className="flex justify-start">
      <div className={wrapperClass}>
        {message.error ? (
          <span>{message.content}</span>
        ) : resumeToolPayload ? (
          <ResumeAdaptiveCard
            messageId={message.id}
            stage={resumeToolPayload.stage}
            data={resumeToolPayload.data}
          />
        ) : adaptiveCardPayload ? (
          <AdaptiveCardHost payload={adaptiveCardPayload} />
        ) : showMarkdown ? (
          <div className="rounded-2xl border border-border/60 bg-card p-4 dark:border-zinc-800">
            <ReactMarkdown
              className="prose max-w-none text-sm dark:prose-invert"
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[rehypeHighlight]}
            >
              {message.content}
            </ReactMarkdown>
          </div>
        ) : (
          <div className="break-anywhere whitespace-pre-line">{message.content}</div>
        )}
      </div>
    </div>
  );
}

ChatMessage.propTypes = {
  message: messagePropType.isRequired,
};

export default ChatMessage;
