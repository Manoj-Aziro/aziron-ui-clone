import PropTypes from 'prop-types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';

import {
  BookOpen,
  Building2,
  ChevronDown,
  Code2,
  Loader2,
  Paperclip,
  Search,
  Send,
  Sparkles,
  ListChecks,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import 'highlight.js/styles/github-dark.css';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Textarea } from '@/components/ui/textarea';
import cityIllustration from '@/assets/svg/city.svg';
import {
  DASHBOARD_CHAT_STORAGE_KEY,
  hydrateFromStorage,
  sendDashboardMessage,
  setActiveConversation,
} from '@/redux/slices/dashboardChatSlice';
import AdaptiveCardHost from '@/components/chat/adaptive-card-host';
import { parseAdaptiveCardPayload } from '@/utils/adaptive-cards';
import { cn } from '@/lib/utils';

const quickActions = [
  { label: 'Code', icon: Code2 },
  { label: 'Learn', icon: BookOpen },
  { label: 'Prepare', icon: ListChecks },
  { label: 'Research', icon: Search },
  { label: 'Summarise', icon: Sparkles },
];

const modelOptions = [
  { value: 'gpt-4-0', label: 'GPT 4.0' },
  { value: 'gpt-4-1', label: 'GPT 4.1' },
  { value: 'gpt-4o-mini', label: 'GPT 4o mini' },
];

const orgOptions = [
  { value: 'company', label: 'Company' },
  { value: 'team', label: 'Team' },
  { value: 'personal', label: 'Personal' },
];

