import {
  AlertCircle,
  Eye,
  FileText,
  History,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  X,
} from 'lucide-react';
import PropTypes from 'prop-types';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
// import 'highlight.js/styles/github-dark.css';

import { AgentIcon } from '@/components/agent-icon';
import { useAgentSidebar } from '@/components/app-layout';
import DocumentViewer from '@/components/document/DocumentViewer';
import FileUploadPreview from '@/components/file-upload-preview';
import { SidebarRight } from '@/components/sidebar-right';
import SidebarCollapseToggle from '@/components/SidebarCollapseToggle';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SidebarContent, SidebarFooter } from '@/components/ui/sidebar';
import { Textarea } from '@/components/ui/textarea';
import { createDocumentRegistry } from '@/config/document-actions-config';
import { ALLOWED_FILE_EXTENSIONS, ALLOWED_FILE_TYPES, DEV_ENV } from '@/constants';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { cn } from '@/lib/utils';
import {
  addAgentMessage,
  resetChat,
  sendAgentMessage,
  setAgentConversationHistory,
  setCurrentQuery,
} from '@/redux/slices/chatSlice';
import { getConversationDetail, getConversationHistory } from '@/services/apiService';
import { convertToBase64, validateFile } from '@/utils';
import { parseAdaptiveCardPayload } from '@/utils/adaptive-cards';
import { getAgentAvatar } from '@/utils/agent-assets';
import { getLoadingMessage } from '@/utils/chat-loading';
import {
  handleAdaptiveCardAction as executeDocumentAction,
  extractActionMetadata,
} from '@/utils/document-actions';
import { signal } from '@preact/signals';
import { Streamdown } from 'streamdown';
import { code } from '@streamdown/code';
import { mermaid } from '@streamdown/mermaid';
import { math } from '@streamdown/math';
import { cjk } from '@streamdown/cjk';

// Import KaTeX styles for math rendering
import 'katex/dist/katex.min.css';

const messages = signal([]);
const isStreaming = signal(false);

function handleKeyDown(event, agent) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    const message = event.target.value;
    const trimmed = message.replace(/[\r\n\t]+/g, ' ').trim();

    const msgObj = [
      {
        agentId: window.crypto.randomUUID(),
        message: trimmed,
        sender: 'user',
      },
      {
        agentId: window.crypto.randomUUID(),
        message: trimmed,
        sender: 'agent',
        id: '',
      },
    ];

    messages.value = [...messages.value, ...msgObj];

    const ta = document.getElementById('side-agent-ta');

    ta.value = '';
  }
}

