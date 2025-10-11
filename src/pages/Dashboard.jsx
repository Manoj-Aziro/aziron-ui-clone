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
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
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
import { getDiscoveryModels, getDiscoveryTools } from '@/services/apiService';

const quickActions = [
  { label: 'Code', icon: Code2 },
  { label: 'Learn', icon: BookOpen },
  { label: 'Prepare', icon: ListChecks },
  { label: 'Research', icon: Search },
  { label: 'Summarise', icon: Sparkles },
];

const formatProviderLabel = (provider) => {
  if (typeof provider !== 'string') {
    return 'Unknown Provider';
  }

  const normalized = provider.replace(/[_-]/g, ' ').trim();
  if (!normalized) {
    return 'Unknown Provider';
  }

  return normalized
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
};

const normalizeModelSections = (rawData) => {
  if (!rawData || typeof rawData !== 'object') {
    return [];
  }

  const orderedProviders = [];
  const providerModelsMap = new Map();

  Object.entries(rawData).forEach(([groupKey, providerEntries]) => {
    if (!Array.isArray(providerEntries)) {
      return;
    }

    providerEntries.forEach((entry) => {
      const providerIdCandidate =
        (typeof entry?.provider === 'string' && entry.provider.trim()) || groupKey;

      if (!providerIdCandidate) {
        return;
      }

      const providerId = providerIdCandidate.trim();

      if (!providerModelsMap.has(providerId)) {
        providerModelsMap.set(providerId, new Set());
        orderedProviders.push(providerId);
      }

      const modelsSet = providerModelsMap.get(providerId);
      const models = Array.isArray(entry?.models) ? entry.models : [];

      models.forEach((model) => {
        if (typeof model === 'string' && model.trim()) {
          modelsSet.add(model.trim());
        }
      });
    });
  });

  return orderedProviders
    .map((providerId) => {
      const models = Array.from(providerModelsMap.get(providerId) ?? []);
      return {
        provider: providerId,
        providerLabel: formatProviderLabel(providerId),
        models,
      };
    })
    .filter((section) => section.models.length > 0);
};

function ModelSelector({ selectedModel, onSelectModel, modelSections, isLoading }) {
  const hasOptions = modelSections.some((section) => section.models.length > 0);
  const displayLabel = selectedModel
    ? selectedModel
    : isLoading
      ? 'Loading models...'
      : hasOptions
        ? 'Select a model'
        : 'No models';
  const buttonTitle = selectedModel || displayLabel;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1 text-sm font-normal shadow-none hover:bg-background"
          disabled={isLoading && !hasOptions}
          title={buttonTitle}
        >
          <Sparkles className="h-3 w-3" />
          <span className="truncate max-w-[8rem]">{displayLabel}</span>
          <ChevronDown className="h-3 w-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {isLoading ? (
          <div className="px-3 py-2 text-sm text-muted-foreground">Loading models...</div>
        ) : hasOptions ? (
          <DropdownMenuRadioGroup value={selectedModel} onValueChange={onSelectModel}>
            {modelSections.map((section, index) => (
              <div key={section.provider}>
                <DropdownMenuLabel className="px-2 py-1.5 text-xs font-medium uppercase text-muted-foreground">
                  {section.providerLabel}
                </DropdownMenuLabel>
                {section.models.map((model) => (
                  <DropdownMenuRadioItem key={`${section.provider}-${model}`} value={model}>
                    {model}
                  </DropdownMenuRadioItem>
                ))}
                {index < modelSections.length - 1 && <DropdownMenuSeparator className="my-1" />}
              </div>
            ))}
          </DropdownMenuRadioGroup>
        ) : (
          <div className="px-3 py-2 text-sm text-muted-foreground">No models available</div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

ModelSelector.propTypes = {
  selectedModel: PropTypes.string,
  onSelectModel: PropTypes.func.isRequired,
  modelSections: PropTypes.arrayOf(
    PropTypes.shape({
      provider: PropTypes.string.isRequired,
      providerLabel: PropTypes.string.isRequired,
      models: PropTypes.arrayOf(PropTypes.string).isRequired,
    })
  ).isRequired,
  isLoading: PropTypes.bool,
};

ModelSelector.defaultProps = {
  selectedModel: '',
  isLoading: false,
};

const formatCategoryLabel = (category) => formatProviderLabel(category);

const normalizeToolCategories = (rawData) => {
  if (!rawData || typeof rawData !== 'object') {
    return [];
  }

  return Object.entries(rawData)
    .map(([categoryKey, tools]) => {
      if (!Array.isArray(tools)) {
        return null;
      }

      const normalizedTools = tools
        .map((tool) => {
          const name = typeof tool?.name === 'string' ? tool.name.trim() : '';
          if (!name) {
            return null;
          }

          const description =
            typeof tool?.description === 'string' ? tool.description.trim() : '';

          return {
            value: name,
            label: name,
            description,
          };
        })
        .filter(Boolean);

      if (normalizedTools.length === 0) {
        return null;
      }

      return {
        category: categoryKey,
        categoryLabel: formatCategoryLabel(categoryKey),
        tools: normalizedTools,
      };
    })
    .filter(Boolean);
};

const toolCategoryPropType = PropTypes.shape({
  category: PropTypes.string.isRequired,
  categoryLabel: PropTypes.string.isRequired,
  tools: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
      description: PropTypes.string,
    })
  ).isRequired,
});

