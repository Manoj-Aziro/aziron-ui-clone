import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useDispatch } from 'react-redux';
import { MessageSquare, SendHorizontal } from 'lucide-react';

import AgentLoadingSvg from '@/assets/svg/agent-loading.svg';
import { ChatStatusAccordion } from '@/components/agent/ChatStatusAccordion';
import { groupImportantEvents } from '@/components/agent/AgentChatSidebar';
import ChatMessageItem from '@/components/chat/ChatMessageItem';
import LoadingMessage from '@/components/LoadingMessage';
import StickToBottom from '@/components/stick-to-bottom';
import { useChatState } from '@/hooks/useChatState';
import { cn } from '@/lib/utils';
import { sendAgentMessage } from '@/redux/thunks/agentMessageThunk';

export default function PolicyAssistantChat({ agent }) {
  const { chatState, actions } = useChatState(agent);
  const dispatch = useDispatch();

  const messages = useMemo(() => chatState?.messages ?? [], [chatState?.messages]);
  const status = chatState?.status ?? 'idle';
  const conversationId = chatState?.conversationId ?? null;

  const groupedMessages = useMemo(() => groupImportantEvents(messages), [messages]);

  const [query, setQuery] = useState('');

  const agentName = agent?.name || 'Assistant';
  const isSending = status === 'loading';
  const userMessageCount = messages.filter((msg) => msg.sender === 'user').length;

  const handleSend = () => {
    const trimmed = query.replace(/[\r\n\t]+/g, ' ').trim();
    if (!trimmed || isSending) return;

    actions.setCurrentQuery({ agentId: agent.id, query: '' });
    setQuery('');

    dispatch(
      sendAgentMessage({
        agentId: agent.id,
        message: trimmed,
        agent,
        conversationId,
        vaultKeys: [],
      })
    );
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  return (
    <StickToBottom className="flex h-full flex-col">
      <style>{`
        .policy-chat-scroll::-webkit-scrollbar {
          width: 6px;
        }
        .policy-chat-scroll::-webkit-scrollbar-track {
          background: transparent;
        }
        .policy-chat-scroll::-webkit-scrollbar-thumb {
          background: transparent;
        }
        .policy-chat-scroll {
          scrollbar-width: thin;
          scrollbar-color: transparent transparent;
        }
      `}</style>
      <StickToBottom.Content
        className={cn(
          'flex-1 overflow-y-auto p-3 dark policy-chat-scroll',
          messages.length === 0 && 'flex flex-col items-center justify-center'
        )}
        status={status}
        messages={messages}
      >
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 text-center text-white/70">
            <MessageSquare className="h-10 w-10 text-white/50" aria-hidden="true" />
            <p className="text-sm font-medium">Ask me anything about your policy</p>
          </div>
        ) : (
          groupedMessages.map((item, index) => {
            if (item.type?.endsWith('-group')) {
              return (
                <div
                  key={item.id}
                  className="flex w-full justify-start animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out"
                >
                  <div className="w-full max-w-full">
                    <ChatStatusAccordion
                      steps={item.eventGroupSteps}
                      eventType={item.eventType}
                      isStreaming={
                        (status === 'loading' || status === 'streaming') &&
                        index >= groupedMessages.length - 2
                      }
                    />
                  </div>
                </div>
              );
            }

            const msg = item;
            return (
              <ChatMessageItem
                key={msg.id}
                message={msg}
                isStreaming={
                  (status === 'loading' || status === 'streaming') &&
                  index === groupedMessages.length - 1
                }
                onDocumentDownload={() => {}}
                onDocumentPreview={() => {}}
                onFileAttachmentClick={() => {}}
                vaultKeys={[]}
                onEdit={() => {}}
                onRetry={() => {}}
                onShare={() => {}}
                allMessages={messages}
                agentName={agentName}
              />
            );
          })
        )}

        {status === 'loading' && (
          <div className="flex w-full justify-start" role="status" aria-live="polite">
            <div className="flex items-center gap-2 text-sm text-white/70">
              <img src={AgentLoadingSvg} alt="Loading" className="h-6 w-6" aria-hidden="true" />
              <span className="font-medium text-white/70">
                <LoadingMessage userMessageCount={userMessageCount} />
              </span>
            </div>
          </div>
        )}
      </StickToBottom.Content>

      <div className="shrink-0 border-t border-white/20 p-3">
        <div
          className="inline-flex w-full items-center gap-2 rounded-2xl border px-3 py-2"
          style={{
            borderColor: 'rgba(255,255,255,0.24)',
            background: 'rgba(255,255,255,0.14)',
          }}
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about your policy..."
            disabled={isSending}
            className="flex-1 bg-transparent text-sm text-white/90 outline-none placeholder:text-white/50"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={!query.trim() || isSending}
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-50"
            aria-label="Send message"
          >
            <SendHorizontal className="size-4" />
          </button>
        </div>
      </div>
    </StickToBottom>
  );
}

PolicyAssistantChat.propTypes = {
  agent: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string,
  }).isRequired,
};