export function AgentChatSidebar({
  agent,
  onClose,
  isExpanded = false,
  onToggleExpand = () => {},
  style,
  ...props
}) {
  const dispatch = useAppDispatch();
  const sidebarRef = useRef(null);
  const chatState = useAppSelector((state) =>
    agent ? state.chat.agentChats[agent.id] : undefined
  );
  const authenticatedUserId = useAppSelector(
    (state) => state.auth?.user?.id || state.auth?.user?.user_id || state.auth?.user?.userId || null
  );
  // const messages = chatState?.messages ?? [];
  console.log(messages.value, 'messages----');
  const message = chatState?.currentQuery ?? '';
  const status = chatState?.status ?? 'idle';
  const conversationId = chatState?.conversationId ?? null;
  const endRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const footerRef = useRef(null);
  const textareaRef = useRef(null);
  const INITIAL_FOOTER_HEIGHT = 150;
  const [footerHeight, setFooterHeight] = useState(INITIAL_FOOTER_HEIGHT);
  const [maxFooterHeight, setMaxFooterHeight] = useState(240);
  const [previewData, setPreviewData] = useState(null);
  const [downloadingMessageId, setDownloadingMessageId] = useState(null);
  const [showMobilePreview, setShowMobilePreview] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadError, setUploadError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [conversationHistory, setConversationHistory] = useState({
    items: [],
    isLoading: false,
    error: null,
  });
  const [historyLoadingId, setHistoryLoadingId] = useState(null);
  const [historyError, setHistoryError] = useState(null);
  const dragCounterRef = useRef(0); // Track drag enter/leave for nested elements
  const previewUrlRef = useRef(null); // Track blob URL for cleanup
  const userMessageCount = messages.value.filter((msg) => msg.sender === 'user').length;
  const loadingMessage = getLoadingMessage(userMessageCount);
  const activeConversationLabel = useMemo(() => {
    if (!conversationId) return null;
    const matchedHistory = conversationHistory.items.find((item) => item.id === conversationId);
    if (matchedHistory?.text) {
      return matchedHistory.text;
    }
    const idLabel = String(conversationId);
    return `Conversation ${idLabel.slice(0, 6)}...`;
  }, [conversationId, conversationHistory.items]);

  // Get left sidebar controls from context
  const { leftSidebarOpen, setLeftSidebarOpen } = useAgentSidebar();

  // Create document action registry with callbacks
  const documentRegistry = useMemo(
    () =>
      createDocumentRegistry({
        onPreview: (actionData) => {
          // Extract from normalized structure
          const originalFile = actionData.originalFile;

          // Extract actual document data from parsedData
          const documentData = actionData.parsedData?.data;

          // Extract type and template from parsedData.metadata
          const metadata = actionData.parsedData?.metadata || {};
          const documentType = metadata.type || 'resume';
          const documentTemplate = metadata.template || 'professional';

          // Show preview in right panel - show converted document by default
          setPreviewData({
            originalFile,
            convertedData: documentData,
            showOriginal: false,
            documentType,
            documentTemplate,
          });
          const isMobile = window.innerWidth < 1024;
          if (isMobile) {
            setShowMobilePreview(true);
          } else if (!isExpanded) {
            onToggleExpand?.();
          }
        },
        setIsDownloading: (isDownloading, messageId) => {
          setDownloadingMessageId(isDownloading ? messageId : null);
        },
      }),
    [isExpanded, onToggleExpand]
  );

  // Automatically collapse/expand left sidebar based on preview state
  useEffect(() => {
    if (previewData && isExpanded) {
      // Collapse the left sidebar when document preview is shown
      setLeftSidebarOpen(false);
    }
  }, [previewData, isExpanded, setLeftSidebarOpen]);

  useEffect(() => {
    setHistoryLoadingId(null);
    setHistoryError(null);
  }, [agent?.id, authenticatedUserId]);

  const normalizeConversationMessages = useCallback((conversationData) => {
    if (!conversationData || !Array.isArray(conversationData.messages)) {
      return [];
    }

    const normalized = [...conversationData.messages]
      .sort((a, b) => {
        if (typeof a.sequence === 'number' && typeof b.sequence === 'number') {
          return a.sequence - b.sequence;
        }
        const aTime = new Date(a?.created_at ?? 0).getTime();
        const bTime = new Date(b?.created_at ?? 0).getTime();
        return aTime - bTime;
      })
      .flatMap((messageItem) => {
        const isAssistant = messageItem.role === 'assistant';
        const rawContent = isAssistant
          ? (messageItem.content ?? '')
          : (messageItem.message ?? messageItem.content ?? '');
        const contentPieces = Array.isArray(rawContent) ? rawContent : [rawContent];

        return contentPieces
          .map((contentPiece, index) => {
            let text = contentPiece;

            if (typeof text === 'object' && text !== null) {
              try {
                text = JSON.stringify(text);
              } catch (error) {
                console.error('Failed to stringify conversation message content', error);
                text = '';
              }
            } else if (typeof text !== 'string') {
              text = text == null ? '' : String(text);
            }

            if (!text) {
              return null;
            }

            return {
              id:
                (contentPieces.length === 1
                  ? messageItem.id
                  : `${messageItem.id || conversationData.id}-${index}`) ||
                `${conversationData.id}-${messageItem.sequence ?? messageItem.created_at ?? Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              sender: isAssistant ? 'agent' : 'user',
              data: text,
              model: messageItem.metadata?.model,
              error: false,
            };
          })
          .filter(Boolean);
      });

    return normalized;
  }, []);

  // Fetch top conversation history for selected agent
  useEffect(() => {
    let isMounted = true;

    const fetchHistory = async () => {
      if (!agent?.id) {
        if (isMounted) {
          setConversationHistory({ items: [], isLoading: false, error: null });
        }
        return;
      }

      setConversationHistory({ items: [], isLoading: true, error: null });

      try {
        const response = await getConversationHistory();
        if (!isMounted) return;
        const payload = response?.data ?? response;
        const conversationsData = Array.isArray(payload?.conversations)
          ? payload.conversations
          : Array.isArray(payload)
            ? payload
            : [];

        const sorted = conversationsData
          .filter((conversation) => {
            const matchesAgent = conversation?.agent_id === agent.id;
            const matchesUser = authenticatedUserId
              ? conversation?.user_id === authenticatedUserId
              : true;
            return matchesAgent && matchesUser;
          })
          .sort((a, b) => {
            const aTime = new Date(a?.updated_at ?? a?.created_at ?? 0).getTime();
            const bTime = new Date(b?.updated_at ?? b?.created_at ?? 0).getTime();
            return bTime - aTime;
          })
          .slice(0, 3)
          .map((conversation) => ({
            id: conversation.id,
            text: conversation.title || 'New Chat',
          }));

        setConversationHistory({ items: sorted, isLoading: false, error: null });
      } catch (error) {
        if (!isMounted) return;
        console.error('Failed to fetch conversation history', error);
        setConversationHistory({
          items: [],
          isLoading: false,
          error: 'Unable to load conversation history.',
        });
      }
    };

    fetchHistory();

    return () => {
      isMounted = false;
    };
  }, [agent?.id]);

  const handleAdaptiveCardAction = useCallback(
    async (actionData, messageId) => {
      if (!actionData || !actionData.action) return;

      try {
        // Log the incoming action data for debugging (development only)
        if (DEV_ENV) {
          console.log('Incoming action data:', actionData);
        }
        // Extract and normalize action metadata
        const normalized = extractActionMetadata(actionData);
        if (DEV_ENV) {
          console.log('Normalized action data:', normalized);
        }

        // Handle the action using the generic registry
        await executeDocumentAction(normalized, documentRegistry, messageId);
      } catch (error) {
        console.error('Failed to handle document action:', error);

        // Optionally dispatch error message to chat
        dispatch(
          addAgentMessage({
            agentId: agent.id,
            response: {
              content: `Failed to ${actionData.action} document. Please try again.`,
              model: 'error',
            },
          })
        );
      }
    },
    [documentRegistry, dispatch, agent.id]
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  // Cleanup preview URLs when component unmounts
  useEffect(() => {
    return () => {
      // Revoke blob URLs from messages - runs only once on unmount, not on every messages change
      messages.value.forEach((msg) => {
        if (msg.fileAttachments && Array.isArray(msg.fileAttachments)) {
          msg.fileAttachments.forEach((attachment) => {
            if (attachment?.preview && attachment.preview.startsWith('blob:')) {
              URL.revokeObjectURL(attachment.preview);
            }
          });
        }
      });

      // Revoke blob URL from selectedFile preview (in case user navigates away before sending)
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []); // Empty dependency array - only run on unmount

  useLayoutEffect(() => {
    function updateHeights() {
      const sidebarEl = sidebarRef.current;
      const fallbackEl = messagesContainerRef.current;
      const sourceEl = sidebarEl ?? fallbackEl;
      if (!sourceEl) return;
      const h = sourceEl.clientHeight || 0;
      const max = Math.max(INITIAL_FOOTER_HEIGHT, Math.floor(h * 0.5));
      setMaxFooterHeight(max);
      setFooterHeight((prev) => Math.min(prev, max));
    }

    updateHeights();
    window.addEventListener('resize', updateHeights);
    return () => window.removeEventListener('resize', updateHeights);
  }, [messages.length, isExpanded]);

  const startResize = () => {
    const sidebarEl = sidebarRef.current;
    if (!sidebarEl) return;

    const onMove = (event) => {
      const y = event.clientY ?? (event.touches && event.touches[0]?.clientY);
      if (typeof y !== 'number') return;
      const rect = sidebarEl.getBoundingClientRect();
      const newHeight = Math.round(rect.bottom - y);
      const clamped = Math.max(INITIAL_FOOTER_HEIGHT, Math.min(newHeight, maxFooterHeight));
      setFooterHeight(clamped);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);
  };

  const handleMouseDown = (event) => {
    event.preventDefault();
    startResize(event.clientY);
  };

  const handleTouchStart = (event) => {
    startResize(event.touches?.[0]?.clientY);
  };

  const handleValidationError = (errorMessage) => {
    setUploadError(errorMessage);
  };

  // Drag and drop handlers
  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounterRef.current = 0;

    if (isSending) return;

    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    // Only accept single file - take the first one
    const file = files[0];

    // Clear any previous upload errors
    setUploadError(null);

    // Validate the file
    const error = validateFile(file, {
      maxSizeMB: 5,
      allowedMimeTypes: ALLOWED_FILE_TYPES,
      acceptedExtensions: ALLOWED_FILE_EXTENSIONS,
    });
    if (error) {
      setUploadError(error);
      return;
    }

    // Clear previous file if exists
    if (selectedFile) {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    }

    // Create blob URL for image preview
    if (file.type?.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      previewUrlRef.current = url;
    }

    // Set new file (single file only)
    setSelectedFile(file);
  };

  if (!agent) {
    return null;
  }

  const agentName = agent.name || 'Untitled agent';
  const quickPrompts = Array.isArray(agent?.config?.quick_prompts)
    ? agent.config.quick_prompts
    : [];
  const avatar = getAgentAvatar(agent);
  const isSending = status === 'loading';

  const handleSend = () => {
    const trimmed = message.replace(/[\r\n\t]+/g, ' ').trim();

    if (!trimmed && !selectedFile) return;

    if (selectedFile) {
      handleSendWithFile();
      return;
    }

    dispatch(setCurrentQuery({ agentId: agent.id, query: '' }));

    dispatch(
      sendAgentMessage({
        agentId: agent.id,
        message: trimmed,
        agent,
        conversationId,
      })
    );
  };

  const handleQuickPromptClick = (promptText) => {
    dispatch(setCurrentQuery({ agentId: agent.id, query: promptText }));
  };

  const handleHistorySelect = async (historyItem) => {
    if (!agent || !historyItem?.id) {
      return;
    }
    setHistoryError(null);
    setHistoryLoadingId(historyItem.id);

    try {
      const response = await getConversationDetail(historyItem.id);
      const conversationData = response?.data ?? response;
      const isAgentMatch = conversationData?.agent_id === agent.id;
      const isUserMatch = authenticatedUserId
        ? conversationData?.user_id === authenticatedUserId
        : true;
      if (!conversationData || !isAgentMatch || !isUserMatch) {
        throw new Error('Conversation not available for this agent.');
      }
      const normalizedMessages = normalizeConversationMessages(conversationData);
      dispatch(
        setAgentConversationHistory({
          agentId: agent.id,
          messages: normalizedMessages,
          conversationId: conversationData.id,
        })
      );
      setIsHistoryOpen(false);
      textareaRef.current?.focus();
    } catch (error) {
      console.error('Failed to load conversation history', error);
      setHistoryError('Unable to load conversation. Please try again.');
    } finally {
      setHistoryLoadingId(null);
    }
  };

  const handleNewConversation = () => {
    if (!agent) {
      return;
    }
    dispatch(resetChat({ agentId: agent.id }));
    setSelectedFile(null);
    setPreviewData(null);
    setUploadError(null);
    setIsHistoryOpen(false);
    setShowMobilePreview(false);
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    textareaRef.current?.focus();
  };

  const handleFileSelect = (file) => {
    // Clear any previous upload errors
    setUploadError(null);

    // Clear previous file if exists
    if (selectedFile) {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    }

    // Create blob URL for image preview and store it for cleanup
    if (file.type?.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      previewUrlRef.current = url;
    }

    // Set new file (single file only)
    setSelectedFile(file);
  };

  const handleFileRemove = () => {
    if (selectedFile) {
      // Revoke blob URL if it exists
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      setSelectedFile(null);
    }
  };

  const handleSendWithFile = async () => {
    if (selectedFile) {
      // Convert file to base64
      const base64Data = await convertToBase64(selectedFile);

      const fileAttachment = {
        name: selectedFile.name,
        size: selectedFile.size,
        type: selectedFile.type,
        data: base64Data,
        preview: previewUrlRef.current || null,
      };

      const userMessage = message.trim();

      // Clear the input and selected file
      dispatch(setCurrentQuery({ agentId: agent.id, query: '' }));
      const fileToSend = selectedFile; // Copy before clearing

      // Clear preview URL from ref since file is now sent
      if (previewUrlRef.current) {
        previewUrlRef.current = null;
      }

      setSelectedFile(null);

      // Send file + message together to sendAgentMessage
      // The thunk handles adding the user message and calling the mock service
      // File attachment (with base64 data) will be sent to backend
      dispatch(
        sendAgentMessage({
          agentId: agent.id,
          message: userMessage,
          agent,
          file: fileToSend,
          fileAttachments: [fileAttachment], // This now contains the base64 data for backend
          conversationId,
        })
      );
    }
  };

  const isPreviewEnabled = Boolean(agent?.isPreview ?? agent?.is_preview);
  const shouldShowPreviewPanel = isExpanded && previewData;

  const headerContent = (
    <>
      {shouldShowPreviewPanel && (
        <SidebarCollapseToggle
          customState={leftSidebarOpen ? 'expanded' : 'collapsed'}
          onCustomToggle={() => setLeftSidebarOpen((prev) => !prev)}
        />
      )}
      <AgentIcon avatar={avatar} />
      <div className="flex min-w-0 flex-col">
        <span className="text-xs font-medium uppercase text-muted-foreground">Selected Agent</span>
        <span className="text-sm font-semibold text-foreground max-w-[180px] truncate">
          {agentName}
        </span>
      </div>
    </>
  );

  const headerActions =
    !isExpanded && isPreviewEnabled ? (
      <Button
        variant="outline"
        size="sm"
        type="button"
        onClick={() => onToggleExpand?.()}
        aria-label="Show preview"
        className="gap-2"
      >
        <Eye className="h-4 w-4" />
      </Button>
    ) : null;

  const contentContainerClasses = cn(
    'flex flex-1 flex-col gap-4 mx-auto w-full max-w-5xl',
    shouldShowPreviewPanel ? 'lg:mx-0 lg:flex-none lg:w-auto' : undefined
  );
  const contentWrapperClasses = cn(
    'flex flex-1 min-h-0 overflow-hidden',
    shouldShowPreviewPanel ? 'flex-row gap-0' : 'flex-col'
  );
  const chatSectionClasses = cn(
    'flex flex-col overflow-hidden',
    shouldShowPreviewPanel ? 'flex-1 min-w-0' : 'flex-1'
  );
  const sidebarContentClasses = cn(
    'flex-1 min-h-0 overflow-y-auto px-4 py-4',
    isExpanded ? 'lg:px-8' : undefined
  );
  const quickPromptsOuterClasses = cn(
    'px-4 py-3 lg:border-sidebar-border',
    isExpanded ? 'lg:px-8' : undefined
  );
  const quickPromptsInnerClasses = cn(
    'space-y-2 mx-auto w-full max-w-5xl',
    shouldShowPreviewPanel ? 'lg:mx-0' : undefined
  );
  const footerClasses = cn(
    'border-t border-b border-l border-r border-border/60 rounded-lg lg:border-sidebar-border m-2',
    isExpanded ? 'lg:px-8' : undefined
  );
  const footerInnerClasses = cn(
    'relative flex items-stretch gap-2 mx-auto w-full max-w-5xl h-full',
    shouldShowPreviewPanel ? 'lg:mx-0' : undefined
  );
  const previewSectionClasses = cn(
    'flex min-h-0 flex-col overflow-y-auto border-l border-border/60',
    'flex-[3]'
  );
  const previewPanelClasses = cn('flex flex-1 flex-col h-full bg-background');

  return (
    <SidebarRight
      containerRef={sidebarRef}
      isExpanded={isExpanded}
      onClose={onClose}
      onToggleExpand={onToggleExpand}
      headerContent={headerContent}
      headerActions={headerActions}
      style={style}
      {...props}
    >
      <div className={contentWrapperClasses}>
        <div className={chatSectionClasses}>
          <SidebarContent className={sidebarContentClasses}>
            <div ref={messagesContainerRef} className={contentContainerClasses}>
              {messages.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
                  <MessageSquare
                    className="h-10 w-10 text-muted-foreground/60"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium">Start a conversation with {agentName}</p>
                </div>
              ) : (
                messages.value.map((msg) => {
                  const isAgentMessage = msg.sender === 'agent';
                  const adaptiveCardPayload = isAgentMessage
                    ? parseAdaptiveCardPayload(msg.data)
                    : null;
                  const hasAdaptiveCard = isAgentMessage && !msg.error && adaptiveCardPayload;
                  const isError = isAgentMessage && msg.error;
                  const messageAlignment = isAgentMessage ? 'justify-start' : 'justify-end';
                  const hasFileAttachments =
                    !isAgentMessage && msg.fileAttachments && msg.fileAttachments.length > 0;
                  const wrapperClass = cn(
                    'max-w-[85%] text-sm',
                    isAgentMessage
                      ? isError
                        ? 'rounded-lg bg-destructive/10 px-4 py-2 text-destructive'
                        : 'text-foreground'
                      : hasFileAttachments
                        ? 'rounded-lg bg-muted p-3 text-foreground' // Unified background for file + text
                        : 'rounded-lg bg-primary px-4 py-2 text-primary-foreground'
                  );

                  return (
                    <div key={msg.id} className={cn('flex w-full break-words', messageAlignment)}>
                      <div className={cn(wrapperClass, 'px-2')}>
                        {msg.sender === 'user' ? (
                          <p>{msg.message}</p>
                        ) : msg.id ? (
                          <Streamdown>{msg.message}</Streamdown>
                        ) : (
                          <MessageThread key={msg.id} msg={msg} />
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>
          </SidebarContent>

          {quickPrompts.length > 0 && (
            <div className={quickPromptsOuterClasses}>
              <div className={quickPromptsInnerClasses}>
                <h3 className="text-xs font-semibold uppercase text-muted-foreground">
                  Quick Prompts
                </h3>
                <div className="flex flex-wrap gap-2">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={`${agent.id}-${prompt.label}`}
                      onClick={() => handleQuickPromptClick(prompt.prompt)}
                      className="rounded-full border border-gray-500 px-3 py-1 text-xs text-muted-foreground"
                    >
                      {prompt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div
            role="separator"
            aria-orientation="vertical"
            className="-mb-1 cursor-row-resize h-2 w-full bg-transparent"
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
          />
          {/* Upload error message */}
          {uploadError && (
            <div className={cn('px-4 pb-2', isExpanded ? 'lg:px-8' : undefined)}>
              <div
                className={cn(
                  'mx-auto w-full max-w-5xl',
                  shouldShowPreviewPanel ? 'lg:mx-0' : undefined
                )}
              >
                <div className="flex items-center gap-2 rounded-lg border border-destructive bg-destructive/10 p-3">
                  <AlertCircle className="h-4 w-4 flex-shrink-0 text-destructive" />
                  <p className="flex-1 text-sm text-destructive">{uploadError}</p>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 flex-shrink-0"
                    onClick={() => setUploadError(null)}
                    aria-label="Dismiss error"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* File preview - positioned above footer */}
          {selectedFile && (
            <div className={cn('px-4 pb-2', isExpanded ? 'lg:px-8' : undefined)}>
              <div
                className={cn(
                  'mx-auto w-full max-w-5xl',
                  shouldShowPreviewPanel ? 'lg:mx-0' : undefined
                )}
              >
                <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-2">
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded bg-muted">
                    {selectedFile.type?.startsWith('image/') && previewUrlRef.current ? (
                      <img
                        src={previewUrlRef.current}
                        alt={selectedFile.name}
                        className="h-full w-full rounded object-cover"
                      />
                    ) : (
                      <FileText className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{selectedFile.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {(selectedFile.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 flex-shrink-0"
                    onClick={handleFileRemove}
                    aria-label="Remove file"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}
          <SidebarFooter
            ref={footerRef}
            className={footerClasses}
            style={{ height: footerHeight, position: 'relative' }}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          >
            <div className={footerInnerClasses}>
              <div className="absolute bottom-2 left-2 flex flex-wrap items-center gap-1 pr-4">
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={handleNewConversation}
                  aria-label="Start new conversation"
                >
                  <Plus className="h-4 w-4" />
                </Button>
                <Popover open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
                  <PopoverTrigger asChild>
                    <Button size="icon" variant="ghost" aria-label="Show history">
                      <History className="h-4 w-4" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    side="top"
                    className="w-64 p-3"
                    aria-label="Recent chat history"
                  >
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase text-muted-foreground">
                        Recent Topics
                      </p>
                      {conversationHistory.isLoading ? (
                        <p className="text-sm text-muted-foreground">Loading history...</p>
                      ) : conversationHistory.error ? (
                        <p className="text-sm text-destructive">{conversationHistory.error}</p>
                      ) : conversationHistory.items.length > 0 ? (
                        <div className="space-y-1">
                          {conversationHistory.items.map((historyItem, index) => (
                            <button
                              key={`${historyItem.id ?? 'history'}-${index}`}
                              type="button"
                              onClick={() => handleHistorySelect(historyItem)}
                              disabled={historyLoadingId === historyItem.id}
                              className="flex w-full items-center justify-between rounded-md border border-transparent p-2 text-left text-sm transition hover:border-border hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              <span className="line-clamp-2">{historyItem.text}</span>
                              {historyLoadingId === historyItem.id && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                              )}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">No history yet.</p>
                      )}
                      {historyError ? (
                        <p className="text-xs text-destructive">{historyError}</p>
                      ) : null}
                    </div>
                  </PopoverContent>
                </Popover>
                {conversationId && (
                  <span
                    className="mt-1 inline-flex max-w-[12rem] items-center truncate rounded-full border border-border bg-muted/60 px-2 py-0.5 text-xs text-muted-foreground"
                    title={activeConversationLabel || conversationId}
                  >
                    Continuing: {activeConversationLabel}
                  </span>
                )}
              </div>
              <FileUploadPreview
                onFileSelect={handleFileSelect}
                onFileRemove={handleFileRemove}
                onValidationError={handleValidationError}
                disabled={isSending}
                hidePreview={true}
              >
                {({ onClick, disabled }) => (
                  <Button
                    onClick={onClick}
                    disabled={disabled || isSending}
                    size="icon"
                    variant="ghost"
                    className="absolute bottom-2 right-12 h-8 w-8"
                    aria-label="Attach file"
                  >
                    <Paperclip className="h-4 w-4" />
                  </Button>
                )}
              </FileUploadPreview>
              <Textarea
                ref={textareaRef}
                // value={message}
                // onChange={(event) => {
                //   // dispatch(setCurrentQuery({ agentId: agent.id, query: event.target.value }))
                //   const msgObj = {
                //     id: `temp-${Date.now()}`,
                //     sender: 'user',
                //     content: event.target.value,
                //   };
                //   messages.value = [...messages.value, msgObj];
                // }}
                // defaultValue={message}
                onKeyDown={(e) => handleKeyDown(e, agent)}
                placeholder={`Message ${agentName}...`}
                className={cn(
                  'min-h-0 pl-3 pr-3 pb-12 border-0 overflow-auto resize-none max-h-[6rem] focus-visible:ring-0',
                  footerHeight > INITIAL_FOOTER_HEIGHT ? 'h-full flex-1' : 'h-auto'
                )}
                rows={4}
                id={'side-agent-ta'}
              />
              <Button
                onClick={handleSend}
                disabled={(!message.trim() && !selectedFile) || isSending}
                size="icon"
                className="absolute bottom-2 right-2 h-8 w-8"
                aria-label="Send message"
              >
                {isSending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>

            {/* Drag and drop overlay */}
            {isDragging && (
              <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-primary/5 backdrop-blur-sm">
                <div className="flex flex-col items-center gap-2 text-primary">
                  <Paperclip className="h-8 w-8" />
                  <p className="text-sm font-medium">Drop file here</p>
                </div>
              </div>
            )}
          </SidebarFooter>
        </div>

        {shouldShowPreviewPanel ? (
          <div className={previewSectionClasses}>
            <div className={previewPanelClasses}>
              {/* Header with close button */}
              <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
                <h2 className="text-lg font-semibold">
                  {previewData?.showOriginal ? 'Original Document' : 'Converted Document'}
                </h2>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setPreviewData(null);
                    setLeftSidebarOpen(true);
                  }}
                  aria-label="Close preview"
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>
              {/* Document Viewer */}
              <div className="flex-1 overflow-hidden">
                <DocumentViewer
                  file={previewData?.originalFile}
                  convertedData={previewData?.convertedData}
                  showOriginal={previewData?.showOriginal}
                  documentType={previewData?.documentType}
                  documentTemplate={previewData?.documentTemplate}
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Mobile Preview Overlay */}
      {showMobilePreview && previewData && (
        <div className="fixed inset-0 z-50 bg-background lg:hidden">
          <div className="flex h-full flex-col">
            {/* Header with close button */}
            <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
              <h2 className="text-lg font-semibold">
                {previewData?.showOriginal ? 'Original Document' : 'Converted Document'}
              </h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowMobilePreview(false)}
                aria-label="Close preview"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
            {/* Preview content */}
            <div className="flex-1 overflow-hidden">
              <DocumentViewer
                file={previewData?.originalFile}
                convertedData={previewData?.convertedData}
                showOriginal={previewData?.showOriginal}
                documentType={previewData?.documentType}
                documentTemplate={previewData?.documentTemplate}
              />
            </div>
          </div>
        </div>
      )}
    </SidebarRight>
  );
}

AgentChatSidebar.propTypes = {
  agent: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string,
    config: PropTypes.shape({
      quick_prompts: PropTypes.array,
    }),
    isPreview: PropTypes.bool,
    is_preview: PropTypes.bool,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
  isExpanded: PropTypes.bool,
  onToggleExpand: PropTypes.func,
  style: PropTypes.object,
};

function MessageThread({ msg }) {
  const [agMsg, setAgMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const { selectedAgent } = useAgentSidebar();

  useEffect(() => {
    const token = JSON.parse(localStorage.getItem('aziron-auth'))?.token;

    if (isStreaming.value) return;

    async function getSse() {
      try {
        setLoading(true);
        isStreaming.value = true;
        const resp = await fetch(
          `${import.meta.env.VITE_BACKEND_BASE_URL}/api/v1/agents/${selectedAgent?.id}/stream`,
          {
            method: 'POST',
            body: JSON.stringify({
              message: msg.message,
              orchestration_mode: 'buffer',
            }),
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        setLoading(false);

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();

        let chunk = '';

        let lclId = 'start';

        while (true) {
          const { done, value } = await reader.read();

          if (done) break;

          const buffer = decoder.decode(value, { stream: true });

          console.log(buffer, 'errrrrrrrrrr');

          let buffs = '';

          if (buffer.includes('data: ')) {
            buffs = buffer.split('data: ');
          }

          if (!buffs) continue;

          for (const buff of buffs) {
            if (buff.length === 0) continue;
            console.log(buff, 'affffffff');

            const {
              content,
              id,
              // metadata,
              // conversation_id,
              event_type,
              // done: resDone,
              // timestamp,
            } = JSON.parse(buff);

            if (event_type !== 'stream_complete') {
              if (event_type !== 'create_conversation' && id) {
                if (lclId === 'start') {
                  chunk += content;
                  setAgMsg(chunk);
                  lclId = id;
                  console.log(lclId, 'nuuuuuuuuullllllllllll');
                } else if (id === lclId) {
                  chunk += content;
                  setAgMsg(chunk);
                  console.log(lclId, id, 'id===lclId');
                } else if (id !== lclId) {
                  console.log(lclId, id, 'id!==lclId');
                  messages.value[messages.value.length - 1].message = chunk;
                  messages.value[messages.value.length - 1].id = lclId;

                  chunk = '';

                  messages.value.push({
                    agentId: window.crypto.randomUUID(),
                    message: '',
                    sender: 'agent',
                    id: '',
                  });

                  messages.value = [...messages.value];

                  chunk += content;
                  lclId = id;
                }
              }
            } else {
              if (chunk.length > 0) {
                messages.value[messages.value.length - 1].message = chunk;
                messages.value[messages.value.length - 1].id = lclId;
                messages.value = [...messages.value];
              }
            }
          }
        }
      } catch (e) {
        console.log(e);
      } finally {
        setLoading(false);
        isStreaming.value = false;
      }
    }

    getSse();
    // setAgMsg(msg.message);
  }, []);

  return (
    <div>
      {/* <Streamdown>{userMsg}</Streamdown>*/}
      {loading && <div>loading....</div>}
      {!loading && (
        <Streamdown
        // plugins={{
        //   code,
        //   mermaid,
        //   math,
        //   cjk,
        // }}
        // shikiTheme={['dracula']}
        // components={{
        //   code: ({ children }) => <code className="text-green-300">{children}</code>,
        // }}
        >
          {agMsg}
        </Streamdown>
      )}
    </div>
  );
}

MessageThread.propTypes = {
  msg: PropTypes.shape({
    id: PropTypes.string.isRequired,
    sender: PropTypes.string.isRequired,
    message: PropTypes.string.isRequired,
  }).isRequired,
};

export default AgentChatSidebar;