const findToolByValue = (categories, value) => {
  if (!value) {
    return undefined;
  }

  for (const category of categories) {
    const match = category.tools.find((tool) => tool.value === value);
    if (match) {
      return match;
    }
  }

  return undefined;
};

function ToolSelector({ selectedTool, onSelectTool, categories, isLoading }) {
  const hasOptions = categories.some((category) => category.tools.length > 0);
  const selectedToolEntry = findToolByValue(categories, selectedTool);
  const displayLabel = selectedToolEntry
    ? selectedToolEntry.label
    : isLoading
      ? 'Loading tools...'
      : hasOptions
        ? 'Select a tool'
        : 'No tools';
  const buttonTitle = selectedToolEntry?.description
    ? `${selectedToolEntry.label} — ${selectedToolEntry.description}`
    : displayLabel;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1 text-sm font-normal shadow-none hover:bg-background"
          disabled={isLoading && !hasOptions}
          title={buttonTitle}
        >
          <Building2 className="h-3 w-3" />
          <span className="truncate max-w-[8rem]">{displayLabel}</span>
          <ChevronDown className="h-3 w-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-80">
        {isLoading ? (
          <div className="px-3 py-2 text-sm text-muted-foreground">Loading tools...</div>
        ) : hasOptions ? (
          <DropdownMenuRadioGroup value={selectedTool} onValueChange={onSelectTool}>
            {categories.map((category, index) => (
              <div key={category.category}>
                <DropdownMenuLabel className="px-2 py-1.5 text-xs font-medium uppercase text-muted-foreground">
                  {category.categoryLabel}
                </DropdownMenuLabel>
                {category.tools.map((tool) => (
                  <DropdownMenuRadioItem
                    key={`${category.category}-${tool.value}`}
                    value={tool.value}
                    className="flex flex-col items-start gap-1 py-2 text-left"
                    title={tool.description || tool.label}
                  >
                    <span className="text-sm font-medium text-foreground">{tool.label}</span>
                    {tool.description && (
                      <span className="text-xs text-muted-foreground">{tool.description}</span>
                    )}
                  </DropdownMenuRadioItem>
                ))}
                {index < categories.length - 1 && <DropdownMenuSeparator className="my-1" />}
              </div>
            ))}
          </DropdownMenuRadioGroup>
        ) : (
          <div className="px-3 py-2 text-sm text-muted-foreground">No tools available</div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

ToolSelector.propTypes = {
  selectedTool: PropTypes.string,
  onSelectTool: PropTypes.func.isRequired,
  categories: PropTypes.arrayOf(toolCategoryPropType).isRequired,
  isLoading: PropTypes.bool,
};

ToolSelector.defaultProps = {
  selectedTool: '',
  isLoading: false,
};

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
  modelSections,
  isModelLoading,
  selectedTool,
  onSelectTool,
  toolCategories,
  isToolLoading,
}) {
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
                <ModelSelector
                  selectedModel={selectedModel}
                  onSelectModel={onSelectModel}
                  modelSections={modelSections}
                  isLoading={isModelLoading}
                />

                <ToolSelector
                  selectedTool={selectedTool}
                  onSelectTool={onSelectTool}
                  categories={toolCategories}
                  isLoading={isToolLoading}
                />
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
  modelSections,
  isModelLoading,
  selectedTool,
  onSelectTool,
  toolCategories,
  isToolLoading,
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
                  <ModelSelector
                    selectedModel={selectedModel}
                    onSelectModel={onSelectModel}
                    modelSections={modelSections}
                    isLoading={isModelLoading}
                  />

                  <ToolSelector
                    selectedTool={selectedTool}
                    onSelectTool={onSelectTool}
                    categories={toolCategories}
                    isLoading={isToolLoading}
                  />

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
  modelSections: PropTypes.arrayOf(
    PropTypes.shape({
      provider: PropTypes.string.isRequired,
      providerLabel: PropTypes.string.isRequired,
      models: PropTypes.arrayOf(PropTypes.string).isRequired,
    })
  ).isRequired,
  isModelLoading: PropTypes.bool.isRequired,
  selectedTool: PropTypes.string.isRequired,
  onSelectTool: PropTypes.func.isRequired,
  toolCategories: PropTypes.arrayOf(toolCategoryPropType).isRequired,
  isToolLoading: PropTypes.bool.isRequired,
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
  modelSections: PropTypes.arrayOf(
    PropTypes.shape({
      provider: PropTypes.string.isRequired,
      providerLabel: PropTypes.string.isRequired,
      models: PropTypes.arrayOf(PropTypes.string).isRequired,
    })
  ).isRequired,
  isModelLoading: PropTypes.bool.isRequired,
  selectedTool: PropTypes.string.isRequired,
  onSelectTool: PropTypes.func.isRequired,
  toolCategories: PropTypes.arrayOf(toolCategoryPropType).isRequired,
  isToolLoading: PropTypes.bool.isRequired,
};

export default function Dashboard() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { conversationId: routeConversationId } = useParams();

  const [inputValue, setInputValue] = useState('');
  const [selectedModel, setSelectedModel] = useState('');
  const [selectedTool, setSelectedTool] = useState('');
  const [hasHydrated, setHasHydrated] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [modelSections, setModelSections] = useState([]);
  const [isModelLoading, setIsModelLoading] = useState(true);
  const [toolCategories, setToolCategories] = useState([]);
  const [isToolLoading, setIsToolLoading] = useState(true);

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
    let isMounted = true;

    const loadModels = async () => {
      setIsModelLoading(true);
      try {
        const response = await getDiscoveryModels();
        const sections = normalizeModelSections(response?.data?.data);

        if (!isMounted) {
          return;
        }

        setModelSections(sections);

        setSelectedModel((previous) => {
          if (sections.length === 0) {
            return '';
          }

          const selectionExists = sections.some((section) =>
            section.models.includes(previous)
          );

          if (selectionExists && previous) {
            return previous;
          }

          const fallbackModel = sections.find((section) => section.models.length > 0)?.models[0];
          return fallbackModel ?? '';
        });
      } catch (error) {
        if (isMounted) {
          console.error('Failed to load discovery models:', error);
          setModelSections([]);
          setSelectedModel('');
        }
      } finally {
        if (isMounted) {
          setIsModelLoading(false);
        }
      }
    };

    loadModels();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    const loadTools = async () => {
      setIsToolLoading(true);

      try {
        const response = await getDiscoveryTools();
        const categories = normalizeToolCategories(response?.data?.data);

        if (!isMounted) {
          return;
        }

        setToolCategories(categories);
        setSelectedTool((previous) => {
          if (!previous) {
            return '';
          }

          const selectionExists = categories.some((category) =>
            category.tools.some((tool) => tool.value === previous)
          );

          return selectionExists ? previous : '';
        });
      } catch (error) {
        if (isMounted) {
          console.error('Failed to load discovery tools:', error);
          setToolCategories([]);
          setSelectedTool('');
        }
      } finally {
        if (isMounted) {
          setIsToolLoading(false);
        }
      }
    };

    loadTools();

    return () => {
      isMounted = false;
    };
  }, []);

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
        modelSections={modelSections}
        isModelLoading={isModelLoading}
        selectedTool={selectedTool}
        onSelectTool={setSelectedTool}
        toolCategories={toolCategories}
        isToolLoading={isToolLoading}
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
      modelSections={modelSections}
      isModelLoading={isModelLoading}
      selectedTool={selectedTool}
      onSelectTool={setSelectedTool}
      toolCategories={toolCategories}
      isToolLoading={isToolLoading}
    />
  );
}