const createConversationId = () => {
  const cryptoInstance =
    typeof globalThis !== 'undefined' && globalThis.crypto ? globalThis.crypto : undefined;
  return cryptoInstance?.randomUUID
    ? cryptoInstance.randomUUID()
    : `conv_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
};

const messagePropType = PropTypes.shape({
  id: PropTypes.string,
  role: PropTypes.oneOf(['user', 'assistant']).isRequired,
  content: PropTypes.string.isRequired,
  error: PropTypes.bool,
  metadata: PropTypes.object,
});

const conversationPropType = PropTypes.shape({
  id: PropTypes.string,
  messages: PropTypes.arrayOf(messagePropType).isRequired,
  status: PropTypes.string,
});

function ChatMessage({ message }) {
  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">
          <div className="whitespace-pre-line">{message.content}</div>
        </div>
      </div>
    );
  }

  const adaptiveCardPayload = !message.error ? parseAdaptiveCardPayload(message.content) : null;
  const showMarkdown = !message.error && !adaptiveCardPayload;
  const wrapperClass = cn(
    'max-w-[85%] text-sm',
    message.error ? 'rounded-lg bg-destructive/10 px-4 py-2 text-destructive' : 'text-foreground'
  );

  return (
    <div className="flex justify-start">
      <div className={wrapperClass}>
        {message.error ? (
          <span>{message.content}</span>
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
          <span>{message.content}</span>
        )}
      </div>
    </div>
  );
}

function LandingView({
  inputValue,
  onInputChange,
  onSubmit,
  onKeyDown,
  isSubmitting,
  selectedModel,
  onSelectModel,
  selectedOrg,
  onSelectOrg,
}) {
  const selectedModelLabel = modelOptions.find((option) => option.value === selectedModel)?.label;
  const selectedOrgLabel = orgOptions.find((option) => option.value === selectedOrg)?.label;

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center px-4 py-6 lg:px-8">
      <div className="mt-36 flex w-full max-w-4xl flex-col items-center gap-8 text-center">
        <div className="space-y-6">
          <h1 className="text-3xl text-foreground">
            Good Day! Ready to help you do your best work!
          </h1>
        </div>

        <form onSubmit={onSubmit} className="w-full max-w-2xl">
          <div className="relative rounded-2xl gradient-border-ring bg-background/50 p-4 backdrop-blur-sm">
            <Textarea
              value={inputValue}
              onChange={onInputChange}
              onKeyDown={onKeyDown}
              placeholder="Hi there! I'm your internal AI assistant. How can I make your day easier?"
              rows={3}
              className="min-h-[3.5rem] max-h-32 overflow-y-auto resize-none border-0 bg-transparent text-base placeholder:text-xs placeholder:text-muted-foreground shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 md:placeholder:text-base"
            />

            <div className="mt-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1 text-sm font-normal shadow-none hover:bg-background"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>{selectedModelLabel}</span>
                      <ChevronDown className="h-3 w-3" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuRadioGroup value={selectedModel} onValueChange={onSelectModel}>
                      {modelOptions.map((option) => (
                        <DropdownMenuRadioItem key={option.value} value={option.value}>
                          {option.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1 text-sm font-normal shadow-none hover:bg-background"
                    >
                      <Building2 className="h-3 w-3" />
                      <span>{selectedOrgLabel}</span>
                      <ChevronDown className="h-3 w-3" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuRadioGroup value={selectedOrg} onValueChange={onSelectOrg}>
                      {orgOptions.map((option) => (
                        <DropdownMenuRadioItem key={option.value} value={option.value}>
                          {option.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" type="button" className="h-8 w-8">
                  <Paperclip className="h-4 w-4" />
                </Button>
                <Button
                  type="submit"
                  className="h-8 w-8 rounded-full bg-[#4468AE] p-0 text-background hover:bg-[#4468AE]/90"
                  disabled={isSubmitting || !inputValue.trim()}
                >
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {quickActions.map((action) => (
            <Button
              key={action.label}
              variant="outline"
              className="flex items-center gap-2 rounded-full border-border bg-background/50 px-4 py-2 hover:bg-background/80"
            >
              <action.icon className="h-4 w-4" />
              {action.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-0 left-0 right-0 flex w-full justify-center">
        <div className="w-full">
          <img src={cityIllustration} alt="City skyline" className="h-auto w-full opacity-70" />
        </div>
      </div>
    </div>
  );
}

ChatMessage.propTypes = {
  message: messagePropType.isRequired,
};

function ChatView({ 
  conversation, 
  inputValue, 
  onInputChange, 
  onSubmit, 
  isSubmitting,
  selectedModel,
  onSelectModel,
  selectedOrg,
  onSelectOrg 
}) {
  const endRef = useRef(null);

  useEffect(() => {
    if (endRef.current) {
      endRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [conversation.messages.length]);

  const handleKeyDown = useCallback(
    (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        onSubmit(event);
      }
    },
    [onSubmit]
  );

  return (
    <div className="flex h-full min-h-[calc(100vh-4rem)] flex-col">
      <div className="flex-1 overflow-y-auto px-4 py-6 lg:px-8">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
          {conversation.messages.map((message) => (
            <ChatMessage key={message.id} message={message} />
          ))}
          <div ref={endRef} />
        </div>
      </div>

      <div className="sticky bottom-0 border-t bg-background/95 px-4 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto w-full max-w-3xl">
          <form onSubmit={onSubmit}>
            <div className="relative rounded-2xl border border-border bg-background/50 p-4 backdrop-blur-sm">
              <Textarea
                value={inputValue}
                onChange={onInputChange}
                onKeyDown={handleKeyDown}
                placeholder="Type your next message..."
                rows={2}
                className="min-h-[3.5rem] max-h-32 overflow-y-auto resize-none border-0 bg-transparent text-base placeholder:text-xs placeholder:text-muted-foreground shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 md:placeholder:text-base"
              />

              <div className="mt-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        className="flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1 text-sm font-normal shadow-none hover:bg-background"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>{modelOptions.find((option) => option.value === selectedModel)?.label}</span>
                        <ChevronDown className="h-3 w-3" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuRadioGroup value={selectedModel} onValueChange={onSelectModel}>
                        {modelOptions.map((option) => (
                          <DropdownMenuRadioItem key={option.value} value={option.value}>
                            {option.label}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        className="flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1 text-sm font-normal shadow-none hover:bg-background"
                      >
                        <Building2 className="h-3 w-3" />
                        <span>{orgOptions.find((option) => option.value === selectedOrg)?.label}</span>
                        <ChevronDown className="h-3 w-3" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuRadioGroup value={selectedOrg} onValueChange={onSelectOrg}>
                        {orgOptions.map((option) => (
                          <DropdownMenuRadioItem key={option.value} value={option.value}>
                            {option.label}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <Button variant="ghost" size="icon" type="button" className="h-8 w-8">
                    <Paperclip className="h-4 w-4" />
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="submit"
                    className="h-8 w-8 rounded-full bg-[#4468AE] p-0 text-background hover:bg-[#4468AE]/90"
                    disabled={isSubmitting || !inputValue.trim()}
                  >
                    {isSubmitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

LandingView.propTypes = {
  inputValue: PropTypes.string.isRequired,
  onInputChange: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
  onKeyDown: PropTypes.func,
  isSubmitting: PropTypes.bool.isRequired,
  selectedModel: PropTypes.string.isRequired,
  onSelectModel: PropTypes.func.isRequired,
  selectedOrg: PropTypes.string.isRequired,
  onSelectOrg: PropTypes.func.isRequired,
};

LandingView.defaultProps = {
  onKeyDown: undefined,
};

ChatView.propTypes = {
  conversation: conversationPropType.isRequired,
  inputValue: PropTypes.string.isRequired,
  onInputChange: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
  isSubmitting: PropTypes.bool.isRequired,
  selectedModel: PropTypes.string.isRequired,
  onSelectModel: PropTypes.func.isRequired,
  selectedOrg: PropTypes.string.isRequired,
  onSelectOrg: PropTypes.func.isRequired,
};

export default function Dashboard() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { conversationId: routeConversationId } = useParams();

  const [inputValue, setInputValue] = useState('');
  const [selectedModel, setSelectedModel] = useState(modelOptions[0].value);
  const [selectedOrg, setSelectedOrg] = useState(orgOptions[0].value);
  const [hasHydrated, setHasHydrated] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const { conversations, conversationOrder, activeConversationId } = useSelector(
    (state) => state.dashboardChat
  );

  const conversation = useMemo(
    () => (routeConversationId ? conversations[routeConversationId] : null),
    [conversations, routeConversationId]
  );

  const isSubmitting = isSending || conversation?.status === 'loading';
  const hasConversation = Boolean(routeConversationId && conversation);

  useEffect(() => {
    if (typeof window === 'undefined' || hasHydrated) {
      return;
    }

    try {
      const stored = window.localStorage.getItem(DASHBOARD_CHAT_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        dispatch(hydrateFromStorage(parsed));
      } else {
        dispatch(hydrateFromStorage(undefined));
      }
    } catch (error) {
      if (typeof globalThis !== 'undefined' && globalThis.console?.error) {
        globalThis.console.error('Failed to restore dashboard chat state:', error);
      }
      dispatch(hydrateFromStorage(undefined));
    } finally {
      setHasHydrated(true);
    }
  }, [dispatch, hasHydrated]);

  useEffect(() => {
    if (!hasHydrated || typeof window === 'undefined') {
      return;
    }

    const payload = JSON.stringify({
      conversations,
      conversationOrder,
      activeConversationId,
    });

    window.localStorage.setItem(DASHBOARD_CHAT_STORAGE_KEY, payload);
  }, [conversations, conversationOrder, activeConversationId, hasHydrated]);

  useEffect(() => {
    if (!hasHydrated) {
      return;
    }

    if (routeConversationId) {
      if (!conversations[routeConversationId]) {
        navigate('/dashboard', { replace: true });
        return;
      }
      dispatch(setActiveConversation(routeConversationId));
    } else {
      dispatch(setActiveConversation(null));
    }
  }, [routeConversationId, conversations, dispatch, navigate, hasHydrated]);

  const handleInputChange = useCallback((event) => {
    setInputValue(event.target.value);
  }, []);

  const handleSend = useCallback(
    async (event) => {
      if (event) {
        event.preventDefault();
      }

      const trimmed = inputValue.trim();
      if (!trimmed || isSending) {
        return;
      }

      const targetConversationId = routeConversationId ?? createConversationId();

      if (!routeConversationId) {
        navigate(`/dashboard/${targetConversationId}`, { replace: false });
      }

      setIsSending(true);
      try {
        await dispatch(
          sendDashboardMessage({
            conversationId: targetConversationId,
            message: trimmed,
          })
        );
      } finally {
        setInputValue('');
        setIsSending(false);
      }
    },
    [dispatch, inputValue, isSending, navigate, routeConversationId]
  );

  const handleComposerKeyDown = useCallback(
    (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        handleSend(event);
      }
    },
    [handleSend]
  );

  if (!hasConversation) {
    return (
      <LandingView
        inputValue={inputValue}
        onInputChange={handleInputChange}
        onSubmit={handleSend}
        onKeyDown={handleComposerKeyDown}
        isSubmitting={isSubmitting}
        selectedModel={selectedModel}
        onSelectModel={setSelectedModel}
        selectedOrg={selectedOrg}
        onSelectOrg={setSelectedOrg}
      />
    );
  }

  return (
    <ChatView
      conversation={conversation}
      inputValue={inputValue}
      onInputChange={handleInputChange}
      onSubmit={handleSend}
      isSubmitting={isSubmitting}
      selectedModel={selectedModel}
      onSelectModel={setSelectedModel}
      selectedOrg={selectedOrg}
      onSelectOrg={setSelectedOrg}
    />
  );
}
